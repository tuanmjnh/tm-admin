import mongoose from 'mongoose'
import { historyService } from '~~/server/services/history.service'
import { Order } from '~~/server/models/Order'
import { notificationService } from '~~/server/services/notification.service'
import { Warehouse } from '~~/server/models/Warehouse'
import { Item } from '~~/server/models/Item'
import { Supplier } from '~~/server/models/Supplier'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'
import { reserveStock, releaseStock, modifyStock } from '~~/server/services/inventory.service'
import { transactionService } from '~~/server/services/transaction.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import type { PaymentMethod, PaymentType } from '~~/shared/utils/constants'
import { getImage } from '~~/shared/utils/helper'
import { cleanId } from '~~/server/utils/mongo.helper'

export const commerceService = {

  /**
   * Create Order (New -> Pending)
   * Validates items, creates snapshot data, reserves stock.
   */
  async createOrder(orderData: {
    customerId: string
    userId?: string
    items: Array<{
      itemId: string
      variantId?: string
      quantity: number
      price?: number
      thumbnail?: string
    }>
    shippingAddress?: any
    shippingFee?: number
    shippingInfo?: {
      carrierCode?: string
      carrierName?: string
      trackingNumber?: string
      shipmentStatus?: string
      currentLocation?: string
      shippingFeePaidToCarrier?: number
    }
    discountAmount?: number
    currency?: string
    note?: string
    ip?: string | null
    channel?: string
    payment?: {
      type: PaymentType
      amount?: number
      method?: PaymentMethod
      bankingDetails?: {
        bankName?: string
        number?: string
        owner?: string
        qrCode?: any
      }
    }
  }, warehouseId?: string) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      // Resolve warehouse
      let targetWarehouseId = warehouseId
      if (!targetWarehouseId) {
        const firstWarehouse = await Warehouse.findOne({ status: 'active' }).session(session).lean()
        if (!firstWarehouse) throw new Error('No active warehouse found')
        targetWarehouseId = firstWarehouse._id.toString()
      }

      // Process items and create snapshots
      const orderItems = []
      let itemsPrice = 0

      for (const i of orderData.items) {
        // Fetch item data
        const cleanItemId = cleanId(i.itemId)
        const item = await Item.findById(cleanItemId).session(session)
        if (!item) throw new Error(`Item not found: ${cleanItemId}`)

        // Get variant
        let variant = null
        if (i.variantId) {
          variant = item.variants?.find((v: any) => v._id.toString() === i.variantId)
          if (!variant) throw new Error(`Variant not found: ${i.variantId}`)
        }

        // --- RESERVE STOCK VIA INVENTORY SERVICE ---
        await reserveStock(session, {
          itemId: cleanItemId,
          variantId: i.variantId,
          warehouseId: targetWarehouseId!,
          quantity: i.quantity
        })

        // Find supplier from Relationship
        const supplierRecord = await Supplier.findOne({ itemsSupplied: cleanItemId }).session(session).lean()
        const supplierId = supplierRecord?._id || null

        // Create snapshot
        const titleObj = item.title instanceof Map ? Object.fromEntries(item.title) : item.title
        const itemName = titleObj?.vi || titleObj?.en || 'Unknown Item'
        const price = i.price || variant?.salePrice || variant?.basePrice || item.salePrice || item.basePrice || 0

        const snapshot = {
          itemId: item._id,
          variantId: i.variantId || null,
          supplierId,
          itemName,
          sku: variant?.sku || item.sku || '',
          attributes: variant?.attributes || {},
          price,
          quantity: i.quantity,
          thumbnail: getImage(variant?.thumbnail || item.thumbnail) || null
        }

        orderItems.push(snapshot)
        itemsPrice += price * i.quantity
      }

      const discountAmount = orderData.discountAmount || 0
      const shippingFee = orderData.shippingFee || 0
      const totalAmount = itemsPrice + shippingFee - discountAmount

      // Generate Order Code
      const code = await generateCodeCounter('ORD', 'orders', 'YYMMDD', 6, session)

      // In this new structure, userId is the OPERATOR (Staff or Customer)
      // customerId remains the BUSINESS ENTITY (Receiver)

      const payment = orderData.payment

      // Create order
      const order = new Order({
        code,
        customerId: orderData.customerId,
        userId: orderData.userId || null,
        shippingAddress: orderData.shippingAddress || {},
        items: orderItems,
        itemsPrice,
        shippingFee,
        discountAmount,
        totalAmount,
        currency: orderData.currency || 'VND',
        orderStatus: 'pending',
        paymentStatus: 'unpaid',
        paymentMethod: payment?.method || 'cash',
        channel: orderData.channel || 'admin',
        bankingDetails: payment?.bankingDetails,
        note: orderData.note || '',
        warehouseId: targetWarehouseId, // Store warehouse used for reservations
        shippingInfo: orderData.shippingInfo || {
          carrierCode: 'manual',
          carrierName: 'Tự giao hàng',
          trackingNumber: '',
          shipmentStatus: 'ready_to_pick',
          currentLocation: 'Kho xuất hàng',
          shippingFeePaidToCarrier: 0
        }
      })

      // NEW: Handle initial payment
      if (payment && payment.type !== 'debt') {
        const payAmount = payment.amount !== undefined ? payment.amount : (payment.type === 'now' ? totalAmount : 0)

        if (payAmount > 0) {
          const paymentCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session)
          await PaymentTransaction.create([{
            code: paymentCode,
            amount: payAmount,
            type: 'in',
            category: 'sale',
            source: 'admin',
            referenceId: order._id as any,
            referenceModel: 'Order',
            referenceCode: order.code || `ORD-${order._id.toString().slice(-6)}`,
            partnerId: order.customerId ? new mongoose.Types.ObjectId(order.customerId.toString()) : undefined,
            partnerType: 'Customer',
            method: payment.method || 'cash',
            status: 'completed',
            note: `Initial payment for order ${order.code || order._id}`,
            createdBy: orderData.userId ? new mongoose.Types.ObjectId(orderData.userId) : undefined
          }], { session })

          // Update initial status
          if (payAmount >= totalAmount) {
            order.paymentStatus = 'paid'
          } else {
            order.paymentStatus = 'partial'
          }
          order.paidAmount = payAmount
        }
      }

      await order.save({ session })

      // Log history
      await historyService.logChange({
        model: Order,
        docId: order._id,
        actor: orderData.userId || null,
        ip: orderData.ip || null,
        before: null,
        after: order.toObject(),
        action: 'create',
        session
      })

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Cancel Order
   * Releases reserved stock.
   */
  async cancelOrder(orderId: string, userId: string, warehouseId?: string, ip?: string | null) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')
      if (order.orderStatus === 'cancelled') throw new Error('Order is already cancelled')
      if (order.orderStatus === 'shipped' || order.orderStatus === 'completed') {
        throw new Error('Cannot cancel shipped or completed order')
      }

      // If warehouseId provided use it, otherwise use order.warehouseId
      let targetWarehouseId = warehouseId || (order as any).warehouseId?.toString()
      if (!targetWarehouseId) {
        // Fallback to active warehouse
        const wh = await Warehouse.findOne({ status: 'active' }).session(session).lean()
        targetWarehouseId = wh?._id.toString()
      }
      if (!targetWarehouseId) throw new Error('Warehouse not specified for order')

      // --- RELEASE STOCK VIA INVENTORY SERVICE ---
      for (const i of order.items) {
        await releaseStock(session, {
          itemId: i.itemId.toString(),
          variantId: i.variantId?.toString(),
          warehouseId: targetWarehouseId,
          quantity: i.quantity || 0
        })
      }

      // Update order status
      const oldStatus = order.orderStatus
      order.orderStatus = 'cancelled'
      await order.save({ session })

      // Log history
      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'cancel',
        session,
        customChanges: { orderStatus: { from: oldStatus, to: 'cancelled' } }
      })

      // Notify Customer
      await notificationService.sendToCustomer(order.customerId.toString(), {
        title: 'Order Cancelled',
        message: `Your order ${order.code || order._id} has been cancelled.`,
        type: 'order',
        actionUrl: `/customer/orders/${order._id}`,
        priority: 'high'
      })

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Confirm Order (Pending -> Processing)
   */
  async confirmOrder(orderId: string, userId: string, ip?: string | null) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')
      if (order.orderStatus !== 'pending') throw new Error('Order must be pending to confirm')

      const oldStatus = order.orderStatus
      order.orderStatus = 'processing'
      await order.save({ session })

      // Log history
      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'confirm',
        session,
        customChanges: { orderStatus: { from: oldStatus, to: 'processing' } }
      })

      // Notify Customer
      await notificationService.sendToCustomer(order.customerId.toString(), {
        title: 'Order Confirmed',
        message: `Your order ${order.code || order._id} is now processing.`,
        type: 'order',
        actionUrl: `/customer/orders/${order._id}`
      })

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Ship Order (Processing -> Shipped)
   * Converts Reservation to Real Deduction (Move).
   */
  async shipOrder(
    orderId: string,
    userId: string,
    shippingOptions?: string | {
      warehouseId?: string
      carrierCode?: string
      carrierName?: string
      serviceCode?: string
      serviceName?: string
      trackingNumber?: string
      codAmount?: number
      shippingFeePaidToCarrier?: number
      weight?: number
      dimensions?: { length: number; width: number; height: number }
      note?: string
    },
    ip?: string | null
  ) {
    const opts = typeof shippingOptions === 'string'
      ? { warehouseId: shippingOptions, carrierCode: 'manual' }
      : (shippingOptions || { carrierCode: 'manual' })

    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')
      if (order.orderStatus !== 'processing') throw new Error('Order must be processing to ship')

      // Resolve warehouse (prefer passed warehouseId)
      let targetWarehouseId = opts.warehouseId || (order as any).warehouseId?.toString()
      if (!targetWarehouseId) {
        // Fallback if legacy order
        const wh = await Warehouse.findOne({ status: 'active' }).session(session).lean()
        targetWarehouseId = wh?._id.toString()
      }
      if (!targetWarehouseId) throw new Error('Warehouse not specified for order')

      for (const i of order.items) {
        // 1. Release Reservation
        await releaseStock(session, {
          itemId: i.itemId.toString(),
          variantId: i.variantId?.toString(),
          warehouseId: targetWarehouseId,
          quantity: i.quantity || 0
        })

        // 2. Deduct Real Stock (Sell)
        await modifyStock(session, {
          itemId: i.itemId.toString(),
          variantId: i.variantId?.toString(),
          warehouseId: targetWarehouseId,
          quantityChange: -1 * (i.quantity || 0),
          type: 'export',
          referenceId: order._id,
          referenceCode: order.code || order._id.toString(),
          referenceModel: 'Order',
          reason: `Order Shipped #${order.code || order._id}`,
          userId
        })
      }

      const oldStatus = order.orderStatus
      order.orderStatus = 'shipped'
      await order.save({ session })

      // Log history
      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'ship',
        session,
        customChanges: { orderStatus: { from: oldStatus, to: 'shipped' } }
      })

      await session.commitTransaction()

      // Create shipment record (either 3rd-party carrier or manual delivery)
      try {
        const { shippingService } = await import('./shipping.service')
        await shippingService.createOrderShipment(orderId, {
          warehouseId: targetWarehouseId,
          carrierCode: opts.carrierCode || 'manual',
          carrierName: opts.carrierName,
          serviceCode: opts.serviceCode,
          serviceName: opts.serviceName,
          trackingNumber: opts.trackingNumber,
          codAmount: opts.codAmount,
          weight: opts.weight,
          dimensions: opts.dimensions,
          note: opts.note,
          shippingFeePaidToCarrier: opts.shippingFeePaidToCarrier
        }, userId, ip)
      } catch (shipErr: any) {
        console.error('Failed to create shipment record during shipOrder:', shipErr.message)
      }

      // Notify Customer
      const updatedOrder = await Order.findById(orderId)
      const carrierText = updatedOrder?.shippingInfo?.carrierName ? ` qua ${updatedOrder.shippingInfo.carrierName}` : ''
      const trackingText = updatedOrder?.shippingInfo?.trackingNumber ? ` (Mã vận đơn: ${updatedOrder.shippingInfo.trackingNumber})` : ''

      await notificationService.sendToCustomer(order.customerId.toString(), {
        title: 'Order Shipped',
        message: `Đơn hàng ${order.code || order._id} của bạn đã được xuất kho và giao${carrierText}${trackingText}!`,
        type: 'order',
        actionUrl: `/customer/orders/${order._id}`
      })

      return updatedOrder || order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Complete Order (Shipped -> Completed)
   * Indicates customer received the goods.
   */
  async completeOrder(orderId: string, userId: string, payment?: any, ip?: string | null) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')

      // Allow complete only if shipped (or processing if we want to skip shipping step in some cases, but sticking to standard flow)
      if (order.orderStatus !== 'shipped') throw new Error('Order must be shipped to complete')

      const oldStatus = order.orderStatus
      const oldPaymentStatus = order.paymentStatus

      order.orderStatus = 'completed'

      // If completed, handle final payment
      const remainingAmount = Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0))

      if (payment && payment.type !== 'debt') {
        const payAmount = payment.amount !== undefined ? payment.amount : remainingAmount
        if (payAmount > 0) {
          const paymentCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session)
          await PaymentTransaction.create([{
            code: paymentCode,
            amount: payAmount,
            type: 'in',
            category: 'sale',
            source: 'admin',
            referenceId: order._id as any,
            referenceModel: 'Order',
            referenceCode: order.code || `ORD-${order._id.toString().slice(-6)}`,
            partnerId: order.customerId ? new mongoose.Types.ObjectId(order.customerId.toString()) : undefined,
            partnerType: 'Customer',
            method: payment.method || 'cash',
            status: 'completed',
            note: payment.note || `Final payment on order completion (#${order.code || order._id})`,
            bankingDetails: payment.bankingDetails,
            createdBy: new mongoose.Types.ObjectId(userId)
          }], { session })
          order.paymentMethod = payment.method || 'cash'
          order.bankingDetails = payment.bankingDetails

          order.paidAmount = (order.paidAmount || 0) + payAmount
        }
      } else if (!payment && remainingAmount > 0 && order.paymentStatus !== 'paid') {
        // Fallback: Auto-payment if no payload provided and not fully paid
        const paymentCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session)
        await PaymentTransaction.create([{
          code: paymentCode,
          amount: remainingAmount,
          type: 'in',
          category: 'sale',
          source: 'admin',
          referenceId: order._id as any,
          referenceModel: 'Order',
          referenceCode: order.code || `ORD-${order._id.toString().slice(-6)}`,
          partnerId: order.customerId ? new mongoose.Types.ObjectId(order.customerId.toString()) : undefined,
          partnerType: 'Customer',
          method: 'cash',
          status: 'completed',
          note: `Auto-payment on order completion (#${order.code || order._id})`,
          createdBy: new mongoose.Types.ObjectId(userId)
        }], { session })

        order.paidAmount = (order.paidAmount || 0) + remainingAmount
      }

      // Re-verify status
      if ((order.paidAmount || 0) >= order.totalAmount) {
        order.paymentStatus = 'paid'
      } else if ((order.paidAmount || 0) > 0) {
        order.paymentStatus = 'partial'
      }

      await order.save({ session })

      // Log history
      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'complete',
        session,
        customChanges: {
          orderStatus: { from: oldStatus, to: 'completed' },
          paymentStatus: { from: oldPaymentStatus, to: 'paid' }
        }
      })

      // Notify Customer
      await notificationService.sendToCustomer(order.customerId.toString(), {
        title: 'Order Completed',
        message: `Your order ${order.code || order._id} has been completed. Thank you!`,
        type: 'order',
        actionUrl: `/customer/orders/${order._id}`
      })

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * POS Checkout (Atomic Transaction)
   * Creates Order (Completed), Deducts Stock (Hand) directly (no reservation).
   */
  async checkoutPos(payload: {
    items: any[]
    customerId: string
    userId: string
    paymentMethod: string
    warehouseId: string
    amountGiven?: number
    discountAmount?: number
    note?: string
    ip?: string | null
  }) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const { items, customerId, userId, warehouseId, paymentMethod } = payload
      const itemsPrice = items.reduce((acc: number, i: any) => acc + (i.price * i.quantity), 0)
      const totalAmount = itemsPrice - (payload.discountAmount || 0)

      // 1. Generation order metadata beforehand
      const orderId = new mongoose.Types.ObjectId()
      const code = await generateCodeCounter('ORD', 'orders', 'YYMMDD', 6, session)

      const orderItems: any[] = []

      // 2. Process Items (Snapshots + Stock Deduction)
      for (const i of items) {
        const cleanItemId = cleanId(i.itemId)
        const item = await Item.findById(cleanItemId).session(session).lean()
        if (!item) throw new Error(`Item not found: ${cleanItemId}`)
        const variant = i.variantId ? item.variants?.find((v: any) => v._id.toString() === i.variantId) : null

        // --- DIRECT STOCK DEDUCTION ---
        await modifyStock(session, {
          itemId: cleanItemId,
          variantId: i.variantId,
          warehouseId: warehouseId,
          quantityChange: -1 * i.quantity,
          type: 'export',
          referenceId: orderId, // Pass the pre-generated ID
          referenceCode: code,
          referenceModel: 'Order',
          reason: 'POS Sale',
          userId
        })

        // Find supplier from Relationship
        const supplierRecord = await Supplier.findOne({ itemsSupplied: cleanItemId }).session(session).lean()
        const supplierId = supplierRecord?._id || null

        // Snapshot
        const titleObj = item.title instanceof Map ? Object.fromEntries(item.title) : item.title
        const itemName = titleObj?.vi || titleObj?.en || 'Unknown'

        const snapshot = {
          itemId: item._id,
          variantId: i.variantId || null,
          supplierId,
          itemName,
          sku: variant?.sku || item.sku || '',
          attributes: variant?.attributes || {},
          price: i.price,
          quantity: i.quantity,
          thumbnail: getImage(variant?.thumbnail || item.thumbnail) || null
        }
        orderItems.push(snapshot)
      }

      // 3. Create Order
      const order = new Order({
        _id: orderId,
        code,
        customerId: (payload.customerId && payload.customerId !== 'guest') ? new mongoose.Types.ObjectId(payload.customerId) : null,
        userId: payload.userId ? new mongoose.Types.ObjectId(payload.userId) : null, // The Staff performing POS sale
        items: orderItems,
        itemsPrice,
        totalAmount,
        orderStatus: 'completed',
        paymentStatus: 'paid',
        paidAmount: totalAmount,
        channel: 'pos',
        note: payload.note || 'POS Checkout',
        warehouseId: payload.warehouseId ? new mongoose.Types.ObjectId(payload.warehouseId) : null
      })
      await order.save({ session })

      await historyService.logChange({
        model: Order,
        docId: order._id,
        actor: payload.userId,
        ip: payload.ip || null,
        before: null,
        after: order.toObject(),
        action: 'create',
        session
      })

      // 3. Update Ref Code in Transactions (Optional cleanup step, or pass order._id above if we instantiated Order earlier)
      // For simplicity in this Refactor, we accept that 'referenceId' in transaction might need to be set properly.
      // Ideally: const order = new Order(); order._id... then modifyStock(..., { referenceId: order._id })
      // For now, let's leave as is for brevity or improve next step.

      // 4. Payment Transaction
      const paymentCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session)
      await PaymentTransaction.create([{
        code: paymentCode,
        amount: totalAmount,
        type: 'in',
        category: 'sale',
        source: 'pos',
        referenceId: order._id as any,
        referenceModel: 'Order',
        referenceCode: `POS-${order._id}`,
        partnerId: (customerId && customerId !== 'guest') ? new mongoose.Types.ObjectId(customerId) : undefined,
        partnerType: 'Customer',
        method: paymentMethod,
        status: 'completed',
        note: 'POS Payment',
        createdBy: new mongoose.Types.ObjectId(userId)
      }], { session })

      // 5. Notify Customer if linked
      if (order.customerId) {
        await notificationService.sendToCustomer(order.customerId.toString(), {
          title: 'New POS Purchase',
          message: `Your purchase ${order.code || order._id} at POS is successful.`,
          type: 'order',
          actionUrl: `/customer/orders/${order._id}`
        })
      }

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Return Order Items
   */
  async returnOrder(orderId: string, items: Array<{ itemId: string, quantity: number }>, action: 'restock' | 'discard', userId: string, warehouseId: string, ip?: string | null) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')

      let totalRefund = 0

      for (const returnItem of items) {
        const cleanReturnItemId = cleanId(returnItem.itemId)
        const orderItem = order.items.find((oi: any) => oi.itemId?.toString() === cleanReturnItemId)
        if (!orderItem) continue

        if (orderItem.quantity - (orderItem.returnedQuantity || 0) < returnItem.quantity) {
          throw new Error(`Cannot return more than sold for item ${orderItem.sku}`)
        }

        orderItem.returnedQuantity = (orderItem.returnedQuantity || 0) + returnItem.quantity
        totalRefund += orderItem.price * returnItem.quantity

        if (action === 'restock') {
          // --- RESTOCK VIA INVENTORY SERVICE ---
          await modifyStock(session, {
            itemId: (orderItem.itemId as any).toString(),
            variantId: orderItem.variantId?.toString(),
            warehouseId,
            quantityChange: returnItem.quantity,
            type: 'return_in',
            referenceId: order._id,
            referenceCode: `RET-${order.code || order._id}`,
            referenceModel: 'Order',
            reason: 'Customer Return',
            userId
          })
        }
      }

      if (totalRefund > 0) {
        order.paymentStatus = 'refunded'
        // Create Refund Transaction
        await transactionService.create({
          amount: totalRefund,
          type: 'out',
          category: 'refund',
          source: 'admin',
          referenceId: order._id as any,
          referenceModel: 'Order',
          referenceCode: `RET-${order._id}`,
          partnerId: order.customerId ? new mongoose.Types.ObjectId(order.customerId.toString()) : undefined,
          partnerType: 'Customer',
          method: 'cash',
          status: 'completed',
          note: 'Refund for return',
          createdBy: new mongoose.Types.ObjectId(userId)
        }, session)
      }

      await order.save({ session })

      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'return',
        session,
        customChanges: { items, action }
      })
      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  },

  /**
   * Update Order Diff (Admin only usually)
   * Handles changes in items, adjusts reservations, updates order sums.
   */
  async updateOrderDiff(orderId: string, newItems: Array<{ itemId: string, variantId?: string, quantity: number }>, userId: string, warehouseId?: string, ip?: string | null) {
    const session = await mongoose.startSession()
    session.startTransaction()

    try {
      const order = await Order.findById(orderId).session(session)
      if (!order) throw new Error('Order not found')

      // Allow update only if not shipped/completed/cancelled
      if (['shipped', 'completed', 'cancelled'].includes(order.orderStatus)) {
        throw new Error(`Cannot update items for order with status: ${order.orderStatus}`)
      }

      const targetWarehouseId = warehouseId || (order as any).warehouseId?.toString()
      if (!targetWarehouseId) throw new Error('Warehouse not specified for order')

      const oldItems = order.items || []
      const updatedOrderItems = []
      let itemsPrice = 0

      // Map old items for easy lookup
      const oldItemsMap = new Map()
      for (const item of oldItems) {
        const key = `${item.itemId}_${item.variantId || 'null'}`
        oldItemsMap.set(key, item)
      }

      // Process New Items
      for (const newItem of newItems) {
        const key = `${newItem.itemId}_${newItem.variantId || 'null'}`
        const oldItem = oldItemsMap.get(key)

        const cleanNewItemId = cleanId(newItem.itemId)
        const currentQty = oldItem ? (oldItem.quantity || 0) : 0
        const newQty = newItem.quantity
        const diff = newQty - currentQty

        if (diff > 0) {
          // Reserve more
          await reserveStock(session, {
            itemId: cleanNewItemId,
            variantId: newItem.variantId,
            warehouseId: targetWarehouseId,
            quantity: diff
          })
        } else if (diff < 0) {
          // Release some
          await releaseStock(session, {
            itemId: cleanNewItemId,
            variantId: newItem.variantId,
            warehouseId: targetWarehouseId,
            quantity: Math.abs(diff)
          })
        }

        // Create/Update snapshot
        let snapshot: any = null

        if (!oldItem) {
          // Fetch fresh item data for new snapshot
          const cleanNewItemIdSnapshot = cleanId(newItem.itemId)
          const itemDoc = await Item.findById(cleanNewItemIdSnapshot).session(session).lean()
          if (!itemDoc) throw new Error(`Item not found: ${cleanNewItemIdSnapshot}`)

          let variantDoc = null
          if (newItem.variantId) {
            variantDoc = itemDoc.variants?.find((v: any) => v._id.toString() === newItem.variantId)
            if (!variantDoc) throw new Error(`Variant not found: ${newItem.variantId}`)
          }

          const supplierRecord = await Supplier.findOne({ itemsSupplied: cleanNewItemIdSnapshot }).session(session).lean()
          const titleObj = itemDoc.title instanceof Map ? Object.fromEntries(itemDoc.title) : itemDoc.title
          const itemName = titleObj?.vi || titleObj?.en || 'Unknown Item'
          const price = variantDoc?.salePrice || variantDoc?.basePrice || itemDoc.salePrice || itemDoc.basePrice || 0

          snapshot = {
            itemId: itemDoc._id,
            variantId: newItem.variantId || null,
            supplierId: supplierRecord?._id || null,
            itemName,
            sku: variantDoc?.sku || itemDoc.sku || '',
            attributes: variantDoc?.attributes || {},
            price,
            quantity: newQty,
            thumbnail: getImage(variantDoc?.thumbnail || itemDoc.thumbnail) || null
          }
        } else {
          snapshot = oldItem.toObject ? oldItem.toObject() : { ...oldItem }
          snapshot.quantity = newQty
        }

        updatedOrderItems.push(snapshot)
        itemsPrice += snapshot.price * newQty

        // Remove from map to track deleted items
        oldItemsMap.delete(key)
      }

      // Release stock for items no longer in order
      for (const [key, removedItem] of oldItemsMap.entries()) {
        await releaseStock(session, {
          itemId: removedItem.itemId.toString(),
          variantId: removedItem.variantId?.toString(),
          warehouseId: targetWarehouseId,
          quantity: removedItem.quantity || 0
        })
      }

      // Update Order sums
      const discountAmount = order.discountAmount || 0
      const shippingFee = order.shippingFee || 0
      const totalAmount = itemsPrice + shippingFee - discountAmount

      const previousItems = order.items.map((i: any) => (i.toObject ? i.toObject() : { ...i }))
      order.items = updatedOrderItems
      order.itemsPrice = itemsPrice
      order.totalAmount = totalAmount
      if (warehouseId) (order as any).warehouseId = warehouseId

      await order.save({ session })

      await historyService.logChange({
        model: Order,
        docId: orderId,
        actor: userId,
        ip: ip || null,
        before: null,
        after: order.toObject(),
        action: 'update_items',
        session,
        customChanges: {
          items: { from: previousItems, to: updatedOrderItems }
        }
      })

      // Update debt status in case totalAmount changed
      await transactionService.updateDebtStatus(orderId, 'Order', session)

      await session.commitTransaction()
      return order
    } catch (e) {
      await session.abortTransaction()
      throw e
    } finally {
      session.endSession()
    }
  }
}

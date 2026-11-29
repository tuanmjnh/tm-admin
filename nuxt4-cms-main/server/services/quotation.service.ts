import mongoose from 'mongoose'
import { createError } from 'h3'
import { Quotation, type IQuotationDocument } from '~~/server/models/Quotation'
import { Item } from '~~/server/models/Item'
import { Customer } from '~~/server/models/Customer'
import { historyService } from '~~/server/services/history.service'
import { notificationService } from '~~/server/services/notification.service'
import { commerceService } from '~~/server/services/commerce.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { getImage } from '~~/shared/utils/helper'

export const quotationService = {
    sanitizeForCustomer(quotation: any) {
    if (!quotation) return null
    const doc = typeof quotation.toObject === 'function' ? quotation.toObject() : JSON.parse(JSON.stringify(quotation))

    delete doc.estimatedCost
    delete doc.estimatedProfit
    delete doc.internalNote

    if (Array.isArray(doc.items)) {
      doc.items = doc.items.map((item: any) => {
        const sanitizedItem = { ...item }
        delete sanitizedItem.importPrice
        delete sanitizedItem.supplierId
        return sanitizedItem
      })
    }

    return doc
  },

    calculateTotals(items: any[], discountAmount = 0, shippingFee = 0) {
    let itemsPrice = 0
    let estimatedCost = 0

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity) || 1)
      const qPrice = Math.max(0, Number(item.quotedPrice !== undefined ? item.quotedPrice : item.basePrice) || 0)
      const impPrice = Math.max(0, Number(item.importPrice) || 0)

      itemsPrice += qPrice * qty
      estimatedCost += impPrice * qty
    }

    const safeDiscount = Math.max(0, Number(discountAmount) || 0)
    const safeShipping = Math.max(0, Number(shippingFee) || 0)
    const totalAmount = Math.max(0, itemsPrice + safeShipping - safeDiscount)
    const estimatedProfit = totalAmount - estimatedCost

    return {
      itemsPrice,
      estimatedCost,
      totalAmount,
      estimatedProfit,
      discountAmount: safeDiscount,
      shippingFee: safeShipping
    }
  },

    async resolveItemSnapshots(rawItems: any[], isCustomer = false) {
    const resolvedItems = []

    for (const raw of rawItems) {
      const itemDoc = await Item.findById(raw.itemId).lean() as any
      if (!itemDoc) {
        throw createError({
          statusCode: 404,
          statusMessage: 'error.product_not_found',
          message: `Product not found: ${raw.itemId}`
        })
      }

      let variant: any = null
      if (raw.variantId && Array.isArray(itemDoc.variants)) {
        variant = itemDoc.variants.find((v: any) => v._id?.toString() === raw.variantId.toString())
      }

      let itemName = ''
      if (typeof itemDoc.title === 'object' && itemDoc.title !== null) {
        itemName = itemDoc.title.vi || itemDoc.title.en || Object.values(itemDoc.title)[0] || 'Product'
      } else {
        itemName = String(itemDoc.title || 'Product')
      }

      const sku = variant?.sku || itemDoc.sku || ''
      const attributes = variant?.attributes || raw.attributes || {}
      const thumbnail = getImage(variant?.thumbnail || itemDoc.thumbnail) || ''
      const uom = itemDoc.uom || ''

      const basePrice = Number(variant?.salePrice || variant?.basePrice || itemDoc.salePrice || itemDoc.basePrice || 0)

      let resolvedImportPrice = 0
      if (!isCustomer && raw.importPrice !== undefined) {
        resolvedImportPrice = Number(raw.importPrice)
      } else {
        if (raw.supplierId && Array.isArray(itemDoc.supplierPrices)) {
          const matchedSp = itemDoc.supplierPrices.find((sp: any) => sp.supplierId?.toString() === raw.supplierId.toString())
          if (matchedSp?.price) {
            resolvedImportPrice = Number(matchedSp.price)
          }
        }
        if (!resolvedImportPrice) {
          resolvedImportPrice = Number(variant?.lastImportPrice || itemDoc.lastImportPrice || 0)
        }
      }

      let quotedPrice = basePrice
      if (!isCustomer && raw.quotedPrice !== undefined) {
        quotedPrice = Number(raw.quotedPrice)
      }

      resolvedItems.push({
        _id: raw._id || new mongoose.Types.ObjectId(),
        itemId: itemDoc._id,
        variantId: variant?._id || null,
        supplierId: raw.supplierId ? new mongoose.Types.ObjectId(raw.supplierId) : null,
        itemName,
        sku,
        attributes,
        thumbnail,
        uom,
        importPrice: resolvedImportPrice,
        basePrice,
        quotedPrice,
        requestedPrice: raw.requestedPrice !== undefined && raw.requestedPrice !== null ? Number(raw.requestedPrice) : null,
        quantity: Math.max(1, Number(raw.quantity) || 1),
        note: raw.note || ''
      })
    }

    return resolvedItems
  },

    async createQuotation(data: any, user: any, isCustomer = false) {
    const code = await generateCodeCounter('QUO', 'quotations', 'YYMM', 4)

    let customerId = data.customerId
    if (isCustomer) {
      if (!user.customerId) {
        throw createError({ statusCode: 400, statusMessage: 'error.customer_account_required', message: 'Customer account required' })
      }
      customerId = user.customerId
    }

    const customerDoc = await Customer.findById(customerId).lean() as any
    if (!customerDoc) {
      throw createError({ statusCode: 404, statusMessage: 'error.customer_not_found', message: 'Customer not found' })
    }

    const resolvedItems = await this.resolveItemSnapshots(data.items || [], isCustomer)
    const discountAmount = isCustomer ? 0 : Number(data.discountAmount || 0)
    const shippingFee = isCustomer ? 0 : Number(data.shippingFee || 0)

    const totals = this.calculateTotals(resolvedItems, discountAmount, shippingFee)

    let status = 'draft'
    if (isCustomer) {
      status = data.action === 'draft' ? 'draft' : 'submitted'
    } else {
      if (data.action === 'send_quote') status = 'quoted'
      else if (data.action === 'confirm') status = 'confirmed'
      else status = 'draft'
    }

    const shippingAddress = data.shippingAddress || (customerDoc.addresses && customerDoc.addresses[0]) || {
      fullName: customerDoc.fullName || user.name || '',
      phone: customerDoc.phone || '',
      street: '',
      ward: '',
      district: '',
      city: '',
      country: 'Vietnam'
    }

    const quotation = new Quotation({
      code,
      version: 1,
      customerId,
      userId: user.userId,
      assignedStaffId: isCustomer ? null : (data.assignedStaffId || user.userId),
      channel: isCustomer ? 'portal' : 'admin',
      status,
      validUntil: isCustomer ? null : (data.validUntil || Date.now() + 7 * 86400000),
      warehouseId: data.warehouseId || null,
      convertedOrderId: null,
      items: resolvedItems,
      itemsPrice: totals.itemsPrice,
      discountAmount: totals.discountAmount,
      shippingFee: totals.shippingFee,
      totalAmount: totals.totalAmount,
      estimatedCost: totals.estimatedCost,
      estimatedProfit: totals.estimatedProfit,
      shippingAddress,
      customerNote: data.customerNote || '',
      adminNote: isCustomer ? '' : (data.adminNote || ''),
      internalNote: isCustomer ? '' : (data.internalNote || ''),
      isDeleted: false,
      history: [{
        at: Date.now(),
        by: user.userId,
        action: 'create',
        changes: { status, version: 1 }
      }]
    })

    const saved = await quotation.save()

    if (status === 'submitted') {
      await notificationService.sendToAdmins({
        title: `Yêu cầu báo giá mới: ${code}`,
        message: `Khách hàng ${customerDoc.fullName || customerDoc.code} vừa gửi yêu cầu báo giá ${code}.`,
        type: 'order',
        priority: 'high',
        actionUrl: `/commerce/quotations/${saved._id}`
      })
    } else if (status === 'quoted') {
      await notificationService.sendToCustomer(customerId.toString(), {
        title: `Báo giá mới cho bạn: ${code}`,
        message: `Chúng tôi đã lập báo giá ${code} với tổng giá trị ${totals.totalAmount.toLocaleString()} đ.`,
        type: 'order',
        priority: 'normal',
        actionUrl: `/customer/quotations/${saved._id}`
      })
    }

    return isCustomer ? this.sanitizeForCustomer(saved) : saved
  },

    async updateQuotation(id: string, data: any, user: any, isCustomer = false, ip: string | null = null) {
    const quotation = await Quotation.findById(id)
    if (!quotation || quotation.isDeleted) {
      throw createError({ statusCode: 404, statusMessage: 'error.quotation_not_found', message: 'Quotation not found' })
    }

    if (quotation.status === 'converted') {
      throw createError({ statusCode: 400, statusMessage: 'error.quotation_already_converted', message: 'Cannot edit converted quotation' })
    }

    if (isCustomer) {
      if (!user.customerId || quotation.customerId.toString() !== user.customerId.toString()) {
        throw createError({ statusCode: 403, statusMessage: 'error.access_denied', message: 'Access denied' })
      }
    }

    const action = data.action
    const prevStatus = quotation.status
    let newStatus = prevStatus

    if (isCustomer) {
      if (action === 'confirm') {
        if (quotation.status !== 'quoted') {
          throw createError({ statusCode: 400, statusMessage: 'error.quotation_must_be_quoted', message: 'Only quoted quotations can be confirmed' })
        }
        newStatus = 'confirmed'
        quotation.status = newStatus

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'customer_confirm',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })

        await notificationService.sendToAdmins({
          title: `Khách hàng đã chốt báo giá: ${quotation.code}`,
          message: `Khách hàng đã đồng ý chốt báo giá ${quotation.code}. Sẵn sàng tạo đơn hàng.`,
          type: 'order',
          priority: 'high',
          actionUrl: `/commerce/quotations/${quotation._id}`
        })
      } else if (action === 'request_revision') {
        if (quotation.status !== 'quoted') {
          throw createError({ statusCode: 400, statusMessage: 'error.quotation_revision_not_allowed', message: 'Revision can only be requested on quoted quotations' })
        }
        newStatus = 'revision_requested'
        quotation.status = newStatus
        quotation.version += 1

        if (data.items) {
          quotation.items = await this.resolveItemSnapshots(data.items, true) as any
          const totals = this.calculateTotals(quotation.items, quotation.discountAmount, quotation.shippingFee)
          quotation.itemsPrice = totals.itemsPrice
          quotation.totalAmount = totals.totalAmount
          quotation.estimatedCost = totals.estimatedCost
          quotation.estimatedProfit = totals.estimatedProfit
        }

        if (data.customerNote !== undefined) quotation.customerNote = data.customerNote
        if (data.shippingAddress) quotation.shippingAddress = data.shippingAddress

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'customer_request_revision',
          customChanges: {
            status: { from: prevStatus, to: newStatus },
            version: quotation.version
          },
          ip
        })

        await notificationService.sendToAdmins({
          title: `Yêu cầu điều chỉnh báo giá: ${quotation.code} (v${quotation.version})`,
          message: `Khách hàng yêu cầu điều chỉnh báo giá ${quotation.code}.`,
          type: 'order',
          priority: 'high',
          actionUrl: `/commerce/quotations/${quotation._id}`
        })
      } else if (action === 'cancel') {
        newStatus = 'cancelled'
        quotation.status = newStatus

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'customer_cancel',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })
      } else if (action === 'submit') {
        if (quotation.status !== 'draft') {
          throw createError({ statusCode: 400, statusMessage: 'error.quotation_must_be_draft', message: 'Only draft quotations can be submitted' })
        }
        newStatus = 'submitted'
        quotation.status = newStatus

        if (data.items) {
          quotation.items = await this.resolveItemSnapshots(data.items, true) as any
          const totals = this.calculateTotals(quotation.items, 0, 0)
          quotation.itemsPrice = totals.itemsPrice
          quotation.totalAmount = totals.totalAmount
          quotation.estimatedCost = totals.estimatedCost
          quotation.estimatedProfit = totals.estimatedProfit
        }
        if (data.customerNote !== undefined) quotation.customerNote = data.customerNote

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'customer_submit',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })

        await notificationService.sendToAdmins({
          title: `Yêu cầu báo giá mới: ${quotation.code}`,
          message: `Khách hàng vừa gửi yêu cầu báo giá ${quotation.code}.`,
          type: 'order',
          priority: 'high',
          actionUrl: `/commerce/quotations/${quotation._id}`
        })
      } else {
        if (quotation.status !== 'draft') {
          throw createError({ statusCode: 400, statusMessage: 'error.quotation_edit_draft_only', message: 'Direct edit only allowed on draft status' })
        }
        if (data.items) {
          quotation.items = await this.resolveItemSnapshots(data.items, true) as any
          const totals = this.calculateTotals(quotation.items, 0, 0)
          quotation.itemsPrice = totals.itemsPrice
          quotation.totalAmount = totals.totalAmount
          quotation.estimatedCost = totals.estimatedCost
          quotation.estimatedProfit = totals.estimatedProfit
        }
        if (data.customerNote !== undefined) quotation.customerNote = data.customerNote
        if (data.shippingAddress) quotation.shippingAddress = data.shippingAddress
      }
    } else {
      if (action === 'send_quote') {
        newStatus = 'quoted'
        quotation.status = newStatus
        quotation.version += 1

        if (data.items) {
          quotation.items = await this.resolveItemSnapshots(data.items, false) as any
        }
        if (data.discountAmount !== undefined) quotation.discountAmount = Number(data.discountAmount)
        if (data.shippingFee !== undefined) quotation.shippingFee = Number(data.shippingFee)
        if (data.validUntil !== undefined) quotation.validUntil = data.validUntil
        if (data.adminNote !== undefined) quotation.adminNote = data.adminNote
        if (data.internalNote !== undefined) quotation.internalNote = data.internalNote
        if (data.assignedStaffId !== undefined) quotation.assignedStaffId = data.assignedStaffId

        const totals = this.calculateTotals(quotation.items, quotation.discountAmount, quotation.shippingFee)
        quotation.itemsPrice = totals.itemsPrice
        quotation.totalAmount = totals.totalAmount
        quotation.estimatedCost = totals.estimatedCost
        quotation.estimatedProfit = totals.estimatedProfit

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'admin_send_quote',
          customChanges: {
            status: { from: prevStatus, to: newStatus },
            version: quotation.version
          },
          ip
        })

        await notificationService.sendToCustomer(quotation.customerId.toString(), {
          title: `Báo giá cập nhật: ${quotation.code} (v${quotation.version})`,
          message: `Chúng tôi đã gửi báo giá ${quotation.code} với tổng giá trị ${totals.totalAmount.toLocaleString()} đ.`,
          type: 'order',
          priority: 'normal',
          actionUrl: `/customer/quotations/${quotation._id}`
        })
      } else if (action === 'confirm') {
        newStatus = 'confirmed'
        quotation.status = newStatus

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'admin_confirm',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })

        await notificationService.sendToCustomer(quotation.customerId.toString(), {
          title: `Báo giá đã được chốt: ${quotation.code}`,
          message: `Báo giá ${quotation.code} đã được xác nhận. Chúng tôi sẽ tiến hành tạo đơn hàng cho bạn.`,
          type: 'order',
          priority: 'high',
          actionUrl: `/customer/quotations/${quotation._id}`
        })
      } else if (action === 'reject') {
        newStatus = 'rejected'
        quotation.status = newStatus
        if (data.adminNote !== undefined) quotation.adminNote = data.adminNote

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'admin_reject',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })

        await notificationService.sendToCustomer(quotation.customerId.toString(), {
          title: `Báo giá bị từ chối: ${quotation.code}`,
          message: `Báo giá ${quotation.code} đã bị từ chối.`,
          type: 'order',
          priority: 'normal',
          actionUrl: `/customer/quotations/${quotation._id}`
        })
      } else if (action === 'cancel') {
        newStatus = 'cancelled'
        quotation.status = newStatus

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'admin_cancel',
          customChanges: { status: { from: prevStatus, to: newStatus } },
          ip
        })
      } else {
        if (data.items) {
          quotation.items = await this.resolveItemSnapshots(data.items, false) as any
        }
        if (data.customerId) quotation.customerId = data.customerId
        if (data.assignedStaffId !== undefined) quotation.assignedStaffId = data.assignedStaffId
        if (data.warehouseId !== undefined) quotation.warehouseId = data.warehouseId
        if (data.validUntil !== undefined) quotation.validUntil = data.validUntil
        if (data.discountAmount !== undefined) quotation.discountAmount = Number(data.discountAmount)
        if (data.shippingFee !== undefined) quotation.shippingFee = Number(data.shippingFee)
        if (data.shippingAddress) quotation.shippingAddress = data.shippingAddress
        if (data.customerNote !== undefined) quotation.customerNote = data.customerNote
        if (data.adminNote !== undefined) quotation.adminNote = data.adminNote
        if (data.internalNote !== undefined) quotation.internalNote = data.internalNote

        const totals = this.calculateTotals(quotation.items, quotation.discountAmount, quotation.shippingFee)
        quotation.itemsPrice = totals.itemsPrice
        quotation.totalAmount = totals.totalAmount
        quotation.estimatedCost = totals.estimatedCost
        quotation.estimatedProfit = totals.estimatedProfit

        await historyService.logChange({
          model: Quotation,
          docId: quotation._id.toString(),
          actor: user.userId,
          action: 'admin_update',
          customChanges: {
            itemsCount: quotation.items.length,
            totalAmount: quotation.totalAmount
          },
          ip
        })
      }
    }

    const saved = await quotation.save()
    return isCustomer ? this.sanitizeForCustomer(saved) : saved
  },

    async convertToOrder(id: string, user: any, ip: string | null = null) {
    const quotation = await Quotation.findById(id)
    if (!quotation || quotation.isDeleted) {
      throw createError({ statusCode: 404, statusMessage: 'error.quotation_not_found', message: 'Quotation not found' })
    }

    if (quotation.status !== 'confirmed') {
      throw createError({
        statusCode: 400,
        statusMessage: 'error.quotation_must_be_confirmed',
        message: `Only confirmed quotations can be converted to order (Current: ${quotation.status})`
      })
    }

    if (quotation.convertedOrderId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'error.quotation_already_converted',
        message: 'This quotation has already been converted to an order'
      })
    }

    const orderItems = quotation.items.map(i => ({
      itemId: i.itemId.toString(),
      variantId: i.variantId ? i.variantId.toString() : undefined,
      quantity: i.quantity,
      price: i.quotedPrice,
      thumbnail: i.thumbnail
    }))

    const orderResult = await commerceService.createOrder({
      customerId: quotation.customerId.toString(),
      userId: user.userId,
      items: orderItems,
      shippingAddress: quotation.shippingAddress,
      shippingFee: quotation.shippingFee,
      discountAmount: quotation.discountAmount,
      note: `Tạo từ Báo giá ${quotation.code}. ${quotation.adminNote || quotation.customerNote || ''}`.trim(),
      channel: quotation.channel,
      ip
    })

    const createdOrder = orderResult
    quotation.status = 'converted'
    quotation.convertedOrderId = createdOrder._id

    if (!quotation.history) (quotation as any).history = []
    ;(quotation.history as any).push({
      at: Date.now(),
      by: user.userId,
      ip,
      action: 'convert_to_order',
      changes: { orderId: createdOrder._id, orderCode: createdOrder.code }
    })

    await quotation.save()

    await notificationService.sendToCustomer(quotation.customerId.toString(), {
      title: `Đơn hàng mới từ Báo giá: ${createdOrder.code}`,
      message: `Báo giá ${quotation.code} đã được chuyển thành Đơn hàng ${createdOrder.code}.`,
      type: 'order',
      priority: 'high',
      actionUrl: `/customer/orders/${createdOrder._id}`
    })

    return {
      quotation: this.sanitizeForCustomer(quotation),
      order: createdOrder
    }
  },

    async listQuotations(filterOptions: any, isCustomer = false) {
    const {
      q,
      status,
      customerId,
      assignedStaffId,
      startDate,
      endDate,
      cursor,
      limit = 10
    } = filterOptions

    const filter: any = { isDeleted: false }

    if (isCustomer) {
      filter.customerId = customerId
    } else {
      if (customerId) filter.customerId = customerId
      if (assignedStaffId) filter.assignedStaffId = assignedStaffId
    }

    if (status) {
      filter.status = status
    }

    if (q) {
      filter.$or = [
        { code: { $regex: q.trim(), $options: 'i' } },
        { customerNote: { $regex: q.trim(), $options: 'i' } },
        { 'shippingAddress.fullName': { $regex: q.trim(), $options: 'i' } },
        { 'shippingAddress.phone': { $regex: q.trim(), $options: 'i' } }
      ]
    }

    if (startDate || endDate) {
      filter.createdAt = {}
      if (startDate) filter.createdAt.$gte = Number(startDate)
      if (endDate) filter.createdAt.$lte = Number(endDate)
    }

    if (cursor) {
      filter._id = { $lt: cursor }
    }

    const limitNum = Math.max(1, Math.min(50, Number(limit) || 10))

    let query = Quotation.find(filter)
      .sort({ _id: -1 })
      .limit(limitNum + 1)
      .populate('customerId', 'fullName code phone email')
      .populate('userId', 'name username email')
      .populate('assignedStaffId', 'name username email')

    const items = await query.lean()

    let nextCursor: string | null = null
    if (items.length > limitNum) {
      items.pop()
      nextCursor = items[items.length - 1]?._id?.toString() || null
    }

    let total = 0
    if (!cursor) {
      total = await Quotation.countDocuments(filter)
    }

    const processedItems = isCustomer ? items.map(this.sanitizeForCustomer) : items

    return {
      items: processedItems,
      nextCursor,
      total
    }
  },

    async getQuotationById(id: string, user: any, isCustomer = false) {
    const quotation = await Quotation.findById(id)
      .populate('customerId', 'fullName code phone email addresses')
      .populate('userId', 'name username email')
      .populate('assignedStaffId', 'name username email')
      .populate('warehouseId', 'title code')
      .populate('convertedOrderId', 'code orderStatus paymentStatus totalAmount')
      .lean()

    if (!quotation || quotation.isDeleted) {
      throw createError({ statusCode: 404, statusMessage: 'error.quotation_not_found', message: 'Quotation not found' })
    }

    if (isCustomer) {
      const custId = (quotation.customerId as any)?._id || quotation.customerId
      if (!user.customerId || custId?.toString() !== user.customerId.toString()) {
        throw createError({ statusCode: 403, statusMessage: 'error.access_denied', message: 'Access denied' })
      }
      return this.sanitizeForCustomer(quotation)
    }

    return quotation
  }
}

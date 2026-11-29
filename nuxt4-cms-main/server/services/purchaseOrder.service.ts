import mongoose from 'mongoose'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { Inventory } from '~~/server/models/Inventory'
import { InventoryTransaction } from '~~/server/models/InventoryTransaction'
import { Item } from '~~/server/models/Item'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'
import { syncTotalStock } from '~~/server/services/inventory.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { notificationService } from '~~/server/services/notification.service'
import { transactionService } from '~~/server/services/transaction.service'
import { historyService } from '~~/server/services/history.service'

/**
 * Purchase Order Service
 * Handles all business logic for purchase order management including
 * status transitions, reconciliation, and atomic completion transactions
 */

// ============================================
// HELPER FUNCTIONS
// ============================================

const populatePurchaseOrder = async (po: any) => {
  return await po.populate([
    { path: 'supplierId' },
    { path: 'warehouseId' },
    { path: 'createdBy', select: 'username email' },
    { path: 'items.itemId', select: 'title sku thumbnail' }
  ])
}

// ============================================
// VALIDATION FUNCTIONS
// ============================================

/**
 * Validate reconciliation data
 */
export const validateReconciliation = (items: any[]): { valid: boolean; errors: string[] } => {
  const errors: string[] = []

  if (!items || items.length === 0) {
    errors.push('Items array is required and cannot be empty')
    return { valid: false, errors }
  }

  items.forEach((item, index) => {
    // Validate required fields
    if (!item.itemId) {
      errors.push(`Item ${index + 1}: itemId is required`)
    }

    // Validate quantities
    if (typeof item.receivedQuantity !== 'number' || item.receivedQuantity < 0) {
      errors.push(`Item ${index + 1}: receivedQuantity must be a non-negative number`)
    }

    if (typeof item.rejectedQuantity !== 'number' || item.rejectedQuantity < 0) {
      errors.push(`Item ${index + 1}: rejectedQuantity must be a non-negative number`)
    }

    // Logical validation: received + rejected should not exceed ordered significantly
    // Allow some flexibility for surplus, but warn if too large
    const orderedQty = item.orderedQuantity || 0
    const receivedQty = item.receivedQuantity || 0
    const rejectedQty = item.rejectedQuantity || 0
    const total = receivedQty + rejectedQty

    if (total > orderedQty * 1.5) {
      // Allow 50% surplus as warning, not error
      // errors.push(`Item ${index + 1}: Total (received + rejected) is ${total}, much higher than ordered ${orderedQty}`)
    }
  })

  return { valid: errors.length === 0, errors }
}

/**
 * Calculate order totals
 */
export const calculateTotals = (items: any[]): { totalAmount: number; orderedTotalAmount: number; itemsCount: number } => {
  let totalAmount = 0
  let orderedTotalAmount = 0
  let itemsCount = 0

  items.forEach((item) => {
    const price = item.price || item.purchasePrice || 0

    // Actual: based on received if exists (for completed/receiving), else 0 or fallback?
    // User request: "Actual Payable is unit price * received quantity"
    const receivedQty = typeof item.receivedQuantity === 'number' ? item.receivedQuantity : 0
    totalAmount += receivedQty * price

    // Ordered: based on ordered/quantity
    const orderedQty = item.orderedQuantity || item.quantity || 0
    orderedTotalAmount += orderedQty * price

    itemsCount += orderedQty
  })

  return { totalAmount, orderedTotalAmount, itemsCount }
}

// ============================================
// STATUS TRANSITION FUNCTIONS
// ============================================

/**
 * Place order (Draft -> Ordered)
 */
export const placeOrder = async (
  poId: string,
  userId: string
): Promise<Models.PurchaseOrder> => {
  const po = await PurchaseOrder.findById(poId)
  if (!po) throw new Error('Purchase Order not found')

  if (po.status !== 'draft') {
    throw new Error(`Cannot place order. Current status is '${po.status}', expected 'draft'`)
  }

  const before = po.toObject()
  po.status = 'ordered'
  await po.save()

  // Log history
  await historyService.logChange({
    model: PurchaseOrder,
    docId: po._id,
    actor: userId,
    ip: null,
    before,
    after: po.toObject(),
    action: 'place_order',
    customChanges: { note: 'Order placed' }
  })

  // Notify Admin
  await notificationService.sendToAdmins({
    title: 'Purchase Order Placed',
    message: `PO ${po.code || po._id} has been placed.`,
    type: 'purchase_order',
    actionUrl: `/inventory/purchase-orders/${po._id}`
  })

  await populatePurchaseOrder(po)

  return po as any
}

/**
 * Start receiving process (ordered -> receiving)
 */
export const startReceiving = async (
  poId: string,
  userId: string
): Promise<Models.PurchaseOrder> => {
  const po = await PurchaseOrder.findById(poId)
  if (!po) throw new Error('Purchase Order not found')

  // Validate current status
  if (po.status !== 'ordered') {
    throw new Error(`Cannot start receiving. Current status is '${po.status}', expected 'ordered'`)
  }

  const before = po.toObject()
  // Update status
  po.status = 'receiving'
  await po.save()

  // Log history
  await historyService.logChange({
    model: PurchaseOrder,
    docId: po._id,
    actor: userId,
    ip: null,
    before,
    after: po.toObject(),
    action: 'start_receiving',
    customChanges: { note: 'Started receiving process' }
  })

  await populatePurchaseOrder(po)

  return po as any
}

/**
 * Submit reconciliation data (save received/rejected quantities)
 */
export const submitReconciliation = async (
  poId: string,
  items: any[],
  userId: string,
  note?: string
): Promise<Models.PurchaseOrder> => {
  // Validate reconciliation data
  const validation = validateReconciliation(items)
  if (!validation.valid) {
    throw new Error(`Validation failed: ${validation.errors.join(', ')}`)
  }

  const po = await PurchaseOrder.findById(poId)
  if (!po) throw new Error('Purchase Order not found')

  // Validate current status
  if (!['receiving', 'pending'].includes(po.status)) {
    throw new Error(`Cannot submit reconciliation. Current status is '${po.status}', expected 'receiving' or 'pending'`)
  }

  const before = po.toObject()
  // Update items with reconciliation data
  items.forEach((reconcileItem) => {
    // Extract itemId - handle both populated object and string
    const reconcileItemId = typeof reconcileItem.itemId === 'object'
      ? (reconcileItem.itemId as any)?._id?.toString() || (reconcileItem.itemId as any)?.toString()
      : reconcileItem.itemId?.toString()

    const reconcileVariantId = reconcileItem.variantId?.toString() || null

    const poItem = po.items.find(
      (item: any) => {
        const poItemId = item.itemId?.toString()
        const poVariantId = item.variantId?.toString() || null
        return poItemId === reconcileItemId && poVariantId === reconcileVariantId
      }
    )

    if (poItem) {
      poItem.receivedQuantity = reconcileItem.receivedQuantity || 0
      poItem.rejectedQuantity = reconcileItem.rejectedQuantity || 0
      // Always update note, even if empty
      poItem.note = reconcileItem.note || ''
    }
  })

  // Save overall reconcile note
  if (note !== undefined) {
    po.reconcileNote = note
  }

  // Mark items as modified to ensure Mongoose saves nested changes
  po.markModified('items')

  const { totalAmount } = calculateTotals(po.items)
  po.totalAmount = totalAmount

  await po.save()

  // Log history
  await historyService.logChange({
    model: PurchaseOrder,
    docId: po._id,
    actor: userId,
    ip: null,
    before,
    after: po.toObject(),
    action: 'reconcile',
    customChanges: { note: note || 'Updated reconciliation data' }
  })

  // Update debt status in case totalAmount changed due to reconciliation
  await transactionService.updateDebtStatus(poId, 'PurchaseOrder')

  // Populate before returning
  await populatePurchaseOrder(po)

  return po as any
}

/**
 * Cancel purchase order
 */
export const cancelPurchaseOrder = async (
  poId: string,
  userId: string,
  reason: string
): Promise<Models.PurchaseOrder> => {
  const po = await PurchaseOrder.findById(poId)
  if (!po) throw new Error('Purchase Order not found')

  // Validate current status - can only cancel draft or ordered
  if (!['draft', 'ordered'].includes(po.status)) {
    throw new Error(`Cannot cancel. Current status is '${po.status}'`)
  }

  const before = po.toObject()
  // Update status
  po.status = 'cancelled'
  await po.save()

  // Log history
  await historyService.logChange({
    model: PurchaseOrder,
    docId: po._id,
    actor: userId,
    ip: null,
    before,
    after: po.toObject(),
    action: 'cancel',
    customChanges: { note: reason || 'Order cancelled' }
  })

  await populatePurchaseOrder(po)

  return po as any
}

// ============================================
// COMPLETE ORDER (ATOMIC TRANSACTION)
// ============================================

/**
 * Complete purchase order - Execute atomic transaction
 * This function handles:
 * 1. Update PurchaseOrder status to 'completed'
 * 2. Update Inventory (increment quantityOnHand)
 * 3. Create InventoryTransaction records
 * 4. Update Item lastImportPrice
 * 5. Sync Item stock
 * 6. Create PaymentTransaction for finance tracking
 */
export const completePurchaseOrder = async (
  poId: string,
  userId: string,
  completionNote?: string,
  payment?: {
    type: 'debt' | 'now' | 'partial',
    amount?: number,
    method?: string
  },
  forceComplete?: boolean
): Promise<Models.PurchaseOrder> => {
  let session: any = null
  let useTransaction = true

  try {
    session = await mongoose.startSession()
    session.startTransaction()
  } catch (error: any) {
    // MongoDB standalone doesn't support transactions
    console.warn('Transaction not supported, running without transaction:', error.message)
    useTransaction = false
    session = null
  }

  try {
    // 1. Fetch and validate purchase order
    const query = PurchaseOrder.findById(poId)
    const po = session ? await query.session(session) : await query
    if (!po) throw new Error('Purchase Order not found')

    // Validate current status
    if (!['receiving', 'pending'].includes(po.status))
      throw new Error(`Cannot complete order. Current status is '${po.status}', expected 'receiving' or 'pending'`)

    // Validate that reconciliation has been done
    const hasReconciliationData = po.items.some((item: any) => typeof item.receivedQuantity === 'number')
    if (!hasReconciliationData)
      throw new Error('Cannot complete order. Reconciliation data not found. Please submit reconciliation first.')

    // 2. Determine PurchaseOrder status (Pending or Completed)
    // We update this at the end but need to know now for logging?

    // 3. Process each item - Prepare bulk operations
    let totalPaymentAmount = 0
    const inventoryBulkOps: any[] = []
    const transactionDocs: any[] = []
    const itemBulkOps: any[] = []
    const inventoryUpdates: Map<string, any> = new Map()

    let hasUpdates = false

    // First pass: Prepare all operations
    for (const i of po.items) {
      const itemData = i as any
      const itemId = itemData.itemId
      const variantId = itemData.variantId
      const receivedQty = itemData.receivedQuantity || 0
      const processedQty = itemData.processedQuantity || 0
      const price = itemData.price || itemData.purchasePrice || 0
      const warehouseId = po.warehouseId

      // Calculate the NEW quantity to process (Delta)
      const deltaQty = receivedQty - processedQty

      // Skip items with no new received quantity
      if (deltaQty <= 0) continue

      hasUpdates = true

      if (!itemId || !warehouseId) {
        console.warn(`Skipping item: missing itemId or warehouseId`)
        continue
      }

      // 3.1. Prepare Inventory bulk operation
      const invKey = `${itemId}_${variantId || 'null'}_${warehouseId}`
      inventoryBulkOps.push({
        updateOne: {
          filter: {
            itemId: itemId,
            variantId: variantId || null,
            warehouseId: warehouseId
          },
          update: {
            $inc: { quantityOnHand: deltaQty },
            $setOnInsert: {
              sku: itemData.sku,
              quantityReserved: 0
            }
          },
          upsert: true
        }
      })

      // Store for transaction creation later
      inventoryUpdates.set(invKey, { itemData, deltaQty, itemId, variantId, warehouseId, price })

      // 3.2. Prepare Item price update (Update with latest price)
      const supplierId = po.supplierId
      if (price > 0 && supplierId) {
        if (variantId) {
          // 1. Update variant lastImportPrice
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId, 'variants._id': variantId },
              update: { $set: { 'variants.$.lastImportPrice': price } }
            }
          })

          // 2. Update variant supplierPrices - Attempt update existing entry
          itemBulkOps.push({
            updateOne: {
              filter: {
                _id: itemId,
                'variants._id': variantId,
                'variants.supplierPrices.supplierId': supplierId
              },
              update: {
                $set: {
                  'variants.$[v].supplierPrices.$[s].price': price,
                  'variants.$[v].supplierPrices.$[s].updatedAt': Date.now()
                }
              },
              arrayFilters: [
                { 'v._id': variantId },
                { 's.supplierId': supplierId }
              ]
            }
          })

          // 3. Update variant supplierPrices - Push if doesn't exist for this variant
          itemBulkOps.push({
            updateOne: {
              filter: {
                _id: itemId,
                'variants._id': variantId,
                'variants.supplierPrices.supplierId': { $ne: supplierId }
              },
              update: {
                $push: {
                  'variants.$.supplierPrices': {
                    supplierId,
                    price,
                    updatedAt: Date.now()
                  }
                }
              }
            }
          })
        } else {
          // Simple Item Updates
          // 1. Update root lastImportPrice
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId },
              update: { $set: { lastImportPrice: price } }
            }
          })

          // 2. Update supplierPrices - Attempt update existing
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId, 'supplierPrices.supplierId': supplierId },
              update: {
                $set: {
                  'supplierPrices.$.price': price,
                  'supplierPrices.$.updatedAt': Date.now()
                }
              }
            }
          })

          // 3. Update supplierPrices - Push if doesn't exist
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId, 'supplierPrices.supplierId': { $ne: supplierId } },
              update: {
                $push: {
                  supplierPrices: {
                    supplierId,
                    price,
                    updatedAt: Date.now()
                  }
                }
              }
            }
          })
        }
      }

      // 3.3. Prepare IMEI updates (Only if new IMEIs provided? Assuming imeiCodes are cumulative or specific?)
      // This part is tricky if imeiCodes are cumulative in the input.
      // Assuming for now imeiCodes in itemData are the NEW ones or ALL?
      // If we are doing partial, we might need a way to know which IMEIs are new.
      // For now, let's assuming imeiCodes are NOT handled incrementally nicely here without more logic.
      // Keeping existing logic but it might duplicate if array is total.
      // Ideally, specific IMEI input should be cleared after processing?
      // Or we check duplication.
      if (itemData.imeiCodes && itemData.imeiCodes.length > 0) {
        // Filter out IMEIs that might have been processed?
        // Without tracking specific processed IMEIs, this is hard.
        // Let's assume for now user inputs ONLY new IMEIs or we accept duplication risk/error in specific IMEI tool.
        // A safe bet is: if delta > 0, we might process IMEIs.
        const imeiObjects = itemData.imeiCodes.map((code: string) => ({
          code,
          status: 'available',
          importedAt: Date.now()
        }))

        // This pushes to Item.imeiItems.
        // We really should check for duplicates or clear the list in PO after processing.
        // Leaving as is for now, but noting risk.
        if (variantId) {
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId, 'variants._id': variantId },
              update: { $push: { 'variants.$.imeiItems': { $each: imeiObjects } } }
            }
          })
        } else {
          itemBulkOps.push({
            updateOne: {
              filter: { _id: itemId },
              update: { $push: { imeiItems: { $each: imeiObjects } } }
            }
          })
        }
      }

      // Calculate payment for the DELTA
      totalPaymentAmount += deltaQty * price

      // Update processedQuantity to match receivedQuantity
      itemData.processedQuantity = receivedQty
    }

    if (!hasUpdates) {
      // If no delta updates, maybe just updating status or notes?
      // Just proceed to status check.
    }

    // Execute bulk operations
    if (inventoryBulkOps.length > 0)
      await Inventory.bulkWrite(inventoryBulkOps, session ? { session } : undefined)

    if (itemBulkOps.length > 0)
      await Item.bulkWrite(itemBulkOps, session ? { session } : undefined)

    // Create inventory transactions (need to fetch updated inventory first)
    for (const [invKey, data] of inventoryUpdates) {
      const { itemData, deltaQty, itemId, variantId, warehouseId, price } = data

      // Fetch the updated inventory to get the new quantity
      const inventory = await Inventory.findOne({
        itemId: itemId,
        variantId: variantId || null,
        warehouseId: warehouseId
      })

      if (inventory) {
        const previousQty = (inventory.quantityOnHand || 0) - deltaQty
        const unitCost = price || 0
        transactionDocs.push({
          code: await generateCodeCounter('INV', 'inventory_transactions', 'YYMM', 4, session),
          inventoryId: inventory._id,
          itemId: itemId,
          variantId: variantId || null,
          warehouseId: warehouseId,
          type: 'import',
          quantityChange: deltaQty,
          previousQuantity: previousQty,
          newQuantity: inventory.quantityOnHand,
          unitCost,
          totalValue: deltaQty * unitCost,
          referenceId: po._id,
          referenceCode: po.code || `PO-${po._id.toString().slice(-8).toUpperCase()}`,
          referenceModel: 'PurchaseOrder',
          reason: completionNote || 'Goods receipt from purchase order (Partial/Full)',
          performerId: userId
        })
      }
    }

    // Bulk create transactions
    if (transactionDocs.length > 0)
      await InventoryTransaction.create(transactionDocs, session ? { session, ordered: true } : undefined)

    // 4. Create PaymentTransaction based on User Choice

    if (payment && payment.type !== 'debt') {
      const isFullPayment = payment.type === 'now'
      // prioritize provided amount, fallback to batch total if 'now'
      const payAmount = payment.amount !== undefined ? payment.amount : (isFullPayment ? totalPaymentAmount : 0)

      if (payAmount > 0) {
        const paymentCode = await generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4, session)
        await PaymentTransaction.create(
          [
            {
              code: paymentCode,
              amount: payAmount,
              type: 'out', // Money out
              category: 'purchase',
              source: 'admin',
              referenceId: po._id,
              referenceModel: 'PurchaseOrder',
              referenceCode: po.code || `PO-${po._id.toString().slice(-8).toUpperCase()}`,
              partnerId: po.supplierId ? new mongoose.Types.ObjectId(po.supplierId.toString()) : undefined,
              partnerType: 'Supplier',
              method: payment.method || 'cash',
              status: 'completed',
              note: `Payment for Purchase Order ${po.code || po._id} (Batch)`,
              createdBy: new mongoose.Types.ObjectId(userId)
            } as any
          ],
          session ? { session, ordered: true } : undefined
        )

        // Update initial status
        if (payAmount >= (po.totalAmount || 0)) {
          po.paymentStatus = 'paid'
        } else {
          po.paymentStatus = 'partial'
        }
        po.paidAmount = (po.paidAmount || 0) + payAmount
        po.paymentMethod = payment.method || 'cash'
        po.bankingDetails = (payment as any).bankingDetails
      }
    }

    const before = po.toObject()

    // 5. Update Status
    // Check if fully received
    const allReceived = po.items.every((item: any) => {
      const ordered = item.orderedQuantity || item.quantity || 0
      const received = item.receivedQuantity || 0
      return received >= ordered
    })

    const shouldComplete = allReceived || (forceComplete === true)
    const newStatus = shouldComplete ? 'completed' : 'pending'

    po.status = newStatus

    // 6. Save PO (Persistent processedQuantity and new Status)
    await po.save(session ? { session } : undefined)

    // Log history (within session if exists)
    await historyService.logChange({
      model: PurchaseOrder,
      docId: po._id,
      actor: userId,
      ip: null,
      before,
      after: po.toObject(),
      action: 'complete',
      session,
      customChanges: {
        note: completionNote || (allReceived ? 'Order completed successfully' : 'Order partially received'),
        status: newStatus,
        processedItemsCount: transactionDocs.length
      }
    })

    // NEW: Sync debt status explicitly if payment was made
    if (payment && payment.type !== 'debt') {
      await transactionService.updateDebtStatus(po._id.toString(), 'PurchaseOrder', session)
    }

    // 7. Commit transaction (if using transaction)
    if (session && useTransaction) await session.commitTransaction()

    // 8. Sync Total Stock for all processed items
    // syncTotalStock is now comprehensive, so one call per unique itemId is enough
    const uniqueItemIds = new Set(Array.from(inventoryUpdates.values()).map(d => d.itemId.toString()))
    for (const itemId of uniqueItemIds) {
      // Run sync outside of transaction to avoid lock/write conflicts if session was committed
      // or just call it without session if it was already committed.
      await syncTotalStock(itemId)
    }

    // 9. Trigger notifications
    await notificationService.sendToAdmins({
      title: allReceived ? 'Goods Received (Completed)' : 'Goods Received (Partial)',
      message: `PO ${po.code || po._id} updated. Stock has been incremented.`,
      type: 'purchase_order',
      actionUrl: `/inventory/purchase-orders/${po._id}`
    })

    await populatePurchaseOrder(po)

    return po as any
  } catch (error) {
    if (session && useTransaction) await session.abortTransaction()
    throw error
  } finally {
    if (session) session.endSession()
  }
}

/**
 * Update Purchase Order Payment Status
 * Recalculates based on valid transactions
 */
export const updatePurchaseOrderPaymentStatus = async (poId: string) => {
  const po = await PurchaseOrder.findById(poId)
  if (!po) return

  const transactions = await PaymentTransaction.find({
    referenceModel: 'PurchaseOrder',
    referenceId: poId,
    type: 'out' // Only count outgoing payments
  })

  const totalPaid = transactions.reduce((sum, t) => sum + (t.amount || 0), 0)
  const totalAmount = po.totalAmount || 0

  let status: 'unpaid' | 'paid' | 'partial' | 'refunded' = 'unpaid'
  if (totalPaid >= totalAmount && totalAmount > 0) {
    status = 'paid'
  } else if (totalPaid > 0) {
    status = 'partial'
  }

  if (po.paymentStatus !== status || po.paidAmount !== totalPaid) {
    po.paymentStatus = status
    po.paidAmount = totalPaid
    await po.save()
  }

  return { status, totalPaid, totalAmount }
}

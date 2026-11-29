import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { startReceiving, submitReconciliation, completePurchaseOrder, cancelPurchaseOrder, placeOrder } from '~~/server/services/purchaseOrder.service'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })
  if (!id) throw createError({ statusCode: 400, message: 'ID is required' })

  try {
    const { action, items, note, reason, payment, forceComplete } = body

    let result: any
    // 1. Status Transition Actions (services already handle history and population)
    if (action === 'place_order') {
      result = await placeOrder(id, user.userId)
    } else if (action === 'start_receive') {
      result = await startReceiving(id, user.userId)
    } else if (action === 'reconcile') {
      result = await submitReconciliation(id, items, user.userId, note)
    } else if (action === 'complete') {
      result = await completePurchaseOrder(id, user.userId, note, payment, forceComplete)
    } else if (action === 'cancel') {
      result = await cancelPurchaseOrder(id, user.userId, reason)
    }

    // If action was handled by service, return the result directly
    if (result) {
      return { data: result }
    }

    // 2. Standard Update (Draft mode only)
    const po = await PurchaseOrder.findById(id)
    if (!po) throw createError({ statusCode: 404, message: 'Order not found' })

    const before = po.toObject()
    if (po.status !== 'draft') {
      throw createError({ statusCode: 400, message: 'Cannot edit non-draft order' })
    }

    // Update allowed fields for draft
    if (body.supplierId) po.supplierId = body.supplierId
    if (body.warehouseId) po.warehouseId = body.warehouseId
    if (body.expectedDeliveryDate) po.expectedDeliveryDate = body.expectedDeliveryDate

    if (body.items) {
      // Re-map items
      po.items = body.items.map((item: any) => ({
        itemId: item.itemId,
        variantId: item.variantId || null,
        sku: item.sku,
        quantity: item.quantity,
        orderedQuantity: item.quantity,
        receivedQuantity: 0,
        rejectedQuantity: 0,
        price: item.price || item.purchasePrice || 0,
        purchasePrice: item.price || item.purchasePrice || 0
      }))

      // Recalculate total
      const total = po.items.reduce((acc: number, item: any) => acc + ((item.quantity || 0) * (item.price || 0)), 0)
      po.totalAmount = total
    }

    await po.save()

    // Log history
    await historyService.logChange({
      model: PurchaseOrder,
      docId: po._id,
      actor: user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: po.toObject(),
      action: 'update',
      customChanges: { note: 'Draft updated' }
    })

    const populated = await PurchaseOrder.findById(po._id)
      .populate([
        { path: 'supplierId' },
        { path: 'warehouseId' },
        { path: 'createdBy', select: 'username email' },
        { path: 'items.itemId', select: 'title sku thumbnail' }
      ])
      .lean()

    return { data: populated }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: error.message })
  }
})

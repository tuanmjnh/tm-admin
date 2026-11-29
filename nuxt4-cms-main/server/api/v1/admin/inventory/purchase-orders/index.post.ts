import { historyService } from '~~/server/services/history.service'
import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { calculateTotals } from '~~/server/services/purchaseOrder.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const user = event.context.user // auth middleware assumed

    if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

    // Validation
    if (!body.supplierId) throw createError({ statusCode: 400, message: 'Supplier is required' })
    if (!body.warehouseId) throw createError({ statusCode: 400, message: 'Warehouse is required' })
    if (!body.items || body.items.length === 0) throw createError({ statusCode: 400, message: 'Items are required' })

    // Prepare items
    // Ensure we map to the schema correctly
    const items = body.items.map((item: any) => ({
      itemId: item.itemId,
      variantId: item.variantId || null,
      sku: item.sku,
      title: item.title,
      quantity: item.quantity,
      orderedQuantity: item.quantity, // Initialize ordered same as quantity
      receivedQuantity: 0,
      rejectedQuantity: 0,
      price: item.price || item.purchasePrice || 0,
      purchasePrice: item.price || item.purchasePrice || 0,
      note: ''
    }))

    const code = await generateCodeCounter('PO', 'purchase_orders', 'YYMM')

    const newOrder = await PurchaseOrder.create({
      code,
      supplierId: body.supplierId,
      warehouseId: body.warehouseId,
      items,
      totalAmount: calculateTotals(items).totalAmount,
      orderedTotalAmount: calculateTotals(items).orderedTotalAmount,
      status: 'draft',
      expectedDeliveryDate: body.expectedDeliveryDate,
      createdBy: user.userId
    })

    // Log history
    await historyService.logChange({
      model: PurchaseOrder,
      docId: newOrder._id,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before: null,
      after: newOrder.toObject(),
      action: 'create'
    })

    return { data: newOrder, success: true }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

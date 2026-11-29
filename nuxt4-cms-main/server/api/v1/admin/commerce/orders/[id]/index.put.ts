import { commerceService } from '~~/server/services/commerce.service'
import { Order } from '~~/server/models/Order'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const body = await readBody(event)
  const user = event.context.user

  const ip = getRequestIP(event, { xForwardedFor: true }) || null

  if (!user) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Unauthorized' })
  if (!id) throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'ID is required' })

  try {
    const { action } = body

    if (action === 'confirm') {
      const result = await commerceService.confirmOrder(id, user.userId, ip)
      return { success: true, data: result }
    }

    if (action === 'ship') {
      const result = await commerceService.shipOrder(id, user.userId, body.warehouseId, ip)
      return { success: true, data: result }
    }

    if (action === 'cancel') {
      const result = await commerceService.cancelOrder(id, user.userId, body.warehouseId, ip)
      return { success: true, data: result }
    }

    if (action === 'complete') {
      const result = await commerceService.completeOrder(id, user.userId, body.payment, ip)
      return { success: true, data: result }
    }

    // Generic Update (Status, isDeleted, etc.)
    const updateData: any = { ...body }
    delete updateData.action // Prevent recursion if action is passed but not caught above

    // If items are provided, handle as diff update
    if (body.items) {
      const result = await commerceService.updateOrderDiff(id, body.items, user.userId, body.warehouseId, ip)
      return { success: true, data: result }
    }

    // Otherwise, perform direct update for other fields
    const before = await Order.findById(id)
    if (!before) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Order not found' })

    const updatedOrder = await Order.findByIdAndUpdate(
      id,
      { $set: updateData },
      { returnDocument: 'after' }
    ).populate('customerId userId')
    if (!updatedOrder) throw new Error('Order not found')

    // Log history
    await historyService.logChange({
      model: Order,
      docId: id as string,
      actor: user,
      ip,
      before,
      after: updatedOrder.toObject(),
      action: 'update'
    })

    return { success: true, data: updatedOrder }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: error.message })
  }
})

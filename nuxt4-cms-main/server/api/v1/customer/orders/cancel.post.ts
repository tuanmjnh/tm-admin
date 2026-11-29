import { commerceService } from '~~/server/services/commerce.service'
import { Order } from '~~/server/models/Order'

/**
 * Client API: Cancel Order
 * Allows customers to cancel their own pending orders
 */
export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) { // Changed from user.customerId to user.userId for consistency as the operator
      throw createError({ statusCode: 401, message: 'Unauthorized' })
    }

    const body = await readBody(event)
    const { orderId, reason = '' } = body

    if (!orderId) {
      throw createError({ statusCode: 400, message: 'Order ID is required' })
    }

    // Find order
    const order = await Order.findById(orderId)
    if (!order) {
      throw createError({ statusCode: 404, message: 'Order not found' })
    }

    // Verify ownership
    if (order.customerId.toString() !== user.customerId) {
      throw createError({ statusCode: 403, message: 'You are not authorized to cancel this order' })
    }

    // Only allow cancellation of pending orders
    if (order.orderStatus !== 'pending') {
      throw createError({
        statusCode: 400,
        message: `Cannot cancel order with status: ${order.orderStatus}`
      })
    }

    // Cancel order
    const cancelledOrder = await commerceService.cancelOrder(orderId, user.userId)

    // Add reason
    if (reason) {
      cancelledOrder.note = `${cancelledOrder.note || ''}\nCancellation reason: ${reason}`
      await cancelledOrder.save()
    }

    return {
      success: true,
      data: cancelledOrder,
      message: 'Order cancelled successfully'
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({
      statusCode: 500,
      message: error.message || 'Failed to cancel order'
    })
  }
})

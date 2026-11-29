import { Order } from '~~/server/models/Order'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || (!user.customerId && !user.isRoot)) {
      throw createError({ statusCode: 401, message: 'Unauthorized' })
    }

    const { id } = event.context.params as { id: string }
    if (!id) {
      throw createError({ statusCode: 400, message: 'ID is required' })
    }

    const order = await Order.findById(id)
      .populate('userId', 'profile email')
      .populate('items.itemId')
      .lean()

    if (!order) {
      throw createError({ statusCode: 404, message: 'Order not found' })
    }

    // Security check: Only owner or admin can see
    if (order.customerId.toString() !== user.customerId?.toString() && !user.isRoot) {
      throw createError({ statusCode: 403, message: 'Forbidden' })
    }

    const transactions = await PaymentTransaction.find({
      referenceId: order._id,
      referenceModel: 'Order'
    }).sort({ createdAt: 1 }).lean()

    return {
      success: true,
      data: { ...order, transactions }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({
      statusCode: 500,
      message: error.message || 'Failed to fetch order details'
    })
  }
})

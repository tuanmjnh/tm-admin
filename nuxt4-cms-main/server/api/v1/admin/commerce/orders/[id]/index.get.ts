import { Order } from '~~/server/models/Order'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const order = await Order.findById(id)
      .populate({
        path: 'customerId',
        select: 'code userId',
        populate: {
          path: 'userId',
          select: 'username profile.fullName profile.phone profile.avatar'
        }
      })
      .populate('userId', 'username profile.fullName profile.phone profile.avatar')
      .populate('items.supplierId', 'title')

    if (!order) throw createError({ statusCode: 404, statusMessage: 'error.no_exist', message: 'Order not found' })

    const transactions = await PaymentTransaction.find({
      referenceId: order._id,
      referenceModel: 'Order'
    }).sort({ createdAt: 1 })

    return { success: true, data: { ...order.toJSON(), transactions } }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server', message: error.message || 'Server Error' })
  }
})

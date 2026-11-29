import { Payment } from '~~/server/models/Payment'

export default defineEventHandler(async (event) => {
  const orderId = event.context.params?.id
  if (!orderId) throw createError({ statusCode: 400, message: 'Missing Order ID' })

  // Check auth
  const currentUser = event.context.user
  if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

  try {
    const payments = await Payment.find({ orderId }).sort({ createdAt: -1 })
    return { success: true, data: payments }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})

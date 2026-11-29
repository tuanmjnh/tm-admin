import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  try {
    const order = await commerceService.createOrder({
      customerId: body.customerId,
      userId: user.userId,
      items: body.items,
      shippingAddress: body.shippingAddress,
      shippingFee: body.shippingFee,
      discountAmount: body.discountAmount,
      currency: body.currency,
      note: body.note,
      payment: body.payment,
      channel: body.channel,
      ip: getRequestIP(event, { xForwardedFor: true }) || null
    }, body.warehouseId)

    return { success: true, data: order }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: error.message })
  }
})

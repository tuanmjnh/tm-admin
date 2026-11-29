import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Unauthorized' })

  try {
    const result = await commerceService.checkoutPos({
      items: body.items,
      customerId: body.customerId,
      userId: user.userId,
      paymentMethod: body.paymentMethod || 'cash',
      warehouseId: body.warehouseId,
      amountGiven: body.amountGiven,
      discountAmount: body.discountAmount,
      note: body.note,
      ip: getRequestIP(event, { xForwardedFor: true })
    })

    return { success: true, data: result }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: error.message })
  }
})

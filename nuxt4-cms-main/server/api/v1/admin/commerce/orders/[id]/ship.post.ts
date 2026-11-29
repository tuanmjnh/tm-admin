import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, message: 'Missing Order ID' })

  const currentUser = event.context.user
  if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const body = await readBody(event)
  if (!body.warehouseId) throw createError({ statusCode: 400, message: 'Warehouse ID is required to ship' })

  try {
    const ip = getRequestIP(event, { xForwardedFor: true }) || null
    const order = await commerceService.shipOrder(id, currentUser.userId, {
      warehouseId: body.warehouseId,
      carrierCode: body.carrierCode || 'manual',
      carrierName: body.carrierName,
      serviceCode: body.serviceCode,
      serviceName: body.serviceName,
      trackingNumber: body.trackingNumber,
      codAmount: body.codAmount,
      shippingFeePaidToCarrier: body.shippingFeePaidToCarrier,
      weight: body.weight,
      dimensions: body.dimensions,
      note: body.note
    }, ip)
    return { success: true, data: order }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

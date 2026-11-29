import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)

  try {
    const quotes = await shippingService.getRatesForOrder({
      orderId: body.orderId,
      warehouseId: body.warehouseId,
      shippingAddress: body.shippingAddress,
      weight: body.weight,
      dimensions: body.dimensions,
      codAmount: body.codAmount
    })

    return { success: true, data: quotes }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to calculate shipping rates'
    })
  }
})

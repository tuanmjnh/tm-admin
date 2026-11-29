import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  try {
    const result = await shippingService.listShipments({
      q: query.q as string,
      carrierCode: query.carrierCode as string,
      status: query.status as string,
      warehouseId: query.warehouseId as string,
      orderId: query.orderId as string,
      cursor: query.cursor as string,
      limit: query.limit ? Number(query.limit) : 20
    })

    return { success: true, data: result }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to list shipments'
    })
  }
})

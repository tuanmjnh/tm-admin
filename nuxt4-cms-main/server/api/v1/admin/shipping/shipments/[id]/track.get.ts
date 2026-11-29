import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missing_shipment_id',
      message: 'Missing shipment ID'
    })
  }

  const query = getQuery(event)
  const force = query.refresh === 'true' || query.force === 'true'

  try {
    const shipment = await shippingService.syncShipmentTracking(id, force)
    return { success: true, data: shipment }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to sync tracking'
    })
  }
})

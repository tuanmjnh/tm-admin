import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user
  if (!body?.code) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missing_carrier_code',
      message: 'Missing carrier code'
    })
  }

  try {
    const ip = getRequestIP(event, { xForwardedFor: true }) || null
    const carrier = await shippingService.connectCarrier(body.code, {
      environment: body.environment,
      credentials: body.credentials,
      warehouseMappings: body.warehouseMappings,
      settings: body.settings
    }, user?.userId, ip)

    return { success: true, data: carrier }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to connect carrier'
    })
  }
})

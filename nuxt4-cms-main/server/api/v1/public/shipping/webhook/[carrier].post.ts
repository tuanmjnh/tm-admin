import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const carrier = event.context.params?.carrier
  if (!carrier) throw createError({ statusCode: 400, message: 'Missing carrier param' })

  const body = await readBody(event).catch(() => ({}))
  const headers = getHeaders(event)

  try {
    const result = await shippingService.handleCarrierWebhook(carrier, headers, body)
    return { success: true, data: result }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
})

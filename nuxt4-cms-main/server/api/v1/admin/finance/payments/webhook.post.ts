import { paymentService } from '~~/server/services/payment.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // In real scenario, verify signature from headers
  const signature = getHeader(event, 'x-signature') || ''

  try {
    const result = await paymentService.processWebhook(body, signature)
    return { success: true, data: result }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.server_error', message: error.message })
  }
})

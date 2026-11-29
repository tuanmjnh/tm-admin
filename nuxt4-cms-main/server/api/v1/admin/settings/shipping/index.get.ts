import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async () => {
  try {
    const carriers = await shippingService.listCarriers()
    return { success: true, data: carriers }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to list carriers'
    })
  }
})

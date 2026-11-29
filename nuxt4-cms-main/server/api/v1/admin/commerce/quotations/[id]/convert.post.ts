import { quotationService } from '~~/server/services/quotation.service'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.unauthorized',
      message: 'Unauthorized'
    })
  }

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missing_quotation_id',
      message: 'Missing quotation ID'
    })
  }

  try {
    const ip = getRequestIP(event, { xForwardedFor: true }) || null
    const result = await quotationService.convertToOrder(id, user, ip)

    return {
      success: true,
      data: result
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 400,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to convert quotation to order'
    })
  }
})

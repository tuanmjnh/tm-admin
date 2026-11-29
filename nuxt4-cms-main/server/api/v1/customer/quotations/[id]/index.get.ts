import { quotationService } from '~~/server/services/quotation.service'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user || (!user.customerId && !user.isRoot)) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.customer_account_required',
      message: 'Customer authentication required'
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
    const quotation = await quotationService.getQuotationById(id, user, true)
    return {
      success: true,
      data: quotation
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to get quotation'
    })
  }
})

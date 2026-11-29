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

  try {
    const query = getQuery(event)
    const result = await quotationService.listQuotations({
      ...query,
      customerId: user.customerId
    }, true)

    return {
      success: true,
      data: result.items,
      nextCursor: result.nextCursor,
      total: result.total
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to list customer quotations'
    })
  }
})

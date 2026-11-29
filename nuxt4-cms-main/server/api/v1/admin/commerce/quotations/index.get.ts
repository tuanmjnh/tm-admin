import { quotationService } from '~~/server/services/quotation.service'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const result = await quotationService.listQuotations(query, false)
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
      message: error?.message || 'Failed to list quotations'
    })
  }
})

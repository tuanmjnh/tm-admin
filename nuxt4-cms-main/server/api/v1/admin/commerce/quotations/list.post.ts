import { quotationService } from '~~/server/services/quotation.service'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event) || {}
    const result = await quotationService.listQuotations(body, false)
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

import { transactionService } from '~~/server/services/transaction.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  try {
    const result = await transactionService.getList({
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 20,
      cursor: query.cursor as string,
      type: query.type as string,
      source: query.source as string,
      startDate: query.startDate ? parseInt(query.startDate as string) : undefined,
      endDate: query.endDate ? parseInt(query.endDate as string) : undefined,
      keyword: query.keyword as string
    })

    return { ...result }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  try {
    const result = await reportService.getTopProducts({
      startDate: query.startDate ? parseInt(query.startDate as string) : undefined,
      endDate: query.endDate ? parseInt(query.endDate as string) : undefined,
      limit: query.limit ? parseInt(query.limit as string) : undefined,
      cursor: query.cursor ? Number(query.cursor) : undefined
    })
    return { success: true, ...result }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

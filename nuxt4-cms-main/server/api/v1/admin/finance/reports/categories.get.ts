import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  try {
    const data = await reportService.getCategoryPerformance({
      startDate: query.startDate ? parseInt(query.startDate as string) : undefined,
      endDate: query.endDate ? parseInt(query.endDate as string) : undefined
    })
    return { success: true, data }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

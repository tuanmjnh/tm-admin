import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  try {
    const stats = await reportService.getDashboardStats({
      startDate: query.startDate ? Number(query.startDate) : undefined,
      endDate: query.endDate ? Number(query.endDate) : undefined
    })
    return { success: true, data: stats }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

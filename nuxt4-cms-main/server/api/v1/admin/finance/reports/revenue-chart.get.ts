import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  try {
    const data = await reportService.getRevenueChart({
      startDate: query.startDate ? Number(query.startDate) : undefined,
      endDate: query.endDate ? Number(query.endDate) : undefined
    })
    return { success: true, data }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

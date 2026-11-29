import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  try {
    const stats = await reportService.getDashboardStats()
    // Determine date range for chart (e.g., last 30 days)
    const endDate = Date.now()
    const startDate = endDate - 30 * 24 * 60 * 60 * 1000
    const chart = await reportService.getRevenueChart({ startDate, endDate })

    return {
      success: true,
      data: {
        stats,
        chart
      }
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

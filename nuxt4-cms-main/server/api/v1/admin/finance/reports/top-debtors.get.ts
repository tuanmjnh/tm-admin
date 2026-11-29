import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const limit = parseInt(query.limit as string) || 10
    const cursor = query.cursor ? Number(query.cursor) : undefined
    const startDate = query.startDate ? Number(query.startDate) : undefined
    const endDate = query.endDate ? Number(query.endDate) : undefined

    const result = await reportService.getTopDebtors({ limit, cursor, startDate, endDate })
    return { success: true, ...result }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

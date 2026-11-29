import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const startDate = query.startDate ? parseInt(query.startDate as string) : undefined
  const endDate = query.endDate ? parseInt(query.endDate as string) : undefined

  try {
    const data = await reportService.getPnLStatement(startDate, endDate)
    return { success: true, data }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

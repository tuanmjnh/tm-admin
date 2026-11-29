import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const params = {
    partnerType: (query.partnerType as 'Customer' | 'Supplier') || 'Customer',
    cursor: query.cursor ? (isNaN(Number(query.cursor)) ? query.cursor as string : Number(query.cursor)) : undefined,
    limit: query.limit ? parseInt(query.limit as string) : 20,
    keyword: query.keyword as string,
    startDate: query.startDate ? Number(query.startDate) : undefined,
    endDate: query.endDate ? Number(query.endDate) : undefined
  }

  try {
    const result = await reportService.getDebtDetails(params)
    return { success: true, ...result }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

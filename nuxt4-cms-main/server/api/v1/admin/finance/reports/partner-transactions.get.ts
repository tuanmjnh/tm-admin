import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const params = {
    partnerId: query.partnerId as string,
    partnerType: (query.partnerType as 'Customer' | 'Supplier') || 'Customer',
    cursor: query.cursor ? Number(query.cursor) : undefined,
    limit: query.limit ? parseInt(query.limit as string) : 20
  }

  if (!params.partnerId) {
    throw createError({ statusCode: 400, message: 'Partner ID is required' })
  }

  try {
    const result = await reportService.getPartnerTransactions(params)
    return { success: true, ...result }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

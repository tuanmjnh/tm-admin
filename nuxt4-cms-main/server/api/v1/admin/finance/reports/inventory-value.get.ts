import { reportService } from '~~/server/services/financeReport.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  try {
    const data = await reportService.getInventoryValue(query.warehouseId as string)
    return { success: true, data }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

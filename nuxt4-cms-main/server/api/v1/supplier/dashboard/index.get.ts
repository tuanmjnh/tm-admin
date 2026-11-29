import { DashboardService } from '~~/server/services/dashboard.service'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Unauthorized' })

  // Ensure user is authorized as a supplier
  if (!user.supplierId) {
    throw createError({ statusCode: 400, message: 'User is not linked to a supplier profile' })
  }

  const { period, startDate, endDate } = getQuery(event) as any
  try {
    const result = await DashboardService.getSupplierData(user.supplierId.toString(), {
      period,
      startDate: startDate ? Number(startDate) : undefined,
      endDate: endDate ? Number(endDate) : undefined
    })
    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

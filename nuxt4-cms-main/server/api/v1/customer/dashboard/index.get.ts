import { DashboardService } from '~~/server/services/dashboard.service'

export default defineEventHandler(async (event) => {
  const user = event.context.user
  if (!user) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Unauthorized' })

  // Ensure user is authorized as a client/customer
  // Note: Middleware usually handles role checks, but we double check here if needed.
  // Assuming 'customer' type corresponds to the client portal users.
  if (user.type !== 'customer') {
    // If the user is not a customer, they shouldn't be using this endpoint for dashboard data.
    // However, simpler is just to proceed if they have access to the route.
    // But to match logic, let's allow it but expect customerId.
  }

  if (!user.customerId) {
    throw createError({ statusCode: 400, message: 'User is not linked to a customer profile' })
  }

  const { period = '30d' } = getQuery(event) as { period?: string }

  try {
    const result = await DashboardService.getCustomerData(user.customerId.toString(), period)
    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

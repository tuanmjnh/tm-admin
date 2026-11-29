import { paymentService } from '~~/server/services/payment.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)

  try {
    const result = await paymentService.getList({
      q: query.q as string,
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 20,
      method: query.method as string,
      status: query.status as string,
      startDate: query.startDate ? parseInt(query.startDate as string) : undefined,
      endDate: query.endDate ? parseInt(query.endDate as string) : undefined
    })

    return { success: true, ...result }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

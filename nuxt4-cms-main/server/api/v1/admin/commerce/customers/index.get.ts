import { customerService } from '~~/server/services/customer.service'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const limit = Number(query.limit) || 20
  const cursor = query.cursor as string
  const keyword = (query.keyword || query.search || query.q) as string
  const projection = query.fields as string

  try {
    const { customers, nextCursor } = await customerService.getCustomers({
      limit,
      cursor,
      keyword,
      projection
    })

    return { success: true, data: customers, nextCursor }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

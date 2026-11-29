import { Connect } from '~~/server/models/Connect'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = { isDeleted: query.isDeleted === 'true' }
    if (query.q) {
      filter.$or = [
        { title: { $regex: query.q, $options: 'i' } },
        { key: { $regex: query.q, $options: 'i' } },
        { code: { $regex: query.q, $options: 'i' } }
      ]
    }
    return await mongoService.getPaginationList({
      model: Connect,
      query: filter,
      sort: query.sort?.toString(),
      limit: query.limit as string,
      cursor: query.cursor as string,
      fields: query.fields as string
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

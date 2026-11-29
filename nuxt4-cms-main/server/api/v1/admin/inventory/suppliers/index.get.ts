import { Supplier } from '~~/server/models/Supplier'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const limit = Number(query.limit) || 10
  const cursor = query.cursor as string
  const keyword = (query.keyword || query.search || query.q) as string
  const defaultFields = 'title code phone email address thumbnail.url'
  const projection = normalizeProjection(query.fields as string) || defaultFields

  const filter: any = {}
  if (keyword) {
    filter.$or = [
      { title: { $regex: keyword, $options: 'i' } },
      { code: { $regex: keyword, $options: 'i' } },
      { phone: { $regex: keyword, $options: 'i' } },
      { email: { $regex: keyword, $options: 'i' } },
      { address: { $regex: keyword, $options: 'i' } }
    ]
  }

  if (cursor) filter.createdAt = { $lt: Number(cursor) }

  try {
    const data = await Supplier.find(filter)
      .select(projection)
      .limit(limit)
      .sort({ createdAt: -1 })
      .lean()

    const nextCursor = data.length === limit ? (data[data.length - 1] as any).createdAt : null

    return { success: true, data, nextCursor }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

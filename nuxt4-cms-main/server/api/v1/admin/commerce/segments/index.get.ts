import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const projection = normalizeProjection(query.fields as string) || '-history'

    const list = await CustomerSegment.find({})
      .select(projection)
      .sort({ createdAt: -1 })
      .lean()
    return { success: true, data: list }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

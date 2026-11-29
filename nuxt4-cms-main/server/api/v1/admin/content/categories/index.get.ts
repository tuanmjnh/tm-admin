import { ContentCategory } from '~~/server/models/ContentCategory'
import { normalizeProjection, mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const type = query.type as string
  const projection = normalizeProjection(query.fields as string) || '-history'

  const filter: any = {}
  if (type) filter.type = type

  try {
    return await mongoService.getList({
      model: ContentCategory,
      query: filter,
      fields: projection,
      limit: query.limit as string || 100,
      page: query.page as string,
      sort: '-createdAt'
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

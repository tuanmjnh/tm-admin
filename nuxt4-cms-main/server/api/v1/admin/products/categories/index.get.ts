import { normalizeProjection, mongoService } from '~~/server/utils/mongo.helper'
import { ItemCategory } from '~~/server/models/ItemCategory'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const page = Number(query.page) || 1
  const limit = Number(query.limit) || 100 // Categories usually loaded all or mostly all
  const search = query.search as string
  const projection = normalizeProjection(query.fields as string) || '-history'

  const filter: any = {}
  if (search) {
    filter.$or = [
      { 'title.en': { $regex: search, $options: 'i' } },
      { 'title.vi': { $regex: search, $options: 'i' } }
    ]
  }

  try {
    // Use standard list with pagination if requested
    // Default limit should be high if not specified to support legacy 'load all' behavior if needed
    // But mongoService.getList defaults to 20 if limit not passed.
    // The original code had default limit 100.

    return await mongoService.getList({
      model: ItemCategory,
      query: filter,
      fields: projection,
      sort: 'displayOrder title.en', // Updated to displayOrder (camelCase)
      limit: query.limit as string || 100,
      page: query.page as string
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

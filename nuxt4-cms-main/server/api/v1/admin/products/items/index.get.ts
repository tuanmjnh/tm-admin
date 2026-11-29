import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const limit = parseInt(query.limit as string) || 20
  const page = parseInt(query.page as string) || 1
  const search = query.search as string
  const status = query.status as string
  const category = query.category as string
  const projection = query.fields as string

  const filter: any = { isDeleted: false }

  if (status) {
    filter.status = status
  }

  if (category) {
    // Check if category is an array (multiple selection) or single string
    // This depends on how the frontend sends it. Usually standard query parser handles duplicates as array.
    // Ensure we handle it correctly for Mongo $in
    if (Array.isArray(category)) {
      filter.categories = { $in: category }
    } else {
      filter.categories = category
    }
  }

  if (search) {
    filter.$text = { $search: search }
  }

  try {
    return await mongoService.getList({
      model: Item,
      query: filter,
      fields: projection,
      limit,
      page,
      populate: [
        { path: 'categories', select: 'title slug' } // ref model use title now
      ]
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

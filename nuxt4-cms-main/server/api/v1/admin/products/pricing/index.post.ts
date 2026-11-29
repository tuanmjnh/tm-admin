import { Item } from '~~/server/models/Item'
import { mongoService } from '~~/server/utils/mongo.helper'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // Standardize Sort
    let sort = body.sort || '-createdAt'
    if (typeof sort === 'object') {
      const key = Object.keys(sort)[0]
      if (key) sort = (sort[key] === -1 ? '-' : '') + key
    }

    const filter: any = { isDeleted: body.isDeleted }
    // 2. Text Search (Shadow Field)
    if (body.q) {
      filter.searchString = { $regex: new RegExp(toNormalize(body.q), 'i') }
    }
    if (body.category?.length) filter.categories = { $in: body.category }
    if (body.status?.length) filter.status = { $in: body.status }
    if (body.type?.length) filter.type = { $in: body.type }

    // Removed Total calculation as requested
    const limit = parseInt(body.limit) || 20
    const cursor = body.cursor || undefined

    return await mongoService.getPaginationList({
      model: Item,
      query: filter,
      fields: body.fields || '',
      sort,
      limit,
      cursor
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

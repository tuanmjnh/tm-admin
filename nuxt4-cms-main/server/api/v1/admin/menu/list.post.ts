import { Menu } from '~~/server/models/Menu'
import { mongoService } from '~~/server/utils/mongo.helper'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) filter.searchString = { $regex: new RegExp(toNormalize(body.q), 'i') }
    if (body.position) filter.position = body.position

    return await mongoService.getPaginationList({
      model: Menu,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || '-createdAt',
      limit: body.limit,
      cursor: body.cursor,
      populate: { path: 'itemsCount' }
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

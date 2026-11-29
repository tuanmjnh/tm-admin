import { Media } from '~~/server/models/Media'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.folder) filter.folder = body.folder
    if (body.type) filter.type = body.type
    if (body.search) filter.$text = { $search: body.search }

    return await mongoService.getPaginationList({
      model: Media,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || '-createdAt',
      limit: body.limit,
      cursor: body.cursor
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { Warehouse } from '~~/server/models/Warehouse'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) filter.$text = { $search: body.q }

    return await mongoService.getPaginationList({
      model: Warehouse,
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

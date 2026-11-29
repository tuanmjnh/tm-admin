import { Option } from '~~/server/models/Option'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)

    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) {
      const regex = new RegExp(String(body.q), 'i')
      filter.$or = [
        { title: { $regex: regex } },
        { code: { $regex: regex } }
      ]
    }

    return await mongoService.getPaginationList({
      model: Option,
      query: filter,
      fields: body.fields || body.projection || '-history',
      sort: body.sort || '-createdAt',
      limit: body.limit,
      cursor: body.cursor
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { Supplier } from '~~/server/models/Supplier'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    if (body.q) {
      const searchRegex = { $regex: body.q, $options: 'i' }
      filter.$or = [
        { title: searchRegex },
        { code: searchRegex },
        { phone: searchRegex },
        { email: searchRegex },
        { address: searchRegex }
      ]
    }

    return await mongoService.getPaginationList({
      model: Supplier,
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

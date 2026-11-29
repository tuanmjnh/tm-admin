import { CustomerSegment } from '~~/server/models/CustomerSegment'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted || false }

    if (body.q) {
      const searchRegex = { $regex: body.q, $options: 'i' }
      filter.$or = [
        { title: searchRegex },
        { code: searchRegex }
      ]
    }

    if (body.freeShipping === 'yes') {
      filter.freeShipping = true
    } else if (body.freeShipping === 'no') {
      filter.freeShipping = false
    }

    return await mongoService.getPaginationList({
      model: CustomerSegment,
      query: filter,
      fields: body.fields || body.projection || '-history',
      sort: body.sort || '-createdAt',
      limit: body.limit || 10,
      cursor: body.cursor
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

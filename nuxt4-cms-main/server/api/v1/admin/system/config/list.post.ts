import { mongoService } from '~~/server/utils/mongo.helper'
import { SystemConfig } from '~~/server/models/SystemConfig'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const limit = parseInt(body.limit as string) || 20
    const filter: any = {}

    // Add filtering logic
    if (body.q) {
      filter.$or = [
        { key: { $regex: body.q, $options: 'i' } },
        { group: { $regex: body.q, $options: 'i' } },
        { description: { $regex: body.q, $options: 'i' } }
      ]
    }

    if (body.group) {
      filter.group = body.group
    }

    return await mongoService.getList({
      model: SystemConfig,
      query: filter,
      fields: body.fields || body.projection || '-history',
      sort: body.sort || 'sort',
      limit: limit,
      skip: body.skip,
      page: body.page
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

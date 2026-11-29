import { Role } from '~~/server/models/Role'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: body.isDeleted ?? false }
    // Hide Root role if not root
    const user = event.context.user
    if (!user?.isRoot) filter.code = { $ne: 'ROOT' }
    if (body.q) {
      filter.$or = [
        { code: { $regex: body.q, $options: 'i' } },
        { title: { $regex: body.q, $options: 'i' } },
        { description: { $regex: body.q, $options: 'i' } }
      ]
    }
    if (body.types?.length) {
      filter.types = { $in: body.types }
    }

    return await mongoService.getPaginationList({
      model: Role,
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

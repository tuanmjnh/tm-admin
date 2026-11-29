import { Role } from '~~/server/models/Role'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = {}
    if (query.type) filter.type = query.type
    if (query.search) filter.$text = { $search: query.search }

    // Hide Root role if not root
    const user = event.context.user
    if (!user?.isRoot) filter.title = { $ne: 'Root' }

    return await mongoService.getList({
      model: Role,
      query: filter,
      fields: (query.fields as string) || '-history',
      limit: query.limit as string,
      page: query.page as string,
      sort: '-createdAt'
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

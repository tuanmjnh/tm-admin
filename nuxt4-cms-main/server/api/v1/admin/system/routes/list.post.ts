import { mongoService } from '~~/server/utils/mongo.helper'
import { SystemRoute } from '~~/server/models/SystemRoute'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const limit = parseInt(body.limit as string) || 1000 // Default to 0 (all) or 1000?
    const filter: any = {}

    if (currentUser?.isRoot) {
      filter.isDeleted = body.isDeleted ?? false
    } else {
      filter.isDeleted = false
      filter.path = {
        $not: new RegExp('(\\/delete$)|(\\/system\\/seed)|(\\/system\\/routes\\/(create|edit|trash|delete))')
      }
    }

    if (body.q) filter.$text = { $search: body.q }

    // Using getList for simple listing (no cursor logic in original)
    // Original used 'sort' default 'sort'.
    return await mongoService.getList({
      model: SystemRoute,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || 'sort',
      limit: limit, // High limit from original
      populate: [
        { path: 'parent', select: 'label' }
      ]
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

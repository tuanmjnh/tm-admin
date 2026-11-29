import { SystemRoute } from '~~/server/models/SystemRoute'
import { mongoService, normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const limit = parseInt(query.limit as string) || 1000 // Default to 0 (all) or 1000?
    // Admin routes are usually a tree, so we often want ALL.
    // If limit is 0, mongoService with my recent change doesn't explicitly support "0 = all" via "limit || 20".
    // "Number(0) || 20" -> 20.
    // If I want all, I should pass a high number or update mongoService.
    // For now, I'll pass a high number if no limit, or standard 20 if standard usage.
    // But tree view needs all.
    // However, the STORE uses `items.post` with `limit: 1000`.
    // So this GET endpoint is for general admin API usage.
    // I'll default to 1000 if no limit provided to behave like a tree-fetcher, or 20?
    // Standard is 20. If someone wants tree, they usually request high limit.

    // Let's stick to standard behavior.

    const filter: any = { isDeleted: false }
    if (query.search) filter.$text = { $search: query.search }

    // Hide Seed route if not root
    const user = event.context.user
    if (!user?.isRoot) {
      filter.path = { $not: new RegExp('^/system/seed') }
    }

    return await mongoService.getList({
      model: SystemRoute,
      query: filter,
      fields: (query.fields as string) || '',
      limit: limit, // Default high for routes as they are usually small count and tree-based
      page: query.page as string,
      sort: 'sort'
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { User } from '~~/server/models/User'
import { Role } from '~~/server/models/Role'
import { mongoService, normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    // Field selection logic from original
    const rawProjection = normalizeProjection(query.fields as string) || '-history'
    const safeProjection = rawProjection.includes('-password') ? rawProjection : `${rawProjection} -password`

    const filter: any = { isDeleted: false }

    // Hide Root users if not root
    const user = event.context.user
    if (!user?.isRoot) filter.isRoot = false

    // Role filtering logic (complex)
    if (query.roles) {
      const roles = Array.isArray(query.roles) ? query.roles : [query.roles]
      const roleIds: string[] = []
      const roleNames: string[] = []

      // ... same logic ...
      roles.forEach((r: any) => {
        if (typeof r === 'string') {
          if (r.match(/^[0-9a-fA-F]{24}$/)) roleIds.push(r)
          else roleNames.push(r)
        }
      })

      if (roleNames.length > 0) {
        const foundRoles = await Role.find({ code: { $in: roleNames.map(n => n.toUpperCase()) } }).select('_id')
        roleIds.push(...foundRoles.map(r => r._id.toString()))
      }

      if (roleIds.length > 0) {
        filter.roleId = { $in: roleIds }
      }
    }

    // mongoService handles cursor filtering internally if passed 'cursor',
    // BUT we need to pass it 'cursor' param.
    // However, mongoService adds `createdAt < cursor`.
    // Only difference: original handled `query.cursor` manually.

    return await mongoService.getPaginationList({
      model: User,
      query: filter,
      fields: safeProjection,
      limit: query.limit as string,
      cursor: query.cursor as string,
      sort: '-createdAt',
      populate: 'roleId'
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

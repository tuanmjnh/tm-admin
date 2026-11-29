import { User } from '~~/server/models/User'
import { Role } from '~~/server/models/Role'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = { isDeleted: false }

    // Filter by User Types
    if (body.types && Array.isArray(body.types) && body.types.length > 0) {
      filter.type = { $in: body.types }
    } else if (body.type) {
      filter.type = body.type
    }

    // Filter by Roles (Codes or IDs)
    if (body.roles && Array.isArray(body.roles) && body.roles.length > 0) {
      // Find Role IDs for these Codes
      const roleDocs = await Role.find({ code: { $in: body.roles } }).select('_id')
      const roleIds = roleDocs.map(r => r._id)

      // If we found roles, filter by them. If not, maybe they are already IDs?
      // To be safe, we can use an $or or just combine them if body.roles contains IDs too.
      filter.roleId = { $in: roleIds }
    }

    // Keyword search
    if (body.q) {
      filter.$or = [
        { username: { $regex: body.q, $options: 'i' } },
        { email: { $regex: body.q, $options: 'i' } },
        { 'profile.fullName': { $regex: body.q, $options: 'i' } }
      ]
    }

    // Security: Non-root cannot see root users
    const currentUser = event.context.user
    if (!currentUser?.isRoot) {
      filter.isRoot = { $ne: true }
    }

    const result = await mongoService.getPaginationList({
      model: User,
      query: filter,
      fields: 'username profile.fullName profile.avatar email',
      sort: body.sort || 'username',
      limit: body.limit || 20,
      cursor: body.cursor
    })

    return result
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

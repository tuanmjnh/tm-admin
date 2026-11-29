import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // Complex filter mapping
    const filter: any = { isDeleted: body.isDeleted ?? false }
    // Hide Root users if not root
    const user = event.context.user
    if (!user?.isRoot) filter.isRoot = false
    if (body.q) {
      // Find customers matching name/phone first
      const customerDocs = await Customer.find({
        $or: [
          { fullName: { $regex: body.q, $options: 'i' } },
          { phone: { $regex: body.q, $options: 'i' } }
        ]
      }).select('_id')
      const customerIds = customerDocs.map(c => c._id)

      filter.$or = [
        { username: { $regex: body.q, $options: 'i' } },
        { email: { $regex: body.q, $options: 'i' } },
        { 'profile.fullName': { $regex: body.q, $options: 'i' } },
        { customerId: { $in: customerIds } }
      ]
    }
    if (body.role) filter.roleId = body.role
    if (body.type) filter.type = body.type

    // Security check note from original: Non-root cannot see root users? (commented out in original)

    const result = await mongoService.getPaginationList({
      model: User,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || '-createdAt',
      limit: body.limit,
      cursor: body.cursor,
      populate: [
        { path: 'roleId', select: 'title' },
        { path: 'customerId', select: 'fullName avatar' } // Only select needed fields
      ]
    })

    if (result.data && Array.isArray(result.data)) {
      result.data = result.data.map((user: any) => {
        const u = user.toObject ? user.toObject() : user
        const c = u.customerId as any
        if (c && typeof c === 'object') {
          u.name = c.fullName
          u.avatar = c.avatar
        }
        return u
      })
    }

    return result
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

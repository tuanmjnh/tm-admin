import { User } from '~~/server/models/User'
import { Customer } from '~~/server/models/Customer'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const isDeleted = typeof body.isDeleted === 'boolean' ? body.isDeleted : false
    const filter: any = { isDeleted }

    // Advanced Search via User profile
    if (body.q) {
      const searchRegex = { $regex: body.q, $options: 'i' }
      const matchedUsers = await User.find({
        type: 'customer',
        $or: [
          { 'profile.fullName': searchRegex },
          { email: searchRegex },
          { username: searchRegex },
          { 'profile.phone': searchRegex }
        ]
      }).select('_id').lean()
      filter.userId = { $in: matchedUsers.map(u => u._id) }
    }

    // Segment filtering
    if (body.segment || body.customerSegment) {
      const segmentId = body.segment || body.customerSegment
      filter.customerSegment = Array.isArray(segmentId) ? { $in: segmentId } : segmentId
    }

    const result = await mongoService.getPaginationList({
      model: Customer,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || '-createdAt',
      limit: body.limit || 20,
      cursor: body.cursor,
      populate: [
        {
          path: 'userId',
          select: 'profile email username'
        },
        {
          path: 'customerSegment',
          select: 'title code'
        }
      ]
    })

    return result
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

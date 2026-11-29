import { StaffProfile } from '~~/server/models/StaffProfile'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = {
      isDeleted: query.isDeleted === 'true'
    }

    if (query.status) filter.workStatus = query.status
    if (query.position) filter.positionCode = query.position

    // Search by user info might need aggregation or manual user find first
    // For now simple filter

    return await mongoService.getPaginationList({
      model: StaffProfile,
      query: filter,
      sort: query.sort || '-createdAt',
      limit: Number(query.limit) || 20,
      cursor: query.cursor as string,
      populate: {
        path: 'userId',
        select: 'username profile.fullName profile.phone profile.avatar'
      }
    })
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})

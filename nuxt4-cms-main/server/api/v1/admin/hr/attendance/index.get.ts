import { Attendance } from '~~/server/models/Attendance'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = {}

    if (query.date) filter.date = query.date
    if (query.userId) filter.userId = query.userId
    if (query.warehouseId) filter.warehouseId = query.warehouseId

    return await mongoService.getPaginationList({
      model: Attendance,
      query: filter,
      sort: query.sort || '-date',
      limit: Number(query.limit) || 10,
      populate: [
        {
          path: 'userId',
          select: 'username profile.fullName profile.phone profile.avatar'
        },
        { path: 'warehouseId', select: 'title' }
      ]
    })
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})

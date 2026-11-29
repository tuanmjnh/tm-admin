import { Payroll } from '~~/server/models/Payroll'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const filter: any = {}

    if (query.month) filter.month = Number(query.month)
    if (query.year) filter.year = Number(query.year)
    if (query.status) filter.status = query.status

    return await mongoService.getPaginationList({
      model: Payroll,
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

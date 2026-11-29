import { SalaryConfig } from '~~/server/models/SalaryConfig'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const userId = query.userId as string

  if (!userId) throw createError({ statusCode: 400, message: 'User ID required' })

  try {
    const projection = normalizeProjection()
    const config = await SalaryConfig.findOne({ userId })
      .select(projection || '')
      .populate('userId', 'username profile.fullName')

    return { success: true, data: config }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})

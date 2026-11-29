import { Company } from '~~/server/models/Company'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const projection = normalizeProjection(query.fields as string) || '-history'

    const company = await Company.findOne().select(projection)
    return { success: true, data: company || {} }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

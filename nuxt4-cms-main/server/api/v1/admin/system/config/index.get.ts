import { configService } from '~~/server/services/config.service'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  // TODO: Add proper admin authorization check
  // const user = event.context.user
  // if (!user || user.role !== 'admin') {
  //   throw createError({ statusCode: 403, statusMessage: 'Forbidden' })
  // }

  try {
    const query = getQuery(event)
    const projection = normalizeProjection(query.fields as string) || '-history'

    const configs = await configService.list(projection)
    return { success: true, data: configs }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

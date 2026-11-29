import { Menu } from '~~/server/models/Menu'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const projection = normalizeProjection(query.fields as string)
    const filter: any = { isDeleted: query.isDeleted ?? false }

    const menus = await Menu.find(filter)
      .select(projection || '')
      .sort({ sort: 1 })
      .lean()

    return {
      success: true,
      data: menus
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

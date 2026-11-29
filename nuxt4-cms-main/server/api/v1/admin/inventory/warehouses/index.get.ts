import { Warehouse } from '~~/server/models/Warehouse'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  try {
    const query = getQuery(event)
    const projection = normalizeProjection(query.fields as string) || '-history'
    const warehouses = await Warehouse.find().select(projection).sort({ createdAt: -1 })
    return { success: true, data: warehouses }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

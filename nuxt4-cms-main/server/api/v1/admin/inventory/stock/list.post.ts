import { Inventory } from '~~/server/models/Inventory'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = {}
    if (body.search) filter.$text = { $search: body.search }
    if (body.warehouse) filter.warehouseId = body.warehouse

    return await mongoService.getPaginationList({
      model: Inventory,
      query: filter,
      fields: body.fields || body.projection || '',
      sort: body.sort || '-updatedAt',
      limit: body.limit,
      cursor: body.cursor,
      populate: [
        { path: 'itemId', select: 'name sku' },
        { path: 'warehouseId', select: 'name' }
      ]
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

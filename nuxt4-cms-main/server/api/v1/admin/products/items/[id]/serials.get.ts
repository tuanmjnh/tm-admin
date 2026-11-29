import { ItemSerial } from '~~/server/models/ItemSerial'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'ID is required'
    })
  }

  const query = getQuery(event)
  const { variantId, status, warehouseId, limit, cursor } = query

  const filter: any = { itemId: id }
  if (variantId) filter.variantId = variantId
  if (status) filter.status = status
  if (warehouseId) filter.warehouseId = warehouseId

  try {
    return await mongoService.getPaginationList({
      model: ItemSerial,
      query: filter,
      limit: Number(limit) || 20,
      cursor: cursor ? String(cursor) : undefined,
      sort: '-createdAt',
      populate: 'warehouseId'
    })
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      statusMessage: 'error.server_error',
      message: error.message
    })
  }
})

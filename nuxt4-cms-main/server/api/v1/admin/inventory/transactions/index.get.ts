import { InventoryTransaction } from '~~/server/models/InventoryTransaction'
import { normalizeProjection } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  // TODO: Add authorization check
  const query = getQuery(event)
  const limit = Number(query.limit) || 20
  const cursor = query.cursor as string
  const { type, warehouseId, itemId, variantId } = query as any
  const projection = normalizeProjection(query.fields as string) || ''

  const filter: any = {}
  if (type) filter.type = type
  if (warehouseId) filter.warehouseId = warehouseId
  if (itemId) filter.itemId = itemId
  if (variantId) filter.variantId = variantId

  if (cursor) {
    filter.createdAt = { $lt: Number(cursor) }
  }

  try {
    const transactions = await InventoryTransaction.find(filter)
      .select(projection)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate([
        { path: 'warehouseId', select: 'name title' },
        { path: 'itemId', select: 'title sku thumbnail' },
        { path: 'performerId', select: 'name profile' }
      ])
      .lean()

    const nextCursor = transactions.length === limit ? (transactions[transactions.length - 1] as any).createdAt : null

    return { success: true, data: transactions, nextCursor }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { Item } from '~~/server/models/Item'
import { mongoService } from '~~/server/utils/mongo.helper'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    // Standardize Sort
    let sort = body.sort || '-createdAt'
    if (typeof sort === 'object') {
      const key = Object.keys(sort)[0]
      if (key) sort = (sort[key] === -1 ? '-' : '') + key
    }

    const toArray = (val: any) => {
      if (!val) return undefined
      return Array.isArray(val) ? val : [val]
    }

    const filter: any = { isDeleted: body.isDeleted !== undefined ? body.isDeleted : (body.is_deleted ?? false) }

    // Only filter isActive if explicitly requested, otherwise show all non-deleted
    if (body.isActive !== undefined) {
      filter.isActive = body.isActive
    }

    // 2. Text Search (Shadow Field)
    if (body.q) filter.searchString = { $regex: new RegExp(toNormalize(body.q), 'i') }

    const categories = toArray(body.category || body.categories)
    if (categories?.length) filter.categories = { $in: categories }

    const status = toArray(body.status)
    if (status?.length) filter.status = { $in: status }

    const type = toArray(body.type)
    if (type?.length) filter.type = { $in: type }

    // 3. Warehouse Filter (Lookup in Inventory)
    if (body.warehouse) {
      const { Inventory } = await import('~~/server/models/Inventory')
      const itemIdsInWarehouse = await Inventory.find({ warehouseId: body.warehouse }).distinct('itemId')
      filter._id = { $in: itemIdsInWarehouse }
    }

    return await mongoService.getPaginationList({
      model: Item,
      query: filter,
      fields: body.fields || '',
      sort,
      limit: body.limit,
      cursor: body.cursor || undefined
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

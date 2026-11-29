import mongoose from 'mongoose'
import { Item } from '~~/server/models/Item'
import { Inventory } from '~~/server/models/Inventory'
import { ItemCategory } from '~~/server/models/ItemCategory'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event) || {}
    const filter: any = { isDeleted: false, status: 'published' }

    if (body.q) {
      filter.searchString = { $regex: new RegExp(toNormalize(body.q), 'i') }
    }

    if (body.type) {
      filter.type = body.type
    }

    if (body.categories?.length) {
      const categoryIds = Array.isArray(body.categories) ? body.categories : [body.categories]
      const validCategoryIds = categoryIds.filter((id: string) => mongoose.Types.ObjectId.isValid(id))

      const allCatIds = [...validCategoryIds]
      try {
        const descendantCats = await ItemCategory.find({
          $or: [
            { pid: { $in: validCategoryIds } },
            { ancestors: { $in: validCategoryIds } }
          ]
        }).select('_id').lean()
        for (const dc of descendantCats) {
          allCatIds.push(dc._id.toString())
        }
      } catch {}

      filter.categories = { $in: allCatIds }
    }

    if (body.supplierId && mongoose.Types.ObjectId.isValid(body.supplierId)) {
      filter.$or = [
        { 'supplierPrices.supplierId': new mongoose.Types.ObjectId(body.supplierId) }
      ]
    }

    if (body.tags?.length) {
      filter['tags.slug'] = { $in: Array.isArray(body.tags) ? body.tags : [body.tags] }
    }

    if (body.ids?.length) {
      const validIds = (Array.isArray(body.ids) ? body.ids : [body.ids])
        .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
      if (validIds.length) {
        filter._id = { $in: validIds }
      }
    }

    const limit = Math.max(1, Math.min(50, Number(body.limit) || 20))
    if (body.cursor && !body.ids?.length) {
      filter._id = { $lt: body.cursor }
    }

    const items = await Item.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .select('title slug sku type status basePrice salePrice lastImportPrice uom thumbnail variants supplierPrices categories shortDesc description')
      .lean()

    let nextCursor: string | null = null
    if (items.length > limit) {
      items.pop()
      nextCursor = items[items.length - 1]?._id?.toString() || null
    }

    if (body.warehouseId && mongoose.Types.ObjectId.isValid(body.warehouseId) && items.length > 0) {
      const itemIds = items.map(i => i._id)
      const inventories: any = await Inventory.find({
        warehouseId: new mongoose.Types.ObjectId(body.warehouseId),
        itemId: { $in: itemIds }
      } as any).lean()

      const invMap = new Map<string, { onHand: number, reserved: number, available: number }>()
      for (const inv of inventories) {
        const key = `${inv.itemId.toString()}_${inv.variantId ? inv.variantId.toString() : 'main'}`
        const available = Math.max(0, (inv.quantityOnHand || 0) - (inv.quantityReserved || 0))
        invMap.set(key, {
          onHand: inv.quantityOnHand || 0,
          reserved: inv.quantityReserved || 0,
          available
        })
      }

      for (const item of items) {
        const mainKey = `${item._id.toString()}_main`
        const mainInv = invMap.get(mainKey)
        ;(item as any).availableStock = mainInv ? mainInv.available : 0

        if (Array.isArray(item.variants)) {
          for (const variant of item.variants) {
            const vKey = `${item._id.toString()}_${(variant as any)._id?.toString()}`
            const vInv = invMap.get(vKey)
            ;(variant as any).availableStock = vInv ? vInv.available : 0
          }
        }
      }
    }

    return {
      success: true,
      data: items,
      nextCursor
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to search products'
    })
  }
})

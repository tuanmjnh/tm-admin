import { Item } from '~~/server/models/Item'
import { Inventory } from '~~/server/models/Inventory'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const code = query.code as string
  const warehouseId = query.warehouseId as string

  if (!code) {
    throw createError({ statusCode: 400, message: 'Code (SKU/Barcode) is required' })
  }

  // 1. Search by Item SKU
  let item = await Item.findOne({ sku: code }).lean()
  let variant = null

  // 2. If not found, search by Variant SKU
  if (!item) {
    item = await Item.findOne({ 'variants.sku': code }).lean()
    if (item) {
      variant = item.variants?.find((v: any) => v.sku === code)
    }
  }

  if (!item) {
    throw createError({ statusCode: 404, message: 'Product not found' })
  }

  // 3. Helper to format response
  const result: any = {
    _id: item._id,
    title: item.title,
    thumbnail: variant ? variant.thumbnail : item.thumbnail,
    sku: variant ? variant.sku : item.sku,
    price: variant ? (variant.salePrice || variant.basePrice) : (item.salePrice || item.basePrice),
    basePrice: variant ? variant.basePrice : item.basePrice,
    isVariant: !!variant,
    variantId: variant ? variant._id : null
  }

  // 4. Fetch Stock
  if (warehouseId) {
    const inventory = await Inventory.findOne({
      itemId: item._id.toString(),
      variantId: variant ? variant._id : null,
      warehouseId
    }).lean()

    result.stock = inventory ? (inventory.quantityOnHand - inventory.quantityReserved) : 0
  } else {
    // Global stock? Or just return meta
    result.stock = variant ? (variant.stock - variant.reserved) : (item.stock - item.reserved)
  }

  return {
    success: true,
    data: result
  }
})

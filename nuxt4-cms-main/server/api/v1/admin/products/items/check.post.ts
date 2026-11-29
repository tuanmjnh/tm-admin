import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { sku, barcode, slug, excludeId } = body
    const result: any = { sku: false, barcode: false, slug: false }

    const query: any = { isDeleted: { $ne: true } }
    if (excludeId) query._id = { $ne: excludeId }

    if (sku) {
      const skuList = Array.isArray(sku) ? sku : [sku]
      // Global check (other items)
      const existsOther = await Item.exists({
        ...query,
        $or: [
          { sku: { $in: skuList } },
          { 'variants.sku': { $in: skuList } }
        ]
      })

      let existsInternal = false
      if (!existsOther && excludeId) {
        // Internal check (same item)
        const currentItem = await Item.findById(excludeId).lean()
        if (currentItem) {
          existsInternal = skuList.some(s =>
            (currentItem.sku === s && currentItem.variants?.some((v: any) => v.sku === s)) ||
            (currentItem.variants?.filter((v: any) => v.sku === s).length > 1)
          )
        }
      }

      result.sku = !!existsOther || existsInternal
    }

    if (barcode) {
      const barcodeList = Array.isArray(barcode) ? barcode : [barcode]
      // Global check (other items)
      const existsOther = await Item.exists({
        ...query,
        $or: [
          { barcode: { $in: barcodeList } },
          { 'variants.barcode': { $in: barcodeList } }
        ]
      })

      let existsInternal = false
      if (!existsOther && excludeId) {
        // Internal check (same item)
        const currentItem = await Item.findById(excludeId).lean()
        if (currentItem) {
          existsInternal = barcodeList.some(b =>
            (currentItem.barcode === b && currentItem.variants?.some((v: any) => v.barcode === b)) ||
            (currentItem.variants?.filter((v: any) => v.barcode === b).length > 1)
          )
        }
      }

      result.barcode = !!existsOther || existsInternal
    }

    if (slug && typeof slug === 'object') {
      const slugQueries = Object.entries(slug)
        .filter(([_, val]) => !!val)
        .map(([lang, val]) => ({
          [`slug.${lang}`]: val
        }))

      if (slugQueries.length > 0) {
        const exists = await Item.exists({
          ...query,
          $or: slugQueries
        })
        result.slug = !!exists
      }
    }

    return { success: true, data: result }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

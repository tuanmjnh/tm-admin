import { Item } from '~~/server/models/Item'
import { Inventory } from '~~/server/models/Inventory'
import { toNormalize } from '~~/shared/utils/helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const { q, warehouseId, categories, cursor, limit = 50 } = body

    const filter: any = {
      isDeleted: false,
      status: 'published',
      isActive: true
    }

    if (cursor) {
      filter._id = { $gt: cursor }
    }

    if (q) filter.searchString = { $regex: new RegExp(toNormalize(q), 'i') }
    if (categories?.length) filter.categories = { $in: categories }

    const items = await Item.find(filter)
      .sort({ _id: 1 })
      .limit(limit)
      .lean()

    const itemIds = items.map(i => String(i._id))

    // Fetch inventory for all found items in this warehouse
    let inventoryMap: Record<string, any> = {}
    if (warehouseId) {
      const inventories = await Inventory.find({
        itemId: { $in: itemIds as any },
        warehouseId
      } as any).lean()

      inventories.forEach(inv => {
        const key = inv.variantId ? `${String(inv.itemId)}-${String(inv.variantId)}` : `${String(inv.itemId)}-base`
        inventoryMap[key] = inv
      })
    }

    const results: any[] = []

    for (const item of items) {
      const isVariable = item.type === 'variable' && item.variants?.length > 0

      // Determine base price for parent/simple item
      const basePrice = item.salePrice || item.basePrice || 0

      if (!q) {
        // BROWSE MODE: Return parent items
        let stock = 0
        let available = 0

        if (isVariable) {
          // If warehouse is selected, sum up all variants stock in that warehouse
          if (warehouseId) {
            item.variants.forEach((v: any) => {
              const vInv = inventoryMap[`${String(item._id)}-${String(v._id)}`]
              if (vInv) {
                stock += vInv.quantityOnHand || 0
                available += (vInv.quantityOnHand || 0) - (vInv.quantityReserved || 0)
              }
            })
          } else {
            // No warehouse -> sum global variant stock
            stock = item.variants.reduce((sum: number, v: any) => sum + (v.stock || 0), 0)
            available = item.variants.reduce((sum: number, v: any) => sum + (v.stock || 0) - (v.reserved || 0), 0)
          }
        } else {
          // Simple item stock
          const inv = inventoryMap[`${String(item._id)}-base`]
          stock = inv ? inv.quantityOnHand : (warehouseId ? 0 : (item.stock || 0))
          available = inv ? (inv.quantityOnHand - inv.quantityReserved) : (warehouseId ? 0 : ((item.stock || 0) - (item.reserved || 0)))
        }

        results.push({
          _id: item._id,
          itemId: item._id,
          sku: item.sku,
          barcode: item.barcode,
          title: item.title,
          price: basePrice,
          basePrice: item.basePrice || 0,
          salePrice: item.salePrice || 0,
          thumbnail: item.thumbnail,
          stock,
          available,
          type: item.type,
          isVariable,
          variants: isVariable ? item.variants.map((v: any) => {
            const vInv = inventoryMap[`${String(item._id)}-${String(v._id)}`]
            const vPrice = v.salePrice || v.basePrice || basePrice
            return {
              ...v,
              price: vPrice,
              basePrice: v.basePrice || item.basePrice || 0,
              salePrice: v.salePrice || 0,
              stock: vInv ? vInv.quantityOnHand : (warehouseId ? 0 : (v.stock || 0)),
              available: vInv ? (vInv.quantityOnHand - vInv.quantityReserved) : (warehouseId ? 0 : ((v.stock || 0) - (v.reserved || 0)))
            }
          }) : []
        })
      } else {
        // SEARCH/SCAN MODE: Flatten results
        if (!isVariable) {
          const inv = inventoryMap[`${String(item._id)}-base`]
          results.push({
            _id: item._id,
            itemId: item._id,
            sku: item.sku,
            barcode: item.barcode,
            title: item.title,
            price: basePrice,
            basePrice: item.basePrice || 0,
            salePrice: item.salePrice || 0,
            thumbnail: item.thumbnail,
            stock: inv ? inv.quantityOnHand : (warehouseId ? 0 : (item.stock || 0)),
            available: inv ? (inv.quantityOnHand - inv.quantityReserved) : (warehouseId ? 0 : ((item.stock || 0) - (item.reserved || 0))),
            type: 'simple',
            isVariable: false
          })
        } else {
          for (const variant of item.variants) {
            const inv = inventoryMap[`${String(item._id)}-${String(variant._id)}`]
            const vPrice = variant.salePrice || variant.basePrice || basePrice

            const attrString = variant.attributes?.map((a: any) => a.v).join(', ')
            const fullTitle: any = {}
            if (typeof item.title === 'object' && item.title !== null) {
              for (const lang in item.title) {
                fullTitle[lang] = `${item.title[lang]}${attrString ? ` - ${attrString}` : ''}`
              }
            } else {
              fullTitle.en = `${item.title}${attrString ? ` - ${attrString}` : ''}`
            }

            results.push({
              _id: `${item._id}-${variant._id}`,
              itemId: item._id,
              variantId: variant._id,
              sku: variant.sku,
              barcode: variant.barcode,
              title: fullTitle,
              attributes: variant.attributes,
              price: vPrice,
              basePrice: variant.basePrice || item.basePrice || 0,
              salePrice: variant.salePrice || 0,
              thumbnail: variant.thumbnail || item.thumbnail,
              stock: inv ? inv.quantityOnHand : (warehouseId ? 0 : (variant.stock || 0)),
              available: inv ? (inv.quantityOnHand - inv.quantityReserved) : (warehouseId ? 0 : ((variant.stock || 0) - (variant.reserved || 0))),
              type: 'variant',
              isVariable: false
            })
          }
        }
      }
    }

    let finalData = results
    let autoAdd = false

    if (q) {
      const qNorm = toNormalize(q)
      finalData = results.filter(res => {
        const titleMatch = typeof res.title === 'object'
          ? Object.values(res.title).some(v => toNormalize(v as string).includes(qNorm))
          : toNormalize(res.title).includes(qNorm)
        const skuMatch = res.sku && toNormalize(res.sku).includes(qNorm)
        const barcodeMatch = res.barcode && toNormalize(res.barcode).includes(qNorm)
        return titleMatch || skuMatch || barcodeMatch
      })

      const exactMatch = finalData.find(r => r.barcode === q || r.sku === q)
      if (exactMatch) {
        finalData = [exactMatch]
        autoAdd = true
      }
    }

    const lastItem = items.length > 0 ? items[items.length - 1] : null
    const nextCursor = items.length === limit ? String(lastItem?._id) : null

    return {
      success: true,
      data: finalData,
      nextCursor,
      autoAdd
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message })
  }
})

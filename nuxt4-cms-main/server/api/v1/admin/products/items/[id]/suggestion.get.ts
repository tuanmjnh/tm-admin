/**
 * API: Get supplier price suggestions for an item
 * GET /api/v1/admin/products/items/:id/suggestion
 */

import { Item } from '~~/server/models/Item'
import { getSupplierComparison } from '~~/server/utils/supplierPricing'

export default defineEventHandler(async (event) => {
  try {
    const itemId = getRouterParam(event, 'id')
    const query = getQuery(event)
    const variantSku = query.variantSku as string | undefined

    if (!itemId) {
      throw createError({
        statusCode: 400,
        message: 'Item ID is required'
      })
    }

    // Find item and populate supplier information
    const item = await Item.findById(itemId)
      .populate({
        path: 'supplierPrices.supplierId',
        select: 'title code'
      })
      .populate({
        path: 'variants.supplierPrices.supplierId',
        select: 'title code'
      })
      .lean()

    if (!item) {
      throw createError({
        statusCode: 404,
        message: 'Item not found'
      })
    }

    let rawPrices: any[] = []

    // Get prices from variants or root
    if (variantSku && item.type === 'variable') {
      const variant = item.variants?.find((v: any) => v.sku === variantSku)
      if (variant) {
        rawPrices = variant.supplierPrices || []
      }
    } else {
      rawPrices = item.supplierPrices || []
    }

    // Use helper to sort by price (Best Price First)
    const suggestions = getSupplierComparison(rawPrices).map((s: any) => {
      // Find the populated supplier info
      const originalEntry = rawPrices.find(p => p.supplierId?._id?.toString() === s.supplierId?.toString() || p.supplierId?.toString() === s.supplierId?.toString())

      return {
        ...s,
        supplier: originalEntry?.supplierId || { _id: s.supplierId, title: 'Unknown' }
      }
    })

    return {
      success: true,
      data: suggestions
    }
  } catch (error: any) {
    console.error('Error fetching item suggestions:', error)
    throw createError({
      statusCode: error.statusCode || 500,
      message: error.message || 'Failed to fetch suggestions'
    })
  }
})

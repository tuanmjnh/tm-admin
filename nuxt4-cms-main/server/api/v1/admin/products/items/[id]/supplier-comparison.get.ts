/**
 * API: Get supplier comparison for an item
 * GET /api/v1/admin/products/items/:id/supplier-comparison
 */

import { Item } from '~~/server/models/Item'
export default defineEventHandler(async (event) => {
  try {
    const itemId = getRouterParam(event, 'id')
    const query = getQuery(event)
    const quantity = Number(query.quantity) || 100
    const variantSku = query.variantSku as string | undefined

    // Validate itemId
    if (!itemId) {
      throw createError({
        statusCode: 400,
        message: 'Item ID is required'
      })
    }

    // Find item and populate supplier information
    const item = await Item.findById(itemId)
      .populate('supplierPrices.supplierId', 'title code phone email')
      .lean()

    if (!item) {
      throw createError({
        statusCode: 404,
        message: 'Item not found'
      })
    }

    let supplierPrices: any[] = []
    let targetName = item.title?.vi || item.title?.en || 'Unknown'

    // Get supplier prices based on variant or simple item
    if (variantSku && item.type === 'variable') {
      const variant = item.variants?.find((v: any) => v.sku === variantSku)

      if (!variant) {
        throw createError({
          statusCode: 404,
          message: `Variant with SKU ${variantSku} not found`
        })
      }

      supplierPrices = variant.supplierPrices || []
      targetName = `${targetName} - ${variantSku}`
    } else {
      supplierPrices = item.supplierPrices || []
    }

    // Check if supplier prices exist
    if (supplierPrices.length === 0) {
      return {
        success: true,
        data: {
          item: {
            id: item._id,
            title: item.title,
            sku: item.sku,
            type: item.type
          },
          message: 'No supplier pricing data available for this item',
          suppliers: [],
          comparison: null
        }
      }
    }

    // Get comparison data
    const comparison = getSupplierComparison(supplierPrices)
    const savings = calculateSavings(supplierPrices, quantity)

    // Format response
    const formattedComparison = comparison.map((c: any, index: number) => {
      const supplier = c.supplierId as any
      const unitPrice = c.price
      const moq = c.moq || 1
      const orderQuantity = Math.max(quantity, moq) // Use MOQ if quantity is less
      const totalCost = unitPrice * orderQuantity

      return {
        rank: index + 1,
        supplier: {
          id: supplier._id,
          name: supplier.title,
          code: supplier.code,
          phone: supplier.phone,
          email: supplier.email
        },
        pricing: {
          unitPrice: unitPrice,
          currency: c.currency,
          moq: moq,
          orderQuantity: orderQuantity,
          totalCost: totalCost
        },
        logistics: {
          leadTime: c.leadTime,
          leadTimeUnit: 'days'
        },
        status: {
          isPreferred: c.isPreferred,
          lastUpdated: c.updatedAt,
          daysAgo: Math.floor((Date.now() - c.updatedAt) / (1000 * 60 * 60 * 24))
        },
        recommendation: index === 0 ? 'Best Price' : null
      }
    })

    // Calculate detailed savings
    let savingsInfo = null
    if (savings && formattedComparison.length > 1) {
      const bestDeal = formattedComparison[0]!
      const worstDeal = formattedComparison[formattedComparison.length - 1]!

      savingsInfo = {
        bestSupplier: bestDeal.supplier.name,
        worstSupplier: worstDeal.supplier.name,
        bestPrice: bestDeal.pricing.unitPrice,
        worstPrice: worstDeal.pricing.unitPrice,
        priceDifference: worstDeal.pricing.unitPrice - bestDeal.pricing.unitPrice,
        totalSavings: savings.savings,
        savingsPercentage: savings.savingsPercentage,
        quantity: quantity,
        currency: 'VND'
      }
    }

    return {
      success: true,
      data: {
        item: {
          id: item._id,
          title: targetName,
          sku: variantSku || item.sku,
          type: item.type,
          currentStock: item.stock,
          lastImportPrice: item.lastImportPrice
        },
        suppliers: formattedComparison,
        savings: savingsInfo,
        meta: {
          totalSuppliers: formattedComparison.length,
          requestedQuantity: quantity,
          currency: 'VND',
          generatedAt: Date.now()
        }
      }
    }
  } catch (error: any) {
    console.error('Error in supplier comparison:', error)

    throw createError({
      statusCode: error.statusCode || 500,
      message: error.message || 'Failed to get supplier comparison'
    })
  }
})

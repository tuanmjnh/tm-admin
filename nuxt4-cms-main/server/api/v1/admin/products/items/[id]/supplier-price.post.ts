/**
 * API: Update supplier price for an item
 * POST /api/v1/admin/products/items/:id/supplier-price
 */

import { Item } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  try {
    const itemId = getRouterParam(event, 'id')
    const body = await readBody(event)

    // Validate required fields
    if (!itemId) {
      throw createError({
        statusCode: 400,
        message: 'Item ID is required'
      })
    }

    if (!body.supplierId) {
      throw createError({
        statusCode: 400,
        message: 'Supplier ID is required'
      })
    }

    if (!body.price || body.price <= 0) {
      throw createError({
        statusCode: 400,
        message: 'Valid price is required'
      })
    }

    // Find item
    const item = await Item.findById(itemId)

    if (!item) {
      throw createError({
        statusCode: 404,
        message: 'Item not found'
      })
    }

    // Prepare price data
    const priceData = {
      price: Number(body.price),
      currency: body.currency || 'VND',
      supplierSku: body.supplierSku,
      moq: body.moq ? Number(body.moq) : 1,
      leadTime: body.leadTime ? Number(body.leadTime) : undefined,
      notes: body.notes,
      isPreferred: Boolean(body.isPreferred)
    }

    // Update price based on item type
    if (body.variantSku) {
      // Update variant price
      if (item.type !== 'variable') {
        throw createError({
          statusCode: 400,
          message: 'This item is not a variable product'
        })
      }

      item.updateVariantSupplierPrice(
        body.variantSku,
        body.supplierId,
        priceData
      )
    } else {
      // Update simple item price
      item.updateSupplierPrice(
        body.supplierId,
        priceData
      )
    }

    // Save changes
    await item.save()

    // Reload with supplier info
    const populatePath = body.variantSku ? 'variants.supplierPrices.supplierId' : 'supplierPrices.supplierId'
    await item.populate(populatePath, 'title code')

    // Get updated supplier prices
    const updatedSupplierPrices = body.variantSku
      ? item.variants?.find((v: any) => v.sku === body.variantSku)?.supplierPrices
      : item.supplierPrices

    return {
      success: true,
      message: 'Supplier price updated successfully',
      data: {
        item: {
          id: item._id,
          sku: body.variantSku || item.sku,
          lastImportPrice: body.variantSku
            ? item.variants?.find((v: any) => v.sku === body.variantSku)?.lastImportPrice
            : item.lastImportPrice
        },
        supplierPrices: updatedSupplierPrices,
        totalSuppliers: updatedSupplierPrices?.length || 0
      }
    }
  } catch (error: any) {
    console.error('Error updating supplier price:', error)

    throw createError({
      statusCode: error.statusCode || 500,
      message: error.message || 'Failed to update supplier price'
    })
  }
})

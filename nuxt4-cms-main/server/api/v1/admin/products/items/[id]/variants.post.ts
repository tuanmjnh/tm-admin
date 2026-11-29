import { Item } from '~~/server/models/Item'
import { createItemVariantSchema } from '~~/shared/schemas/item'

export default defineEventHandler(async (event) => {
  const itemId = event.context.params?.id
  // Validate variant payload
  const body = await readValidatedBody(event, createItemVariantSchema((k: string) => k).partial().parse)

  if (!itemId) {
    throw createError({ statusCode: 400, message: 'Item ID is required' })
  }

  try {
    const item = await Item.findById(itemId)
    if (!item) {
      throw createError({ statusCode: 404, message: 'Item not found' })
    }

    if (item.type !== 'variable') {
      throw createError({ statusCode: 400, message: 'Cannot add variants to a simple item' })
    }

    // Validate attributes against parent definition
    // Ensure all attributes in the variant actually exist in the parent's definition
    if (body.attributes) {
      const parentAttributeCodes = item.attributes?.map((a: any) => a.code) || []
      for (const attr of body.attributes) {
        if (!parentAttributeCodes.includes(attr.k)) {
          throw createError({
            statusCode: 400,
            message: `Invalid attribute code: ${attr.k}. Defined attributes: ${parentAttributeCodes.join(', ')}`
          })
        }
      }
    }

    // Generate a temporary ID for the new variant if not provided by Mongo (it usually is when pushed)
    // But Mongoose subdocuments sort of auto-generate IDs.

    // Check for duplicate SKU within the same item variants?
    // Mongoose sparse unique index on "variants.sku" handles global uniqueness if configured,
    // but good to check locally too if we want a cleaner error.
    if (body.sku) {
      const existing = item.variants.find((v: any) => v.sku === body.sku)
      if (existing) {
        throw createError({ statusCode: 400, message: `Variant with SKU ${body.sku} already exists in this item` })
      }
    }

    // Add variant to the array
    item.variants.push(body as any)

    // Add history
    const currentUser = event.context.user
    if (!item.history) item.history = []
    item.history.push({
      at: Date.now(),
      by: currentUser?.userId || 'system',
      ip: getRequestIP(event, { xForwardedFor: true }) || null,
      action: 'add-variant'
    } as any)

    await item.save()

    // Return the newly created variant (it will be the last one)
    const newVariant = item.variants[item.variants.length - 1]

    return { success: true, data: newVariant }
  } catch (error: any) {
    if (error.statusCode) throw error
    // Handle duplicate key errors from Mongo (SKU)
    if (error.code === 11000) {
      throw createError({ statusCode: 400, message: 'Duplicate SKU or barcode detected.' })
    }
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

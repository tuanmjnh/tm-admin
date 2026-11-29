import { Item } from '~~/server/models/Item'
import { createItemVariantSchema } from '~~/shared/schemas/item'
import { historyService } from '~~/server/services/history.service'

export default defineEventHandler(async (event) => {
  const itemId = getRouterParam(event, 'id')
  const variantId = getRouterParam(event, 'variantId')

  // Validation
  const body = await readValidatedBody(event, createItemVariantSchema((k: string) => k).partial().parse)

  if (!itemId || !variantId) {
    throw createError({ statusCode: 400, message: 'Item ID and Variant ID are required' })
  }

  try {
    const beforeDoc = await Item.findById(itemId)
    if (!beforeDoc) throw createError({ statusCode: 404, message: 'Item not found' })

    const before = beforeDoc.toObject()

    // Construct the update object dynamically based on valid body fields
    const updateFields: any = {}

    // Mapping fields to 'variants.$.field'
    const fields = [
      'sku', 'basePrice', 'salePrice', 'stock', 'manageStock',
      'barcode', 'qrCode', 'thumbnail', 'attributes', 'hasImei', 'imeiItems'
    ]

    fields.forEach(field => {
      if ((body as any)[field] !== undefined) {
        updateFields[`variants.$.${field}`] = (body as any)[field]
      }
    })

    const userId = event.context.user?.userId || 'system'

    const item = await Item.findOneAndUpdate(
      { _id: itemId, 'variants._id': variantId },
      {
        $set: updateFields
      },
      { returnDocument: 'after' }
    )

    if (!item) {
      throw createError({ statusCode: 404, message: 'Item or Variant not found' })
    }

    // Log history
    await historyService.logChange({
      model: Item,
      docId: itemId as string,
      actor: event.context.user,
      ip: getRequestIP(event, { xForwardedFor: true }),
      before,
      after: item.toObject(),
      action: 'update_variant'
    })

    // Return the specific updated variant
    const updatedVariant = item.variants.find((v: any) => v._id.toString() === variantId)

    return { success: true, data: updatedVariant }
  } catch (error: any) {
    if (error.statusCode) throw error
    if (error.code === 11000) {
      throw createError({ statusCode: 400, message: 'Duplicate SKU or barcode detected.' })
    }
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

import { Item } from '~~/server/models/Item'
import { cleanId } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  // Expected body: { itemId, variantId?, price, salePrice }

  const itemId = cleanId(body.itemId)
  if (!itemId) {
    throw createError({ statusCode: 400, message: 'ItemId is required' })
  }

  try {
    if (body.variantId && !body.isSimple) {
      // Update specific variant
      await Item.findOneAndUpdate(
        { _id: itemId, 'variants._id': body.variantId },
        {
          $set: {
            'variants.$.basePrice': body.basePrice,
            'variants.$.salePrice': body.salePrice
          }
        },
        { returnDocument: 'after' }
      ).lean()
    } else {
      // Update simple item or root fields
      // Ensure we map 'price' back to 'basePrice' for simple items
      await Item.findByIdAndUpdate(
        itemId,
        {
          $set: {
            basePrice: body.basePrice,
            salePrice: body.salePrice
          }
        },
        { returnDocument: 'after' }
      ).lean()
    }
    return { success: true }
  } catch (err: any) {
    throw createError({ statusCode: 500, message: err.message })
  }
})

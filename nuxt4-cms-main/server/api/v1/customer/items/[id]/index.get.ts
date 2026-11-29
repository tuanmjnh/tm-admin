import { Item, IItemDocument } from '~~/server/models/Item'
import mongoose from 'mongoose'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'Missing item ID' })

    const item = await Item.findById(id).select('title slug sku basePrice salePrice thumbnail available_stock variants type').lean()

    if (!item) throw createError({ statusCode: 404, message: 'Item not found' })

    // If needed, calculate available stock same as index.get.ts aggregation
    // But for a single item findById, virtual populate or lookup is needed?
    // The Item model has virtual 'quantityAvailable'.
    // However, index.get.ts uses aggregation to calculate it from 'inventories'.
    // Let's use aggregation for consistency if stock is critical, or just rely on 'stock' field if it is synced.
    // Index.get.ts uses aggregation:
    // { $lookup: { from: 'inventories', ... } }
    // { $addFields: { available_stock: ... } }

    // For simplicity heavily used in cart, let's replicate the aggregation for single item
    const pipeline = [
      { $match: { _id: new mongoose.Types.ObjectId(id) } },
      {
        $lookup: {
          from: 'inventories',
          localField: '_id',
          foreignField: 'itemId',
          as: 'inventories'
        }
      },
      {
        $addFields: {
          available_stock: {
            $reduce: {
              input: '$inventories',
              initialValue: 0,
              in: {
                $add: [
                  '$$value',
                  { $subtract: ['$$this.quantityOnHand', '$$this.quantityReserved'] }
                ]
              }
            }
          }
        }
      },
      {
        $project: {
          title: 1,
          slug: 1,
          sku: 1,
          basePrice: 1,
          salePrice: 1,
          thumbnail: 1,
          gallery: 1,
          type: 1,
          available_stock: 1,
          description: 1,
          shortDesc: 1,
          options: 1,
          categories: 1,
          tags: 1,
          variants: {
            _id: 1,
            sku: 1,
            attributes: 1,
            basePrice: 1,
            salePrice: 1,
            thumbnail: 1,
            stock: 1
          }
        }
      }
    ]

    const items = await Item.aggregate(pipeline)
    return { success: true, data: items[0] || null }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal Server Error',
      message: error.message
    })
  }
})

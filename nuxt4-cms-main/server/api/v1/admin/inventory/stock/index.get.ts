import { Inventory } from '~~/server/models/Inventory'
import { Item } from '~~/server/models/Item'
import { Types } from 'mongoose'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const limit = Number(query.limit) || 20
  const cursor = query.cursor as string

  const warehouseId = query.warehouseId ? new Types.ObjectId(String(query.warehouseId)) : null

  // 1. Build Item Match Stage
  const itemMatch: any = { isDeleted: false }
  if (query.q) {
    const q = String(query.q)
    itemMatch.$or = [
      { sku: { $regex: q, $options: 'i' } },
      { searchString: { $regex: q, $options: 'i' } },
      { 'title.vi': { $regex: q, $options: 'i' } },
      { 'title.en': { $regex: q, $options: 'i' } }
    ]
  }

  const pipeline: any[] = [
    { $match: itemMatch },
    // Handle variants: unwind so we have one row per variant or simple item
    {
      $project: {
        _id: 1,
        title: 1,
        sku: 1,
        thumbnail: 1,
        type: 1,
        lastImportPrice: 1,
        basePrice: 1,
        minStock: 1,
        variants: {
          $cond: {
            if: { $and: [{ $eq: ['$type', 'variable'] }, { $gt: [{ $size: { $ifNull: ['$variants', []] } }, 0] }] },
            then: '$variants',
            else: [{ _id: null, sku: '$sku', thumbnail: '$thumbnail', attributes: [], lastImportPrice: '$lastImportPrice', minStock: '$minStock', basePrice: '$basePrice' }]
          }
        }
      }
    },
    { $unwind: '$variants' },
    // paginationId for stable sorting
    {
      $addFields: {
        paginationId: {
          $concat: [
            { $toString: '$_id' },
            '_',
            { $ifNull: [{ $toString: '$variants._id' }, 'base'] }
          ]
        }
      }
    },

    // Lookup Inventory
    {
      $lookup: {
        from: 'inventories',
        let: { itemId: '$_id', variantId: '$variants._id' },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$itemId', '$$itemId'] },
                  { $eq: ['$variantId', '$$variantId'] },
                  warehouseId ? { $eq: ['$warehouseId', warehouseId] } : {}
                ]
              }
            }
          }
        ],
        as: 'stockDocs'
      }
    },
    // Sum stock
    {
      $addFields: {
        totalOnHand: { $sum: '$stockDocs.quantityOnHand' },
        totalReserved: { $sum: '$stockDocs.quantityReserved' },
        costPrice: { $ifNull: ['$variants.lastImportPrice', '$lastImportPrice'] },
        retailPrice: { $ifNull: ['$variants.basePrice', '$basePrice'] },
        sku: { $ifNull: ['$variants.sku', '$sku'] },
        variantAttributes: '$variants.attributes',
        variantThumbnail: '$variants.thumbnail'
      }
    },

    // Filter by lowStock if requested
    ...(query.lowStock === 'true' ? [
      {
        $match: {
          $expr: {
            $lte: [
              { $subtract: ['$totalOnHand', '$totalReserved'] },
              { $ifNull: ['$variants.minStock', { $ifNull: ['$minStock', 5] }] }
            ]
          }
        }
      }
    ] : []),

    { $sort: { paginationId: -1 } },
    // Apply cursor AFTER global filters to maintain pagination integrity
    ...(cursor ? [{ $match: { paginationId: { $lt: cursor } } }] : []),
    { $limit: limit },

    // Join Incoming (Purchase Orders)
    {
      $lookup: {
        from: 'purchase_orders',
        let: { itemId: '$_id', variantId: '$variants._id' },
        pipeline: [
          {
            $match: {
              status: 'ordered',
              $expr: {
                $and: [
                  warehouseId ? { $eq: ['$warehouseId', warehouseId] } : {}
                ]
              }
            }
          },
          { $project: { items: 1 } },
          { $unwind: '$items' },
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ['$items.itemId', '$$itemId'] },
                  { $eq: ['$items.variantId', '$$variantId'] }
                ]
              }
            }
          },
          { $group: { _id: null, total: { $sum: '$items.quantity' } } }
        ],
        as: 'incoming'
      }
    },

    {
      $addFields: {
        incomingStock: { $ifNull: [{ $arrayElemAt: ['$incoming.total', 0] }, 0] }
      }
    },

    {
      $project: {
        _id: '$paginationId',
        itemId: '$_id',
        variantId: '$variants._id',
        sku: 1,
        title: 1,
        thumbnail: { $ifNull: ['$variantThumbnail', '$thumbnail'] },
        variantAttributes: 1,
        quantityOnHand: '$totalOnHand',
        quantityReserved: '$totalReserved',
        available: { $subtract: ['$totalOnHand', '$totalReserved'] },
        incoming: '$incomingStock',
        costPrice: 1,
        retailPrice: 1,
        isLowStock: {
          $lte: [
            { $subtract: ['$totalOnHand', '$totalReserved'] },
            { $ifNull: ['$variants.minStock', { $ifNull: ['$minStock', 5] }] }
          ]
        },
        paginationId: 1
      }
    }
  ]

  try {
    const data = await Item.aggregate(pipeline)

    // Calculate nextCursor
    const nextCursor = data.length === limit ? data[data.length - 1].paginationId : null

    return {
      success: true,
      data,
      nextCursor
    }
  } catch (e: any) {
    throw createError({
      statusCode: 500,
      message: e.message
    })
  }
})

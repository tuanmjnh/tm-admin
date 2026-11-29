import mongoose from 'mongoose'
import { Item, type IItemDocument } from '~~/server/models/Item'

export default defineEventHandler(async (event) => {
  try {
    const queryParams = getQuery(event)

    const limit = queryParams.limit ? parseInt(String(queryParams.limit), 10) : 10
    const cursor = queryParams.cursor ? String(queryParams.cursor) : undefined
    const page = queryParams.page ? parseInt(String(queryParams.page), 10) : undefined // Support page

    const keyword = queryParams.q || queryParams.keyword ? String(queryParams.q || queryParams.keyword) : undefined
    const hideOutOfStock = queryParams.hide_out_of_stock === 'true'

    let tagIds: mongoose.Types.ObjectId[] = []
    if (queryParams.tags) {
      const ids = String(queryParams.tags).split(',').map(t => t.trim()).filter(id => id && mongoose.Types.ObjectId.isValid(id))
      tagIds = ids.map(id => new mongoose.Types.ObjectId(id))
    }

    const minPrice = queryParams.min_price ? Number(queryParams.min_price) : undefined
    const maxPrice = queryParams.max_price ? Number(queryParams.max_price) : undefined

    const filter: mongoose.QueryFilter<IItemDocument> = {
      isDeleted: false,
      status: 'published'
    }

    const andConditions: mongoose.QueryFilter<IItemDocument>[] = []

    // 2. Keyword
    if (keyword) {
      andConditions.push({
        $text: { $search: keyword }
      })
    }

    // 3. Categories
    if (queryParams.categories) {
      let ids: string[] = []
      if (Array.isArray(queryParams.categories)) {
        ids = queryParams.categories.map(String)
      } else {
        ids = String(queryParams.categories).split(',').map(id => id.trim()).filter(Boolean)
      }

      if (ids.length > 0) {
        const categoryIds = ids
          .filter(id => mongoose.Types.ObjectId.isValid(id))
          .map(id => new mongoose.Types.ObjectId(id))

        if (categoryIds.length > 0) {
          andConditions.push({
            $or: [
              { categories: { $in: categoryIds as any } }
            ]
          })
        }
      }
    }

    // 4. Tags
    if (tagIds.length > 0) {
      filter.tags = { $in: tagIds as any }
    }

    // 4b. Specific item IDs
    if (queryParams.ids) {
      let ids: string[] = []
      if (Array.isArray(queryParams.ids)) {
        ids = queryParams.ids.map(String)
      } else {
        ids = String(queryParams.ids).split(',').map(id => id.trim()).filter(Boolean)
      }

      const objectIds = ids
        .filter(id => mongoose.Types.ObjectId.isValid(id))
        .map(id => new mongoose.Types.ObjectId(id))

      if (objectIds.length > 0) {
        filter._id = { $in: objectIds as any }
      }
    }

    // 5. Price Range
    if (minPrice !== undefined || maxPrice !== undefined) {
      const priceQuery: any = {}
      if (minPrice !== undefined && !isNaN(minPrice)) priceQuery.$gte = minPrice
      if (maxPrice !== undefined && !isNaN(maxPrice)) priceQuery.$lte = maxPrice
      if (Object.keys(priceQuery).length > 0) {
        filter.basePrice = priceQuery
      }
    }

    if (andConditions.length > 0) {
      filter.$and = andConditions
    }

    // Always calculate global total for UI (filters only, no cursor)
    const total = await Item.countDocuments(filter)

    // 1. Apply Cursor AFTER total calculation (if no page)
    if (cursor && !page && mongoose.Types.ObjectId.isValid(cursor)) {
      filter._id = { $lt: new mongoose.Types.ObjectId(cursor) }
    }

    // Aggregation
    const pipeline: any[] = [
      { $match: filter },
      { $sort: { _id: -1 } }
    ]

    // Pagination logic
    if (page) {
      const skip = (page - 1) * limit
      pipeline.push({ $skip: skip })
      pipeline.push({ $limit: limit })
    } else {
      pipeline.push({ $limit: limit + 1 })
    }

    pipeline.push(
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
          shortDesc: 1,
          slug: 1,
          sku: 1,
          basePrice: 1,
          salePrice: 1,
          thumbnail: 1,
          type: 1,
          available_stock: 1,
          categories: 1,
          createdAt: 1,
          options: 1,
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
    )

    if (hideOutOfStock) {
      pipeline.push({ $match: { available_stock: { $gt: 0 } } })
    }

    const items = await Item.aggregate(pipeline)

    let nextCursor: string | null = null
    if (!page && items.length > limit) {
      items.pop()
      const lastItem = items[items.length - 1]
      nextCursor = lastItem._id.toString()
    }

    return {
      success: true,
      data: items,
      nextCursor,
      total,
      page: page || 1,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  } catch (error: any) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal Server Error',
      message: error.message
    })
  }
})

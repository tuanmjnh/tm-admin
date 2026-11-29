import { Order } from '~~/server/models/Order'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const page = Number(query.page) || 1
    const limit = Number(query.limit) || 10
    const skip = (page - 1) * limit

    const sort = query.sort ? JSON.parse(String(query.sort)) : { createdAt: -1 }
    const filter: any = {}

    if (query.status) filter.orderStatus = query.status
    if (query.paymentStatus) filter.paymentStatus = query.paymentStatus
    if (query.customerId) filter.customerId = query.customerId
    if (query.search) {
      // Search by code or customer info?
      // Schema doesn't have 'code' explicitly indexed but has 'orderCode' in transaction ref?
      // Order schema has `_id` and `note`.
      // Should add search logic if needed.
    }

    const [items, total] = await Promise.all([
      Order.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate({
          path: 'customerId',
          select: 'code userId',
          populate: {
            path: 'userId',
            select: 'profile.fullName profile.avatar'
          }
        })
        .populate('userId', 'username profile.avatar profile.fullName profile.phone'),
      Order.countDocuments(filter)
    ])

    return {
      success: true,
      data: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    }
  } catch (error: any) {
    throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: error.message })
  }
})

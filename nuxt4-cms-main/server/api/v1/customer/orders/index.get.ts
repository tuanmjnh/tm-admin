import { Order } from '~~/server/models/Order'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || (!user.customerId && !user.isRoot)) {
      throw createError({ statusCode: 401, message: 'Unauthorized' })
    }

    const query = getQuery(event)
    const limit = Number(query.limit) || 10
    const cursor = query.cursor ? String(query.cursor) : undefined

    const filter: any = {}
    if (user.customerId) {
      filter.customerId = user.customerId
    }

    // Optional status filter
    if (query.status) {
      filter.orderStatus = query.status
    }

    if (query.paymentStatus) {
      filter.paymentStatus = query.paymentStatus
    }

    // Cursor pagination logic: _id < cursor (since we sort by _id desc / createdAt desc)
    if (cursor) {
      filter._id = { $lt: cursor }
    }

    const orders = await Order.find(filter)
      .sort({ _id: -1 }) // _id is roughly time-ordered, good for cursor. Or use createdAt if strictly needed but _id is better for cursor.
      .limit(limit + 1)
      .lean()

    let nextCursor: string | null = null
    if (orders.length > limit) {
      orders.pop() // Remove the extra item
      nextCursor = orders[orders.length - 1]._id.toString()
    }

    // Optional: Count total (cache or only calculate on first page if needed, but for infinite scroll total is often just nice-to-have or omitted)
    // We can fetch total if no cursor is present (first page)
    let total = 0
    if (!cursor) {
      total = await Order.countDocuments(filter)
    }

    return {
      success: true,
      data: {
        items: orders,
        nextCursor,
        total // Note: Total might be 0 on subsequent pages if checking !cursor
      }
    }
  } catch (error: any) {
    throw createError({
      statusCode: error.statusCode || 500,
      message: error.message
    })
  }
})

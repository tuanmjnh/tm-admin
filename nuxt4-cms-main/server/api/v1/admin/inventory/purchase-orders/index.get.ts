import { PurchaseOrder } from '~~/server/models/PurchaseOrder'

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event)
    const limit = Number(query.limit) || 20
    const cursor = query.cursor as string
    const status = query.status as string
    const paymentStatus = query.paymentStatus as string
    const supplierId = query.supplierId as string
    const warehouseId = query.warehouseId as string
    const search = query.search as string
    const dateFrom = query.dateFrom ? Number(query.dateFrom) : null
    const dateTo = query.dateTo ? Number(query.dateTo) : null

    const match: any = { isDeleted: false }

    // Filters
    if (status) match.status = status
    if (paymentStatus) match.paymentStatus = paymentStatus
    if (supplierId) match.supplierId = supplierId
    if (warehouseId) match.warehouseId = warehouseId

    // Date Range
    if (dateFrom || dateTo) {
      match.createdAt = {}
      if (dateFrom) match.createdAt.$gte = dateFrom
      if (dateTo) match.createdAt.$lte = dateTo
    }

    // Cursor pagination
    if (cursor) {
      match._id = { $lt: cursor }
    }

    // Search
    if (search) {
      match.code = { $regex: search, $options: 'i' }
    }

    const items = await PurchaseOrder.find(match)
      .sort({ _id: -1 }) // Sort by ID desc (latest first)
      .limit(limit)
      .populate([
        { path: 'supplierId', select: 'title code email' },
        { path: 'warehouseId', select: 'title code' },
        { path: 'createdBy', select: 'username email' }
      ])
      .lean()

    const nextCursor = items.length === limit ? items[items.length - 1]?._id : null

    return {
      success: true,
      data: items,
      nextCursor
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

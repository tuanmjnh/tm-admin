import { PurchaseOrder } from '~~/server/models/PurchaseOrder'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    const user = event.context.user

    if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

    const po = await PurchaseOrder.findById(id)
    if (!po) throw createError({ statusCode: 404, message: 'Purchase Order not found' })

    // Can only delete if draft or cancelled (maybe?)
    // Requirement says "Draft -> Ordered". Usually soft delete is fine for any, but logical constraint might apply
    // Most safer to allow delete only on draft.
    if (po.status !== 'draft' && po.status !== 'cancelled') {
      throw createError({ statusCode: 400, message: `Cannot delete order with status '${po.status}'` })
    }

    // Soft Delete
    po.isDeleted = true
    po.deletedAt = Date.now()

    // Log deletion
    if (!po.history) po.history = []
    po.history.push({
      at: Date.now(),
      by: user.userId,
      ip: getRequestIP(event, { xForwardedFor: true }) || null,
      action: 'delete',
      changes: { note: 'Order deleted' }
    })

    await po.save()

    return { success: true }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

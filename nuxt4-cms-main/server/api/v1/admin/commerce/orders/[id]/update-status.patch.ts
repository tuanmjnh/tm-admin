import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, message: 'Missing Order ID' })

  const currentUser = event.context.user
  if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const body = await readBody(event)
  if (!body.status) throw createError({ statusCode: 400, message: 'Status is required' })

  try {
    let order
    const { status, warehouseId, imeiSelections } = body

    switch (status) {
      case 'processing':
        order = await commerceService.confirmOrder(id, currentUser.userId, warehouseId)
        break

      case 'shipped':
        if (!warehouseId) throw createError({ statusCode: 400, message: 'Warehouse ID is required for shipping' })

        order = await commerceService.shipOrder(id, currentUser.userId, warehouseId)
        break

      case 'completed':
        order = await commerceService.completeOrder(id, currentUser.userId)
        break

      case 'cancelled':
        order = await commerceService.cancelOrder(id, currentUser.userId, warehouseId)
        break

      default:
        throw new Error(`Unsupported status transition: ${status}`)
    }

    return { success: true, data: order }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 400, message: error.message })
  }
})

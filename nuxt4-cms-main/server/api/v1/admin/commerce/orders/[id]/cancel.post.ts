import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, message: 'Missing Order ID' })

  const currentUser = event.context.user
  if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

  const body = await readBody(event).catch(() => ({}))

  try {
    const order = await commerceService.cancelOrder(id, currentUser.userId, body.warehouseId)
    return { success: true, data: order }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 400, statusMessage: 'error.server', message: error.message })
  }
})

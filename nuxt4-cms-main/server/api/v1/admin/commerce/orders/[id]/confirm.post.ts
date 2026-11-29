import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) throw createError({ statusCode: 400, message: 'Missing Order ID' })

  const currentUser = event.context.user
  if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

  // Optional: body to specify warehouse
  const body = await readBody(event).catch(() => ({}))

  try {
    const order = await commerceService.confirmOrder(id, currentUser.userId, body.warehouseId)
    return { success: true, data: order }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

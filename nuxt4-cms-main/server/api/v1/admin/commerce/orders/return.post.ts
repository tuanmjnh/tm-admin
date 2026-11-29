import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const user = event.context.user

  if (!user) throw createError({ statusCode: 401, message: 'Unauthorized' })

  try {
    const { orderId, items, action, warehouseId } = body
    const ip = getRequestIP(event, { xForwardedFor: true }) || null

    const result = await commerceService.returnOrder(orderId, items, action, user.userId, warehouseId, ip)

    return {
      success: true,
      data: result
    }
  } catch (error: any) {
    throw createError({ statusCode: 400, message: error.message })
  }
})

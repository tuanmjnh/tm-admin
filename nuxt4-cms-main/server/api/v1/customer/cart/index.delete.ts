import { Cart } from '~~/server/models/Cart'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    const sessionId = getHeader(event, 'x-session-id') || getQuery(event).sessionId

    let filter: any = {}
    if (user) {
      filter.userId = user.userId
    } else if (sessionId) {
      filter.sessionId = sessionId
    } else {
      throw createError({ statusCode: 400, message: 'Session ID required' })
    }

    await Cart.findOneAndDelete(filter)

    return { success: true, message: 'Cart cleared' }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

import { Cart } from '~~/server/models/Cart'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user

    // If authenticated, find by userId
    // If guest, find by sessionId (passed in header or query?)
    // For now, let's assume we use a 'x-session-id' header or query param for guests
    const sessionId = getHeader(event, 'x-session-id') || getQuery(event).sessionId

    let filter: any = {}
    if (user) {
      filter.userId = user.userId
    } else if (sessionId) {
      filter.sessionId = sessionId
    } else {
      return { items: [] } // No cart context
    }

    let cart = await Cart.findOne(filter).populate('items.itemId', 'title slug basePrice salePrice thumbnail')

    // Logic to merge guest cart to user cart if just logged in? (Advanced feature, skip for now)

    if (!cart) {
      return { items: [] }
    }

    return cart
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

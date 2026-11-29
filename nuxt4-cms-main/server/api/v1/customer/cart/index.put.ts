import { Cart } from '~~/server/models/Cart'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    const body = await readBody(event)
    const sessionId = getHeader(event, 'x-session-id') || body.sessionId

    // Body: { itemId, variantId, quantity }
    // If quantity is 0, remove item.
    if (!body.itemId) {
      throw createError({ statusCode: 400, message: 'Missing itemId' })
    }

    let filter: any = {}
    if (user) {
      filter.userId = user.userId
    } else if (sessionId) {
      filter.sessionId = sessionId
    } else {
      throw createError({ statusCode: 400, message: 'Session ID required for guest' })
    }

    let cart = await Cart.findOne(filter)
    if (!cart) return { success: true, message: 'Cart empty' }

    if (body.quantity <= 0) {
      // Remove item
      cart.items = cart.items.filter((item: any) =>
        !(item.itemId.toString() === body.itemId &&
          (item.variantId?.toString() === body.variantId || (!item.variantId && !body.variantId)))
      )
    } else {
      // Update quantity
      const existingItem = cart.items.find((item: any) =>
        item.itemId.toString() === body.itemId &&
        (item.variantId?.toString() === body.variantId || (!item.variantId && !body.variantId))
      )

      if (existingItem) {
        existingItem.quantity = body.quantity
        existingItem.updatedAt = Date.now()
      }
    }

    cart.updatedAt = Date.now()
    await cart.save()

    return cart
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

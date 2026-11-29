import { Cart } from '~~/server/models/Cart'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    const body = await readBody(event)
    const sessionId = getHeader(event, 'x-session-id') || body.sessionId

    // Body: { itemId, variantId, quantity }
    if (!body.itemId || !body.quantity) {
      throw createError({ statusCode: 400, message: 'Missing itemId or quantity' })
    }

    let filter: any = {}
    if (user) {
      filter.userId = user.userId
    } else if (sessionId) {
      filter.sessionId = sessionId
    } else {
      // Must have session if not user
      throw createError({ statusCode: 400, message: 'Session ID required for guest' })
    }

    let cart = await Cart.findOne(filter)

    if (!cart) {
      // Create new cart
      cart = await Cart.create({
        ...filter,
        items: [{
          itemId: body.itemId,
          variantId: body.variantId,
          quantity: body.quantity,
          updatedAt: Date.now()
        }]
      })
    } else {
      // Update existing cart
      const existingItemIndex = cart.items.findIndex((item: any) =>
        item.itemId.toString() === body.itemId &&
        (item.variantId?.toString() === body.variantId || (!item.variantId && !body.variantId))
      )

      if (existingItemIndex > -1) {
        // Increment or set? Usually 'add to cart' increments.
        cart.items[existingItemIndex].quantity += body.quantity
        cart.items[existingItemIndex].updatedAt = Date.now()
      } else {
        cart.items.push({
          itemId: body.itemId,
          variantId: body.variantId,
          quantity: body.quantity,
          updatedAt: Date.now()
        })
      }
      cart.updatedAt = Date.now()
      await cart.save()
    }

    return cart
  } catch (error: any) {
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

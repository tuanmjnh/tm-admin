import { Cart } from '~~/server/models/Cart'
import { commerceService } from '~~/server/services/commerce.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    // Require Login for now. Guest checkout logic can be added later if needed.
    if (!user || !user.customerId) {
      throw createError({ statusCode: 401, message: 'Unauthorized: Login required to place order' })
    }

    const body = await readBody(event)

    // 1. Get Cart
    const cart = await Cart.findOne({ userId: user.userId })
    if (!cart || !cart.items || cart.items.length === 0) {
      throw createError({ statusCode: 400, message: 'Cart is empty' })
    }

    // 2. Prepare Order Data
    const orderItems = cart.items.map((item: any) => ({
      productId: item.productId.toString(),
      variantId: item.variantId?.toString(),
      quantity: item.quantity
    }))

    // 3. Create Order via Service (Atomic Reserve)
    const order = await commerceService.createOrder({
      customerId: user.customerId,
      userId: user.userId,
      items: orderItems,
      shippingAddress: body.shippingAddress || {},
      note: body.note,
      channel: 'portal'
    } as any)

    // 4. Clear Cart
    await Cart.deleteOne({ _id: cart._id })

    return {
      success: true,
      orderId: order._id,
      message: 'Order placed successfully'
    }
  } catch (error: any) {
    throw createError({
      statusCode: error.statusCode || 500,
      message: error.message
    })
  }
})

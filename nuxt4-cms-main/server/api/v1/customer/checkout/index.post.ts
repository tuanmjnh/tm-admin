import { commerceService } from '~~/server/services/commerce.service'

/**
 * Client API: Checkout
 * Creates order for authenticated customer
 */
export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.customerId) {
      throw createError({ statusCode: 401, message: 'Unauthorized' })
    }

    const body = await readBody(event)
    const {
      items,
      customerInfo, // Phone/Name might be used for shipping info, but customer link is from Auth
      shippingAddress,
      paymentMethod = 'cod',
      shippingFee = 0,
      discountAmount = 0,
      note = '',
      bankAccount
    } = body

    if (!items || items.length === 0) {
      throw createError({ statusCode: 400, message: 'Items are required' })
    }

    // Prepare order data
    const orderData = {
      customerId: user.customerId, // Force customerId from Auth
      items: items.map((item: any) => ({
        itemId: item.productId || item.itemId,
        variantId: item.variantId,
        quantity: item.quantity
      })),
      shippingAddress: shippingAddress ? {
        fullName: shippingAddress.fullName || customerInfo?.fullName || user.profile?.fullName || 'Customer',
        phone: shippingAddress.phone || customerInfo?.phone || user.profile?.phone || '',
        street: shippingAddress.street || '',
        ward: shippingAddress.ward || '',
        district: shippingAddress.district || '',
        city: shippingAddress.city || '',
        country: shippingAddress.country || 'Vietnam'
      } : {
        fullName: customerInfo?.fullName || user.profile?.fullName || 'Customer',
        phone: customerInfo?.phone || user.profile?.phone || '',
        street: '',
        ward: '',
        district: '',
        city: '',
        country: 'Vietnam'
      },
      shippingFee,
      discountAmount,
      note,
      payment: {
        type: 'debt' as const,
        method: paymentMethod
      },
      channel: 'portal' as const,
      userId: user.userId
    }

    // Create order
    const order = await commerceService.createOrder(orderData)

    // Payment info
    let paymentInfo = null
    if (paymentMethod === 'banking') {
      paymentInfo = {
        method: 'banking',
        amount: order.totalAmount,
        bankAccount: bankAccount,
        transferContent: `DH${order._id}`
      }
    }

    return {
      success: true,
      data: {
        order,
        paymentInfo
      },
      message: 'Order created successfully'
    }
  } catch (error: any) {
    if (error.message?.includes('Insufficient stock')) {
      throw createError({ statusCode: 400, message: error.message })
    }
    throw createError({
      statusCode: 500,
      message: error.message || 'Failed to create order'
    })
  }
})

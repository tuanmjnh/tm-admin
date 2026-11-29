import { Order } from '~~/server/models/Order'
import { Shipment } from '~~/server/models/Shipment'
import { shippingService } from '~~/server/services/shipping.service'

export default defineEventHandler(async (event) => {
  const id = event.context.params?.id
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'error.missing_order_id',
      message: 'Missing Order ID'
    })
  }

  const user = event.context.user
  if (!user || !user.customerId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'error.unauthorized',
      message: 'Unauthorized'
    })
  }

  try {
    const order = await Order.findById(id).lean()
    if (!order) {
      throw createError({
        statusCode: 404,
        statusMessage: 'error.order_not_found',
        message: 'Order not found'
      })
    }

    if (order.customerId?.toString() !== user.customerId.toString()) {
      throw createError({
        statusCode: 403,
        statusMessage: 'error.access_denied',
        message: 'Access denied to this order'
      })
    }

    let shipment: any = null
    if (order.shippingInfo?.shipmentId) {
      shipment = await shippingService.syncShipmentTracking(order.shippingInfo.shipmentId.toString(), false)
    } else {
      shipment = await Shipment.findOne({ orderId: order._id }).lean()
    }

    return {
      success: true,
      data: {
        orderId: order._id,
        orderCode: order.code,
        shippingAddress: order.shippingAddress,
        shippingInfo: order.shippingInfo || {
          carrierCode: 'manual',
          carrierName: 'Tự giao hàng',
          trackingNumber: '',
          shipmentStatus: 'ready_to_pick',
          currentLocation: 'Kho'
        },
        shipment
      }
    }
  } catch (error: any) {
    throw createError({
      statusCode: error?.statusCode || 500,
      statusMessage: error?.statusMessage || 'error.server_error',
      message: error?.message || 'Failed to get tracking information'
    })
  }
})

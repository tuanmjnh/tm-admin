import { Order } from '~~/server/models/Order'
import { mongoService } from '~~/server/utils/mongo.helper'

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event)
    const filter: any = {}

    if (body.q) {
      const searchRegex = { $regex: body.q, $options: 'i' }
      filter.$or = [
        { code: searchRegex },
        { 'shippingAddress.fullName': searchRegex }
      ]
    }

    if (body.status) {
      filter.orderStatus = body.status
    }

    if (body.paymentStatus) {
      filter.paymentStatus = body.paymentStatus
    }

    if (body.customerId) {
      const { Customer } = await import('~~/server/models/Customer')
      const customer = await Customer.findOne({ userId: body.customerId }).select('_id')
      if (customer) {
        filter.customerId = customer._id
      } else {
        filter.customerId = body.customerId
      }
    }

    return await mongoService.getPaginationList({
      model: Order,
      query: filter,
      fields: body.fields || body.projection || '-history',
      sort: body.sort || '-createdAt',
      limit: body.limit || 10,
      cursor: body.cursor,
      populate: [
        {
          path: 'customerId',
          select: 'code userId loyaltyPoints addresses',
          populate: {
            path: 'userId',
            select: 'profile.fullName profile.avatar email username'
          }
        },
        {
          path: 'userId',
          select: 'username profile.fullName profile.avatar email'
        }
      ]
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

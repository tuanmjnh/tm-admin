import { PurchaseOrder } from '~~/server/models/PurchaseOrder'
import { PaymentTransaction } from '~~/server/models/PaymentTransaction'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')

    const order = await PurchaseOrder.findOne({ _id: id, isDeleted: false })
      .populate([
        { path: 'supplierId' },
        { path: 'warehouseId' },
        { path: 'createdBy', select: 'username email' },
        { path: 'items.itemId', select: 'title sku thumbnail' }
      ])
      .lean()

    if (!order) {
      throw createError({ statusCode: 404, message: 'Purchase Order not found' })
    }

    const transactions = await PaymentTransaction.find({
      referenceId: id,
      referenceModel: 'PurchaseOrder'
    }).sort({ createdAt: 1 }).lean()

    return {
      data: { ...order, transactions }
    }
  } catch (error: any) {
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

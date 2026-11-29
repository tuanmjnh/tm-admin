import mongoose from 'mongoose'
import { Payment } from '~~/server/models/Payment'
import { transactionService } from '~~/server/services/transaction.service'
import { generateCodeCounter } from '~~/server/utils/generateCodeCounter'
import { notificationService } from '~~/server/services/notification.service'

export const paymentService = {
  /**
   * Create Payment Link (Mock)
   * In a real app, this would call Momo/Stripe API
   */
  async createPaymentUrl(order: any, method: string) {
    // Mock URL generation
    const transactionId = `TRANS_${Date.now()}_${Math.random().toString(36).substring(7)}`

    // Create detailed Payment record
    const code = await generateCodeCounter('PMT', 'payments', 'YYMM')
    const payment = await Payment.create({
      code,
      orderId: order._id,
      customerId: order.customerId,
      method,
      amount: order.totalAmount,
      currency: order.currency || 'VND',
      content: order.content || `Payment for order #${order._id}`,
      status: 'pending',
      gatewayTransactionId: transactionId,
      gatewayResponse: { init: true },
      // Mock payment URL that would "callback" to our webhook
      paymentUrl: `https://payment-gateway-mock.com/pay/${transactionId}`,
      expiredAt: Date.now() + 15 * 60 * 1000 // 15 mins
    })

    return payment
  },

  /**
   * Process Webhook from Gateway
   */
  async processWebhook(data: any, signature: string) {
    // 1. Verify Signature (Mock)
    // if (!this.verifySignature(data, signature)) throw new Error('Invalid signature')

    const session = await mongoose.startSession()
    let result

    try {
      await session.withTransaction(async () => {
        // 2. Find Payment Record
        // Assuming data.orderReference is our gatewayTransactionId
        const gatewayTxId = data.gatewayTransactionId
        const payment = await Payment.findOne({ gatewayTransactionId: gatewayTxId }).session(session)

        if (!payment) throw new Error('Payment not found')
        if (payment.status === 'success') return // Already processed logic

        // 3. Update Payment Status
        const isSuccess = data.status === 'success' || data.resultCode === 0

        payment.status = isSuccess ? 'success' : 'failed'
        payment.gatewayResponse = data
        payment.paidAt = isSuccess ? Date.now() : undefined
        await payment.save({ session })

        if (!isSuccess && payment.customerId) {
          await notificationService.sendToCustomer(payment.customerId.toString(), {
            title: 'Payment Failed',
            message: `Payment of ${payment.amount} ${payment.currency} failed. Please check your payment method.`,
            type: 'payment',
            priority: 'high',
            actionUrl: `/finance/payments/${payment._id}`
          })
        }

        if (isSuccess) {
          // 4. Create Ledger Transaction automatically
          await transactionService.create({
            amount: payment.amount,
            type: 'in',
            category: 'sale',
            source: 'portal',
            method: payment.method as any,
            referenceId: payment.orderId,
            referenceModel: 'Order',
            referenceCode: `ORD-${payment.orderId.toString().slice(-6)}`,
            partnerId: payment.customerId,
            partnerType: 'Customer', // payment.customerId ? 'Customer' : 'Supplier',
            status: 'completed',
            note: payment.content || `Auto-payment via ${payment.method} (TID: ${payment.gatewayTransactionId})`,
            createdBy: payment.customerId // Or System User
          }, session)
        }

        result = payment
      })
    } finally {
      session.endSession()
    }

    return result
  },

  /**
   * Get List of Payment History
   */
  async getList(params: {
    page?: number
    limit?: number
    q?: string
    method?: string
    status?: string
    startDate?: number
    endDate?: number
  }) {
    const page = params.page || 1
    const limit = params.limit || 20
    const skip = (page - 1) * limit

    const filter: any = {}
    if (params.method) filter.method = params.method
    if (params.status) filter.status = params.status

    if (params.q) {
      const orConditions: any[] = [
        { code: { $regex: params.q, $options: 'i' } }
      ]

      if (mongoose.Types.ObjectId.isValid(params.q)) {
        orConditions.push({ orderId: params.q })
        orConditions.push({ customerId: params.q })
      }

      filter.$or = orConditions
    }
    if (params.startDate || params.endDate) {
      filter.createdAt = {}
      if (params.startDate) filter.createdAt.$gte = params.startDate
      if (params.endDate) filter.createdAt.$lte = params.endDate
    }

    const [data, total] = await Promise.all([
      Payment.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('customerId', 'name email phone')
        .populate('orderId', 'totalAmount status')
        .lean(),
      Payment.countDocuments(filter)
    ])

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit)
    }
  }
}

import type { PaymentGatewayMethod, PaymentGatewayStatus } from '../utils/constants'

declare global {
  namespace Models {

    interface Payment {
      _id: string
      orderId: mongoose.Types.ObjectId
      customerId?: mongoose.Types.ObjectId
      userId?: mongoose.Types.ObjectId
      method: PaymentGatewayMethod
      amount: number
      currency?: string
      content?: string
      status: PaymentGatewayStatus
      gatewayTransactionId?: string
      gatewayResponse?: Record<string, any>
      paymentUrl?: string
      ipAddress?: string
      paidAt?: number
      expiredAt?: number
      createdAt: number
      updatedAt: number
    }
  }
}

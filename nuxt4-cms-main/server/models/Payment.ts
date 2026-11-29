import mongoose from 'mongoose'
import { PAYMENT_GATEWAY_METHODS_ENUM, PAYMENT_GATEWAY_STATUSES_ENUM } from './Schemas'

export interface IPaymentDocument extends Omit<Models.Payment, '_id'>, mongoose.Document {
  code: string
}

const PaymentSchema = new mongoose.Schema<IPaymentDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  // 1. References
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'orders', required: true },
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'customers' }, // Should be kept for fast queries

  // 2. Payment Details
  method: {
    type: String,
    enum: PAYMENT_GATEWAY_METHODS_ENUM,
    required: true
  },
  amount: { type: Number, required: true },
  currency: { type: String, default: 'VND' },

  // Payment content sent to Gateway (e.g., "Payment for order #123")
  content: { type: String },

  // 3. Status Flow
  status: {
    type: String,
    enum: PAYMENT_GATEWAY_STATUSES_ENUM, // Added 'expired'
    default: 'pending'
  },

  // 4. Gateway Response Info (Important for Debug & UX)
  gatewayTransactionId: String, // Transaction ID on the Gateway side (e.g., Momo/Stripe)
  gatewayResponse: Object, // Full log
  paymentUrl: String, // Redirect link to payment page (for customer to pay again)
  ipAddress: String, // User IP (security)

  // 5. Timestamps
  paidAt: Number, // Time of successful payment
  expiredAt: Number // Time when payment link expires
}, { timestamps: { currentTime: () => Date.now() } })

// Indexing for fast search
PaymentSchema.index({ orderId: 1 })
PaymentSchema.index({ customerId: 1 })
PaymentSchema.index({ gatewayTransactionId: 1 }) // For fast lookup when Webhook is called

export const Payment: mongoose.Model<IPaymentDocument> = (mongoose.models.payments as mongoose.Model<IPaymentDocument>) || mongoose.model<IPaymentDocument>('payments', PaymentSchema)

import mongoose from 'mongoose'
import {
  PAYMENT_METHODS_ENUM,
  TRANSACTION_TYPES_ENUM,
  TRANSACTION_SOURCES_ENUM,
  PARTNER_TYPES_ENUM,
  REF_MODELS_ENUM,
  TRANSACTION_STATUSES_ENUM,
  BankAccountSchema
} from './Schemas'

export interface IPaymentTransaction extends Omit<Models.PaymentTransaction, '_id' | 'referenceId' | 'partnerId' | 'createdBy'>, mongoose.Document {
  referenceId?: mongoose.Types.ObjectId
  partnerId?: mongoose.Types.ObjectId
  createdBy?: mongoose.Types.ObjectId
}

const PaymentTransactionSchema = new mongoose.Schema<IPaymentTransaction>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  amount: { type: Number, required: true },
  // 1. Cash flow (Important for calculating Profit)
  type: { type: String, enum: TRANSACTION_TYPES_ENUM, required: true },

  // 2. Classification of business operations
  category: {
    type: String,
    required: true
  },

  // 3. Transaction origin
  source: {
    type: String,
    enum: TRANSACTION_SOURCES_ENUM, // POS: At the counter, portal: Web/App, import: Goods import
    default: 'admin'
  },

  // 4. Link to original documents (Order or Import Order)
  referenceId: { type: mongoose.Schema.Types.ObjectId, required: false },
  referenceModel: { type: String, enum: REF_MODELS_ENUM, required: false },
  referenceCode: { type: String }, // Human readable code (e.g. PO-1234)

  // 5. Debt Partners - IMPORTANT FOR DEBT MANAGEMENT
  partnerId: { type: mongoose.Schema.Types.ObjectId, required: false }, // Customer ID or Supplier ID
  partnerType: { type: String, enum: PARTNER_TYPES_ENUM, required: false },

  method: { type: String, enum: PAYMENT_METHODS_ENUM, default: 'cash' },
  status: { type: String, enum: TRANSACTION_STATUSES_ENUM, default: 'completed' },
  note: String,
  bankingDetails: BankAccountSchema,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'users' },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const PaymentTransaction: mongoose.Model<IPaymentTransaction> =
  (mongoose.models.payment_transactions as mongoose.Model<IPaymentTransaction>) || mongoose.model<IPaymentTransaction>('payment_transactions', PaymentTransactionSchema)

import mongoose from 'mongoose'
import { ChangeDataSchema, AddressSchema } from './Schemas'

export interface ICustomerDocument extends Omit<Models.Customer, '_id' | 'userId'>, mongoose.Document {
  userId: mongoose.Types.ObjectId | string
  code: string
}

const CustomerSchema = new mongoose.Schema<ICustomerDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true, unique: true },
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },

  // Addresses for E-commerce
  addresses: [AddressSchema],

  // CRM
  customerSegment: { type: mongoose.Schema.Types.ObjectId, ref: 'customer_segments' },
  loyaltyPoints: { type: Number, default: 0 },

  // Metrics
  metrics: {
    totalOrders: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    lastOrderAt: Number
  },
  note: { type: String },
  // Status
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Number, default: null },

  // History
  history: { type: [ChangeDataSchema], default: [] }

  // Timestamps
}, { timestamps: { currentTime: () => Date.now() } })

// Remove sensitive data from JSON output
CustomerSchema.methods.toJSON = function () {
  const obj = this.toObject()
  delete obj.__v
  if (obj.isDeleted === false) delete obj.deletedAt
  return obj
}

export const Customer: mongoose.Model<ICustomerDocument> = (mongoose.models.customers as mongoose.Model<ICustomerDocument>) || mongoose.model<ICustomerDocument>('customers', CustomerSchema)

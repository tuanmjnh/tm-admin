import mongoose from 'mongoose'
import {
  QUOTATION_STATUSES_ENUM,
  ChangeDataSchema
} from './Schemas'

export interface IQuotationDocument extends mongoose.Document {
  code: string
  version: number
  customerId: mongoose.Types.ObjectId
  userId: mongoose.Types.ObjectId
  assignedStaffId?: mongoose.Types.ObjectId | null
  channel: 'admin' | 'portal'
  status: string
  validUntil?: number | null
  warehouseId?: mongoose.Types.ObjectId | null
  convertedOrderId?: mongoose.Types.ObjectId | null
  items: Array<{
    _id?: any
    itemId: mongoose.Types.ObjectId
    variantId?: mongoose.Types.ObjectId | null
    supplierId?: mongoose.Types.ObjectId | null
    itemName: string
    sku?: string
    attributes?: Record<string, any>
    thumbnail?: string
    uom?: string
    importPrice: number
    basePrice: number
    quotedPrice: number
    requestedPrice?: number | null
    quantity: number
    note?: string
  }>
  itemsPrice: number
  discountAmount: number
  shippingFee: number
  totalAmount: number
  estimatedCost: number
  estimatedProfit: number
  shippingAddress: {
    fullName?: string
    phone?: string
    street?: string
    ward?: string
    district?: string
    city?: string
    country?: string
  }
  customerNote?: string
  adminNote?: string
  internalNote?: string
  isDeleted: boolean
  deletedAt?: number | null
  createdAt?: number
  updatedAt?: number
  history?: any[]
}

const QuotationItemSchema = new mongoose.Schema({
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items', required: true },
  variantId: { type: mongoose.Schema.Types.ObjectId, default: null },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'suppliers', default: null },

  itemName: { type: String, required: true },
  sku: { type: String, default: '' },
  attributes: { type: mongoose.Schema.Types.Mixed, default: {} },
  thumbnail: { type: String, default: '' },
  uom: { type: String, default: '' },

  importPrice: { type: Number, default: 0 },
  basePrice: { type: Number, default: 0 },
  quotedPrice: { type: Number, default: 0 },
  requestedPrice: { type: Number, default: null },
  quantity: { type: Number, required: true, min: 1, default: 1 },
  note: { type: String, default: '' }
}, { _id: true })

const QuotationSchema = new mongoose.Schema<IQuotationDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  version: {
    type: Number,
    default: 1
  },
  customerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'customers',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'users',
    required: true
  },
  assignedStaffId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'users',
    default: null
  },
  channel: {
    type: String,
    enum: ['admin', 'portal'],
    default: 'admin'
  },
  status: {
    type: String,
    enum: QUOTATION_STATUSES_ENUM,
    default: 'draft',
    index: true
  },
  validUntil: {
    type: Number,
    default: null
  },
  warehouseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'warehouses',
    default: null
  },
  convertedOrderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'orders',
    default: null
  },

  items: [QuotationItemSchema],

  itemsPrice: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  shippingFee: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  estimatedCost: { type: Number, default: 0 },
  estimatedProfit: { type: Number, default: 0 },

  shippingAddress: {
    fullName: { type: String, default: '' },
    phone: { type: String, default: '' },
    street: { type: String, default: '' },
    ward: { type: String, default: '' },
    district: { type: String, default: '' },
    city: { type: String, default: '' },
    country: { type: String, default: 'Vietnam' }
  },

  customerNote: { type: String, default: '' },
  adminNote: { type: String, default: '' },
  internalNote: { type: String, default: '' },

  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Number, default: null },
  history: [ChangeDataSchema]
}, {
  timestamps: { currentTime: () => Date.now() }
})

QuotationSchema.index({ customerId: 1, createdAt: -1 })
QuotationSchema.index({ status: 1, createdAt: -1 })
QuotationSchema.index({ isDeleted: 1, status: 1 })

export const Quotation: mongoose.Model<IQuotationDocument> =
  (mongoose.models.quotations as mongoose.Model<IQuotationDocument>) ||
  mongoose.model<IQuotationDocument>('quotations', QuotationSchema)

export default Quotation

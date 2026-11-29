import mongoose from 'mongoose'
import {
  ORDER_STATUSES_ENUM,
  PAYMENT_STATUSES_ENUM,
  PAYMENT_METHODS_ENUM,
  TRANSACTION_SOURCES_ENUM,
  ChangeDataSchema
} from './Schemas'

export interface IOrderDocument extends Omit<Models.Order, '_id' | 'warehouseId' | 'shippingInfo'>, mongoose.Document {
  code: string
  channel: 'admin' | 'portal' | 'pos'
  paidAmount?: number
  warehouseId?: mongoose.Types.ObjectId
  shippingInfo?: {
    shipmentId?: mongoose.Types.ObjectId | null
    carrierCode?: string
    carrierName?: string
    trackingNumber?: string
    shipmentStatus?: string
    currentLocation?: string
    shippingFeePaidToCarrier?: number
  }
}

const OrderSchema = new mongoose.Schema<IOrderDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true
  },
  // Identification
  customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'customers', required: false }, // The Customer (Receiver/Payer) - Optional for POS/Guest sales
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users' }, // Operator/Creator (Staff in Admin, Customer in Portal)
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses' },

  // Status Management
  orderStatus: {
    type: String,
    enum: ORDER_STATUSES_ENUM,
    default: 'pending'
  },

  // Shipping Information Snapshot
  shippingAddress: {
    fullName: String,
    phone: String,
    street: String,
    ward: String,
    district: String,
    city: String,
    country: String
  },

  // Purchased Items Snapshot
  items: [{
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items' },
    variantId: { type: mongoose.Schema.Types.ObjectId },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'suppliers' }, // Link to supplier for dashboard filtering

    // Hardcoded snapshot data to prevent future item changes affecting history
    itemName: String,
    sku: String,
    attributes: { type: mongoose.Schema.Types.Mixed }, // { color: "red", size: "L" }
    price: Number, // Price at moment of purchase
    quantity: Number,
    thumbnail: String
  }],

  // Calculations
  itemsPrice: { type: Number, default: 0 },
  shippingFee: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  totalAmount: { type: Number, required: true },

  currency: { type: String, default: 'VND' },

  // Payment Status Summary
  paymentStatus: {
    type: String,
    enum: PAYMENT_STATUSES_ENUM,
    default: 'unpaid'
  },
  paidAmount: { type: Number, default: 0 },
  paymentMethod: { type: String, enum: PAYMENT_METHODS_ENUM, default: 'cash' },

  channel: {
    type: String,
    enum: TRANSACTION_SOURCES_ENUM,
    default: 'admin'
  },

  bankingDetails: {
    bankName: String,
    number: String,
    owner: String,
    qrCode: Object
  },
  note: { type: String },
  shippingInfo: {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'shipments', default: null },
    carrierCode: { type: String, default: 'manual' },
    carrierName: { type: String, default: 'Tự giao hàng' },
    trackingNumber: { type: String, default: '' },
    shipmentStatus: { type: String, default: 'ready_to_pick' },
    currentLocation: { type: String, default: '' },
    shippingFeePaidToCarrier: { type: Number, default: 0 }
  },
  history: { type: [ChangeDataSchema], default: [] }, // Records Staff/System actions (By Staff ID)
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

// ============================================
// DATABASE INDEXES FOR PERFORMANCE
// ============================================

// 1. Customer & User Lookups
OrderSchema.index({ customerId: 1, createdAt: -1 }) // Customer order history
OrderSchema.index({ userId: 1 }) // Linked Buyer User

// 2. Status Filters (Most common queries)
OrderSchema.index({ orderStatus: 1, createdAt: -1 }) // Filter by order status
OrderSchema.index({ paymentStatus: 1, orderStatus: 1 }) // Payment + order status
OrderSchema.index({ orderStatus: 1, paymentStatus: 1, createdAt: -1 }) // Compound for dashboard

// 3. Date Range Queries
OrderSchema.index({ createdAt: -1 }) // Recent orders
OrderSchema.index({ updatedAt: -1 }) // Recently updated

// 4. Supplier Analytics
OrderSchema.index({ 'items.supplierId': 1, orderStatus: 1 }) // Orders by supplier

// 5. Item Analytics
OrderSchema.index({ 'items.itemId': 1 }) // Orders containing specific item

export const Order: mongoose.Model<IOrderDocument> = (mongoose.models.orders as mongoose.Model<IOrderDocument>) || mongoose.model<IOrderDocument>('orders', OrderSchema)

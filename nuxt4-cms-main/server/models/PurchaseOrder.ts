import mongoose from 'mongoose'
import {
  PURCHASE_ORDER_STATUSES_ENUM,
  PAYMENT_STATUSES_ENUM,
  PAYMENT_METHODS_ENUM,
  ChangeDataSchema,
  LocalizedString
} from './Schemas'

export interface IPurchaseOrderDocument extends Omit<Models.PurchaseOrder, '_id'>, mongoose.Document {
  code: string
  orderedTotalAmount?: number
  paidAmount?: number
  paymentMethod?: string
  bankingDetails?: {
    bankName?: string
    number?: string
    owner?: string
    qrCode?: any
  }
}

const PurchaseOrderSchema = new mongoose.Schema<IPurchaseOrderDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'suppliers' },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses' }, // Which warehouse should it be delivered to?

  items: [{
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items' },
    variantId: mongoose.Schema.Types.ObjectId,
    sku: String,
    title: LocalizedString,

    // Quantities
    quantity: Number, // Legacy/Ordered
    orderedQuantity: Number,
    processedQuantity: { type: Number, default: 0 }, // Track accumulated stock updates
    receivedQuantity: { type: Number, default: 0 },
    rejectedQuantity: { type: Number, default: 0 },

    purchasePrice: Number, // Cost of goods sold
    price: Number, // Alias

    note: String, // Reason for discrepancy
    imeiCodes: [String] // List of scanned IMEIs
  }],

  totalAmount: Number, // Actual payable (based on received quantity)
  orderedTotalAmount: Number, // Estimated (based on ordered quantity)
  status: {
    type: String,
    enum: PURCHASE_ORDER_STATUSES_ENUM,
    default: 'draft'
  },
  paymentStatus: {
    type: String,
    enum: PAYMENT_STATUSES_ENUM,
    default: 'unpaid'
  },
  paidAmount: { type: Number, default: 0 },
  paymentMethod: { type: String, enum: PAYMENT_METHODS_ENUM, default: 'cash' },
  bankingDetails: {
    bankName: String,
    number: String,
    owner: String,
    qrCode: Object
  },
  expectedDeliveryDate: Number,
  reconcileNote: String, // Overall notes during receiving/reconciliation
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'users' },

  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

// Indexes
PurchaseOrderSchema.index({ status: 1 })
PurchaseOrderSchema.index({ supplierId: 1 })
PurchaseOrderSchema.index({ warehouseId: 1 })
PurchaseOrderSchema.index({ createdAt: -1 })

export const PurchaseOrder: mongoose.Model<IPurchaseOrderDocument> = (mongoose.models.purchase_orders as mongoose.Model<IPurchaseOrderDocument>) || mongoose.model<IPurchaseOrderDocument>('purchase_orders', PurchaseOrderSchema)

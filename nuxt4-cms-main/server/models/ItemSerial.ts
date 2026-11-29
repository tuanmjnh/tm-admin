import mongoose from 'mongoose'

export interface IItemSerialDocument extends mongoose.Document {
  code: string
  itemId: mongoose.Types.ObjectId
  variantId?: mongoose.Types.ObjectId | null
  warehouseId: mongoose.Types.ObjectId
  status: string
  importPoId?: mongoose.Types.ObjectId | null
  soldOrderId?: mongoose.Types.ObjectId | null
  soldToCustomerId?: mongoose.Types.ObjectId | null
  importedAt?: number
  soldAt?: number | null
  warrantyEndAt?: number | null
  createdAt?: number
  updatedAt?: number
}

const ItemSerialSchema = new mongoose.Schema({
  // 1. Identification
  code: { type: String, required: true, unique: true, index: true, trim: true }, // IMEI/SN

  // 2. Ownership
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items', required: true, index: true },
  variantId: { type: mongoose.Schema.Types.ObjectId, index: true }, // If it's a specific variant

  // 3. Current Location
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses', required: true, index: true },

  // 4. Lifecycle Status
  status: {
    type: String,
    enum: [
      'available', // In stock, ready to sell
      'sold', // Sold to customer
      'transferring', // Between warehouses
      'defective', // Faulty, awaiting processing
      'returned' // Returned by customer
    ],
    default: 'available',
    index: true
  },

  // 5. Traceability
  importPoId: { type: mongoose.Schema.Types.ObjectId, ref: 'purchase_orders' }, // Which PO brought this in?
  soldOrderId: { type: mongoose.Schema.Types.ObjectId, ref: 'orders' }, // Which order sold this?
  soldToCustomerId: { type: mongoose.Schema.Types.ObjectId, ref: 'customers' }, // Who bought it?

  // 6. Timeline
  importedAt: { type: Number, default: () => Date.now() },
  soldAt: { type: Number }, // Activation date
  warrantyEndAt: { type: Number } // Expiry date
}, {
  timestamps: { currentTime: () => Date.now() }
})

// Indexes for common queries
ItemSerialSchema.index({ itemId: 1, status: 1 })
ItemSerialSchema.index({ warehouseId: 1, status: 1 })
ItemSerialSchema.index({ code: 'text' }) // For global search

export const ItemSerial: mongoose.Model<IItemSerialDocument> = (mongoose.models.item_serials as mongoose.Model<IItemSerialDocument>) || mongoose.model<IItemSerialDocument>('item_serials', ItemSerialSchema)

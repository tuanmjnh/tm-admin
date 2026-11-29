import mongoose from 'mongoose'
import { INVENTORY_TRANSACTION_TYPES_ENUM, INVENTORY_REF_MODELS_ENUM } from './Schemas'

export interface IInventoryTransactionDocument extends Omit<Models.InventoryTransaction, '_id' | 'inventoryId' | 'itemId' | 'variantId' | 'warehouseId' | 'referenceId' | 'performerId'>, mongoose.Document {
  code: string
  inventoryId: mongoose.Types.ObjectId
  itemId: mongoose.Types.ObjectId
  variantId?: mongoose.Types.ObjectId | null
  warehouseId: mongoose.Types.ObjectId
  referenceId?: mongoose.Types.ObjectId | null
  performerId?: mongoose.Types.ObjectId | string
}

const InventoryTransactionSchema = new mongoose.Schema<IInventoryTransactionDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
    index: true
  },
  // 1. Identification
  inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'inventories', required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items', required: true },
  variantId: { type: mongoose.Schema.Types.ObjectId },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses', required: true },

  // 2. Type classification (Flow In/Out)
  type: {
    type: String,
    enum: INVENTORY_TRANSACTION_TYPES_ENUM,
    required: true,
    index: true
  },

  // 3. Quantity & Values
  quantityChange: { type: Number, required: true }, // Positive or Negative
  previousQuantity: { type: Number, required: true },
  newQuantity: { type: Number, required: true },

  unitCost: { type: Number, default: 0 }, // Value at this point in time
  totalValue: { type: Number, default: 0 }, // quantityChange * unitCost

  // 4. Traceability
  imeiCodes: [{ type: String }], // List of IMEIs in this transaction

  // 5. Reference
  referenceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  referenceCode: { type: String },
  referenceModel: {
    type: String,
    enum: INVENTORY_REF_MODELS_ENUM,
    required: true
  },

  reason: String,
  performerId: { type: mongoose.Schema.Types.ObjectId, ref: 'users' },

  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

// ----------------------------------------------------------------
// TRIGGERS are removed because they cause Write Conflicts in Mongo Transactions
// Synchronization is now handled explicitly by the Inventory Service with Session support.
// ----------------------------------------------------------------

// Optimized Indexes for Reports
InventoryTransactionSchema.index({ warehouseId: 1, itemId: 1, createdAt: -1 }) // Stock Card
InventoryTransactionSchema.index({ type: 1, createdAt: -1 }) // In/Out Reports

export const InventoryTransaction: mongoose.Model<IInventoryTransactionDocument> = (mongoose.models.inventory_transactions as mongoose.Model<IInventoryTransactionDocument>) || mongoose.model<IInventoryTransactionDocument>('inventory_transactions', InventoryTransactionSchema)

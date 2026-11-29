import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IInventoryDocument extends Omit<Models.Inventory, '_id'>, mongoose.Document { }

const InventorySchema = new mongoose.Schema<IInventoryDocument>({
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'items', required: true },
  variantId: { type: mongoose.Schema.Types.ObjectId }, // Can be null for simple items, or required based on logic. User said required.
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses', required: true },

  sku: String, // Denormalized for search

  quantityOnHand: { type: Number, default: 0 },
  quantityReserved: { type: Number, default: 0 },

  binLocation: String,

  // Optional: Low stock threshold for alerts
  lowStockThreshold: { type: Number, default: 0 },

  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

// ============================================
// DATABASE INDEXES FOR PERFORMANCE
// ============================================

// 1. Unique Compound Index (Item + Variant + Warehouse)
InventorySchema.index({ itemId: 1, variantId: 1, warehouseId: 1 }, { unique: true })

// 2. SKU Lookup
InventorySchema.index({ sku: 1 }) // Quick SKU search

// 3. Item & Warehouse Queries
InventorySchema.index({ itemId: 1, warehouseId: 1 }) // Stock by item per warehouse
InventorySchema.index({ warehouseId: 1, quantityOnHand: 1 }) // Warehouse inventory levels

// 4. Stock Alerts & Management
InventorySchema.index({ quantityOnHand: 1, lowStockThreshold: 1 }) // Low stock alerts
InventorySchema.index({ quantityReserved: 1 }) // Reserved stock tracking

// 5. Variant Inventory
InventorySchema.index({ variantId: 1, warehouseId: 1 }, { sparse: true }) // Variant stock by warehouse

export const Inventory: mongoose.Model<IInventoryDocument> = (mongoose.models.inventories as mongoose.Model<IInventoryDocument>) || mongoose.model<IInventoryDocument>('inventories', InventorySchema)

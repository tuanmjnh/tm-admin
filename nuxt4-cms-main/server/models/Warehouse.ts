import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IWarehouseDocument extends Omit<Models.Warehouse, '_id'>, mongoose.Document { }

const WarehouseSchema = new mongoose.Schema<IWarehouseDocument>({
  title: { type: String, required: true },
  code: { type: String, unique: true, required: true, uppercase: true },
  address: String,
  // manager: String,
  avatar: { type: Object, default: null },
  phone: String,
  status: { type: String, default: 'active', enum: ['active', 'inactive'] },
  // Optional extras matching existing fields or good practice
  description: String,
  sort: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

export const Warehouse: mongoose.Model<IWarehouseDocument> = (mongoose.models.warehouses as mongoose.Model<IWarehouseDocument>) || mongoose.model<IWarehouseDocument>('warehouses', WarehouseSchema)

import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface ISupplierDocument extends Omit<Models.Supplier, '_id'>, mongoose.Document { }

const SupplierSchema = new mongoose.Schema<ISupplierDocument>({
  title: { type: String, required: true },
  code: { type: String, index: true },
  // contactPerson: String,
  phone: String,
  email: String,
  address: String,
  description: String,
  avatar: { type: mongoose.Schema.Types.Mixed, default: null },
  rating: { type: Number, default: 0, min: 0, max: 5 },
  status: { type: String, default: 'active', enum: ['active', 'inactive'] },
  itemsSupplied: [{ type: mongoose.Schema.Types.ObjectId, ref: 'items' }],
  sort: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

export const Supplier: mongoose.Model<ISupplierDocument> = (mongoose.models.suppliers as mongoose.Model<ISupplierDocument>) || mongoose.model<ISupplierDocument>('suppliers', SupplierSchema)

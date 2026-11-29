import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IRoleDocument extends mongoose.Document {
  code: string
  title: string
  description?: string
  color?: string
  icon?: string
  allowedRoutes?: mongoose.Types.ObjectId[]
  types?: string[]
  isDefault?: boolean
  sort?: number
  isDeleted?: boolean
  deletedAt?: number | null
  createdAt?: number
  updatedAt?: number
  history?: any[]
}

const RoleSchema = new mongoose.Schema<IRoleDocument>({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  color: { type: String, default: '#3b82f6' },
  icon: { type: String, default: 'i-lucide-shield' },
  allowedRoutes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'system_routes' }],
  types: { type: [String], default: [], index: true },
  isDefault: { type: Boolean, default: false },
  sort: { type: Number, default: 0 },
  history: { type: [ChangeDataSchema], default: [] },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Number, default: null },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

RoleSchema.index({ title: 'text', description: 'text' })

export const Role: mongoose.Model<IRoleDocument> = (mongoose.models.roles as mongoose.Model<IRoleDocument>) || mongoose.model<IRoleDocument>('roles', RoleSchema)

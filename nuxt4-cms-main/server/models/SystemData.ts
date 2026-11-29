import mongoose from 'mongoose'
import { LocalizedString, ChangeDataSchema } from './Schemas'

export interface ISystemDataDocument extends Omit<Models.SystemData, '_id'>, mongoose.Document { }

const SystemDataSchema = new mongoose.Schema<ISystemDataDocument>({
  title: LocalizedString,
  code: { type: String, required: true, trim: true },
  type: { type: String, required: true, index: true, trim: true }, // e.g., 'unit', 'social', 'position'
  group: { type: String, default: 'general', index: true },
  description: LocalizedString,
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  image: { type: mongoose.Schema.Types.Mixed, default: null },
  sort: { type: Number, default: 0 },
  history: { type: [ChangeDataSchema], default: [] },
  isDeleted: { type: Boolean, default: false, index: true },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

// Ensure code is unique within a type
SystemDataSchema.index({ type: 1, code: 1 }, { unique: true })
// SystemDataSchema.index({ title: 'text', desc: 'text' })
export const SystemData: mongoose.Model<ISystemDataDocument> = (mongoose.models.system_datas as mongoose.Model<ISystemDataDocument>) || mongoose.model<ISystemDataDocument>('system_datas', SystemDataSchema)

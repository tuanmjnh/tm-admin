import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface ISystemConfigDocument extends Omit<Models.SystemConfig, '_id'>, mongoose.Document { }

const systemConfigSchema = new mongoose.Schema<ISystemConfigDocument>({
  key: { type: String, required: true, unique: true, index: true },
  value: { type: mongoose.Schema.Types.Mixed, required: true },
  type: { type: String, enum: ['string', 'number', 'boolean', 'json', 'image'], default: 'string' },
  inputType: { type: String, enum: ['text', 'password', 'textarea', 'number', 'switch', 'json', 'image'], default: 'text' },
  isPublic: { type: Boolean, default: false },
  description: { type: String, default: '' },
  group: { type: String, default: 'general' },
  subGroup: { type: String, default: '' },
  options: { type: [Object], default: [] },
  sort: { type: Number, default: 0 },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const SystemConfig: mongoose.Model<ISystemConfigDocument> = (mongoose.models.system_configs as mongoose.Model<ISystemConfigDocument>) || mongoose.model<ISystemConfigDocument>('system_configs', systemConfigSchema)

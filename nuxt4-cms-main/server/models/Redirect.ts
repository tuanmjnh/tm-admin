import mongoose from 'mongoose'

const RedirectSchema = new mongoose.Schema({
  tenantId: { type: String, default: 'default' },
  oldPath: { type: String, required: true },
  newPath: { type: String, required: true },
  statusCode: { type: Number, default: 301 },
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Number, default: () => Date.now() },
  updatedAt: { type: Number, default: () => Date.now() }
}, { timestamps: { currentTime: () => Date.now() } })

RedirectSchema.index({ tenantId: 1, oldPath: 1 }, { unique: true })

export interface IRedirectDocument extends mongoose.Document {
  tenantId: string
  oldPath: string
  newPath: string
  statusCode: number
  isDeleted: boolean
  createdAt: number
  updatedAt: number
}

export const Redirect: mongoose.Model<IRedirectDocument> = (mongoose.models.redirects as mongoose.Model<IRedirectDocument>) || mongoose.model<IRedirectDocument>('redirects', RedirectSchema)

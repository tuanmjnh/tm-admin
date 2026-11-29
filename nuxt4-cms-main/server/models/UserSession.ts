import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IUserSessionDocument extends mongoose.Document {
  user: mongoose.Types.ObjectId | string
  refreshToken: string
  deviceId: string
  deviceType?: 'pc' | 'mobile' | 'tablet' | 'web'
  userAgent?: string
  ip?: string
  lastActiveAt?: number
  expiresAt: number
  isActive: boolean
  revokedAt?: number
  createdAt?: number
  updatedAt?: number
  history?: any[]
}

const UserSessionSchema = new mongoose.Schema<IUserSessionDocument>({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true },
  refreshToken: { type: String, required: true, index: true },
  deviceId: { type: String, required: true, index: true },
  deviceType: { type: String, enum: ['pc', 'mobile', 'tablet', 'web'], default: 'web' },
  userAgent: String,
  ip: String,
  lastActiveAt: { type: Number, default: Date.now },
  expiresAt: { type: Number, required: true, index: { expires: 0 } }, // Auto-delete when expired
  history: { type: [ChangeDataSchema], default: [] },
  isActive: { type: Boolean, default: true, index: true },
  revokedAt: { type: Number },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const UserSession: mongoose.Model<IUserSessionDocument> =
  (mongoose.models.user_sessions as mongoose.Model<IUserSessionDocument>) || mongoose.model<IUserSessionDocument>('user_sessions', UserSessionSchema)

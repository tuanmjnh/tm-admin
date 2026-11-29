import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IMediaDocument extends Omit<Models.Media, '_id'>, mongoose.Document { }
const MediaSchema = new mongoose.Schema<IMediaDocument>({
  filename: { type: String, required: true },
  path: { type: String, required: true },
  mimetype: { type: String, required: true },
  size: { type: Number, required: true }, // Bytes
  type: { type: String, enum: ['image', 'video', 'document', 'other'], default: 'other' },
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true },
  metadata: { width: Number, height: Number, duration: Number },
  isPublic: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

MediaSchema.index({ filename: 'text', type: 1 })

export const Media: mongoose.Model<IMediaDocument> = (mongoose.models.medias as mongoose.Model<IMediaDocument>) || mongoose.model<IMediaDocument>('medias', MediaSchema)

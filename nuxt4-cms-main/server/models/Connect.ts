import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IConnectDocument extends Omit<Models.Connect, '_id'>, mongoose.Document { }

const ConnectSchema = new mongoose.Schema<IConnectDocument>({
  key: { type: String, required: true, unique: true, index: true },
  provider: { type: String, required: true, index: true },
  code: { type: String },
  title: { type: String, required: true },
  clientID: { type: String, default: null },
  credentials: { type: Object, default: null },
  authUri: { type: String },
  redirectUris: [{ type: String }],
  profile: { type: Object, default: null },
  config: { type: Object, default: null },
  sort: { type: Number, default: 0 },
  isConnected: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const Connect: mongoose.Model<IConnectDocument> = (mongoose.models.connects as mongoose.Model<IConnectDocument>) || mongoose.model<IConnectDocument>('connects', ConnectSchema)

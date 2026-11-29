import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface ISystemRouteDocument extends Omit<Models.SystemRoute, '_id'>, mongoose.Document { }

const SystemRouteSchema = new mongoose.Schema<ISystemRouteDocument>({
  path: { type: String, required: true, trim: true },
  name: { type: String, required: true, trim: true, unique: true },
  label: { type: String, trim: true },
  icon: { type: String, trim: true },
  permissions: [{ type: String, trim: true }],
  sort: { type: Number, default: 0 },
  isVisible: { type: Boolean, default: true },
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'system_routes' },
  history: { type: [ChangeDataSchema], default: [] },
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

export const SystemRoute: mongoose.Model<ISystemRouteDocument> =
  (mongoose.models.system_routes as mongoose.Model<ISystemRouteDocument>) || mongoose.model<ISystemRouteDocument>('system_routes', SystemRouteSchema)

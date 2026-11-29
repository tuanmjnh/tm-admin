import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface ICustomerSegmentDocument extends Omit<Models.CustomerSegment, '_id'>, mongoose.Document { }

const CustomerSegmentSchema = new mongoose.Schema<ICustomerSegmentDocument>({
  title: { type: String, required: true },
  code: { type: String, unique: true, required: true, uppercase: true },
  description: String,

  defaultDiscountPercent: { type: Number, default: 0 },
  freeShipping: { type: Boolean, default: false },

  thumbnail: { type: Object, default: null },
  gallery: [{ type: Object, default: null }],

  autoJoinCriteria: { minSpent: { type: Number, default: 0 }, minOrders: { type: Number, default: 0 } },
  sort: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

export const CustomerSegment: mongoose.Model<ICustomerSegmentDocument> = (mongoose.models.customer_segments as mongoose.Model<ICustomerSegmentDocument>) || mongoose.model<ICustomerSegmentDocument>('customer_segments', CustomerSegmentSchema)

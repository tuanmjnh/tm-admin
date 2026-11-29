import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface IStaffProfileDocument extends Omit<Models.StaffProfile, '_id' | 'userId'>, mongoose.Document {
  userId: mongoose.Types.ObjectId
}

const StaffProfileSchema = new mongoose.Schema<IStaffProfileDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true, unique: true },
  positionCode: { type: String, required: true, index: true }, // director, manager, staff
  jobDescription: { type: String },
  workStatus: {
    type: String,
    enum: ['probation', 'official', 'resigned'],
    default: 'probation',
    index: true
  },

  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Number, default: null },
  history: { type: [ChangeDataSchema], default: [] }
}, { timestamps: { currentTime: () => Date.now() } })

export const StaffProfile: mongoose.Model<IStaffProfileDocument> = (mongoose.models.staff_profiles as mongoose.Model<IStaffProfileDocument>) || mongoose.model<IStaffProfileDocument>('staff_profiles', StaffProfileSchema)

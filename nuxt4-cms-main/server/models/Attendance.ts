import mongoose from 'mongoose'

export interface IAttendanceDocument extends Omit<Models.Attendance, '_id' | 'userId' | 'warehouseId'>, mongoose.Document {
  userId: mongoose.Types.ObjectId
  warehouseId?: mongoose.Types.ObjectId
}

const AttendanceSchema = new mongoose.Schema<IAttendanceDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true },
  date: { type: String, required: true, index: true }, // YYYY-MM-DD
  checkIn: { type: Number },
  checkOut: { type: Number },
  status: {
    type: String,
    enum: ['present', 'late', 'leave'],
    default: 'present',
    index: true
  },
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses', index: true }
}, { timestamps: { currentTime: () => Date.now() } })

// Index for quick lookup of user attendance on specific dates
AttendanceSchema.index({ userId: 1, date: 1 }, { unique: true })

export const Attendance: mongoose.Model<IAttendanceDocument> = (mongoose.models.attendances as mongoose.Model<IAttendanceDocument>) || mongoose.model<IAttendanceDocument>('attendances', AttendanceSchema)

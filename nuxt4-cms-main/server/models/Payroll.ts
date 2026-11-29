import mongoose from 'mongoose'

export interface IPayrollDocument extends Omit<Models.Payroll, '_id' | 'userId'>, mongoose.Document {
  userId: mongoose.Types.ObjectId
}

const PayrollSchema = new mongoose.Schema<IPayrollDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true },
  month: { type: Number, required: true },
  year: { type: Number, required: true },
  totalWorkDays: { type: Number, default: 0 },
  calculatedSalary: { type: Number, required: true },
  status: {
    type: String,
    enum: ['pending', 'paid'],
    default: 'pending',
    index: true
  }
}, { timestamps: { currentTime: () => Date.now() } })

// Combined index to prevent duplicate payrolls for same user/month/year
PayrollSchema.index({ userId: 1, month: 1, year: 1 }, { unique: true })

export const Payroll: mongoose.Model<IPayrollDocument> = (mongoose.models.payrolls as mongoose.Model<IPayrollDocument>) || mongoose.model<IPayrollDocument>('payrolls', PayrollSchema)

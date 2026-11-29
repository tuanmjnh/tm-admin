import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'

export interface ISalaryConfigDocument extends Omit<Models.SalaryConfig, '_id' | 'userId'>, mongoose.Document {
  userId: mongoose.Types.ObjectId
}

const SalaryConfigSchema = new mongoose.Schema<ISalaryConfigDocument>({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true, unique: true },
  baseSalary: { type: Number, default: 0 },
  allowances: [{
    title: { type: String, required: true },
    amount: { type: Number, required: true }
  }],
  effectiveDate: { type: Number, required: true },

  history: { type: [ChangeDataSchema], default: [] }
}, { timestamps: { currentTime: () => Date.now() } })

export const SalaryConfig: mongoose.Model<ISalaryConfigDocument> = (mongoose.models.salary_configs as mongoose.Model<ISalaryConfigDocument>) || mongoose.model<ISalaryConfigDocument>('salary_configs', SalaryConfigSchema)

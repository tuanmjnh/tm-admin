// server/models/Counter.ts
import mongoose from 'mongoose'

export interface ICounter {
  counterName: string
  seq: number
  period?: string
}

const CounterSchema = new mongoose.Schema<ICounter>({
  counterName: { type: String, required: true, unique: true },
  seq: { type: Number, default: 0 },
  period: { type: String }
})

export const Counter: mongoose.Model<ICounter> = (mongoose.models.counters as mongoose.Model<ICounter>) || mongoose.model<ICounter>('counters', CounterSchema)

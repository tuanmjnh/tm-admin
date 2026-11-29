import mongoose from 'mongoose'

export interface IHistoryDocument extends Omit<Models.History, '_id' | 'docId' | 'by'>, mongoose.Document {
  docId: mongoose.Types.ObjectId | string
  by: {
    _id: mongoose.Types.ObjectId | string
    name?: string
    username?: string
    avatar?: string
  }
}

export const HistorySchema = new mongoose.Schema<IHistoryDocument>({
  docId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  modelName: { type: String, required: true, index: true },
  ip: { type: String },
  by: {
    _id: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: String,
    username: String,
    avatar: String
  },
  at: { type: Number, required: true, index: true },
  action: { type: String, required: true, index: true },
  changes: { type: mongoose.Schema.Types.Mixed }
}, { timestamps: { currentTime: () => Date.now() } })

// Index for querying history of a specific document
HistorySchema.index({ docId: 1, modelName: 1, at: -1 })
HistorySchema.index({ 'by._id': 1 })

export const History: mongoose.Model<IHistoryDocument> =
  (mongoose.models.histories as mongoose.Model<IHistoryDocument>) || mongoose.model<IHistoryDocument>('histories', HistorySchema)

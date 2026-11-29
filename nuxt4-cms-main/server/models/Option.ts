import mongoose from 'mongoose'
import { ChangeDataSchema } from './Schemas'
import { toSlug } from '../../shared/utils/helper'

export interface IOptionDocument extends Omit<Models.Option, '_id'>, mongoose.Document { }

const OptionSchema = new mongoose.Schema<IOptionDocument>({
  title: { type: String, required: true, trim: true },
  code: { type: String, required: true, unique: true, index: true },
  ui_type: {
    type: String,
    enum: ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'],
    default: 'text'
  },
  values: [{
    label: { type: String, required: true },
    value: { type: String, required: true },
    meta: { type: String }
  }],
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

OptionSchema.index({ title: 'text', values: 'text' })
// Auto-generate code from title if not provided
OptionSchema.pre('validate', async function () {
  const doc = this as any
  if (!doc.code && doc.title) doc.code = toSlug(doc.title)
})

export const Option: mongoose.Model<IOptionDocument> =
  (mongoose.models.options as mongoose.Model<IOptionDocument>) || mongoose.model<IOptionDocument>('options', OptionSchema)

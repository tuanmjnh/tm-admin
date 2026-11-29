import mongoose from 'mongoose'
import { toSlug } from '~~/shared/utils/helper'
// Helper function to convert name to slug
import { ChangeDataSchema } from './Schemas'

export interface IKeywordsDocument extends Omit<Models.Keywords, '_id'>, mongoose.Document { }
const KeywordsSchema = new mongoose.Schema<IKeywordsDocument>({
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, lowercase: true, trim: true },
  type: { type: String, enum: ['tag', 'keyword', 'hashtag'], default: 'tag', required: true },
  // Scope defines where this tag should be suggested
  scope: { type: String, enum: ['item', 'content', 'share'], default: 'share', required: true, index: true },
  description: { type: String, trim: true },
  color: { type: String, default: '#3B82F6' },

  // Usage count (for sorting popular tags)
  count: { type: Number, default: 0 },
  history: { type: [ChangeDataSchema], default: [] },
  isDeleted: { type: Boolean, default: false },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null }
}, { timestamps: { currentTime: () => Date.now() } })

// Indexes for fast filtering and searching
KeywordsSchema.index({ slug: 1, type: 1 }, { unique: true })
KeywordsSchema.index({ type: 1, scope: 1 })
KeywordsSchema.index({ title: 'text', slug: 'text' })

// Middleware: Auto-generate slug
KeywordsSchema.pre('validate', async function () {
  const doc = this as any
  if (!doc.slug && doc.title) doc.slug = toSlug(doc.title)
})

export const Keywords: mongoose.Model<IKeywordsDocument> = (mongoose.models.keywords as mongoose.Model<IKeywordsDocument>) || mongoose.model<IKeywordsDocument>('keywords', KeywordsSchema)

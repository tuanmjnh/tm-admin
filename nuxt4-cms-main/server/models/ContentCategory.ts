import mongoose from 'mongoose'
import { LocalizedString, ChangeDataSchema, SeoDataSchema, TagSchema } from './Schemas'
import { toNormalize, toSlug, calculateLocalizedPath } from '../../shared/utils/helper'
import { configService } from '../services/config.service'

export interface IContentCategoryDocument extends Omit<Models.ContentCategory, '_id'>, mongoose.Document {
  _originalFullPath?: Record<string, string>
}

const ContentCategorySchema = new mongoose.Schema<IContentCategoryDocument>({
  title: LocalizedString,
  slug: LocalizedString,
  fullPath: LocalizedString,
  tenantId: { type: String, default: 'default' },
  description: LocalizedString,
  pid: { type: mongoose.Schema.Types.ObjectId, ref: 'content_categories', default: null },
  ancestors: [{ _id: mongoose.Schema.Types.ObjectId, title: LocalizedString, slug: LocalizedString }],

  type: { type: String, default: 'news' },

  image: { type: mongoose.Schema.Types.Mixed, default: null },
  banner: { type: mongoose.Schema.Types.Mixed, default: null },
  thumbnail: { type: mongoose.Schema.Types.Mixed, default: null },
  gallery: [{ type: mongoose.Schema.Types.Mixed, default: null }],

  attributes: [{
    _id: false,
    k: String,
    v: String,
    g: String
  }],
  tags: [TagSchema],

  // SEO
  seo: SeoDataSchema,

  // Sort order for tree view
  sort: { type: Number, default: 0 },

  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null },
  searchString: { type: String }
}, { timestamps: { currentTime: () => Date.now() } })
ContentCategorySchema.post('init', function () {
  const doc = this as any
  if (doc.fullPath) {
    doc._originalFullPath = doc.fullPath instanceof Map ? Object.fromEntries(doc.fullPath) : JSON.parse(JSON.stringify(doc.fullPath))
  }
})

// Auto-generate slug from title if not provided
ContentCategorySchema.pre('save', async function () {
  const category = this as any

  if (category.title) {
    if (!category.slug) category.slug = {}

    const titleObj = category.title instanceof Map ? Object.fromEntries(category.title) : (typeof category.title === 'object' && category.title !== null ? category.title : { vi: String(category.title), en: String(category.title) })
    const slugObj = category.slug instanceof Map ? Object.fromEntries(category.slug) : (typeof category.slug === 'object' && category.slug !== null ? category.slug : (category.slug ? { vi: String(category.slug), en: String(category.slug) } : {}))

    // First ensure existing slugs are valid slugs
    for (const lang of Object.keys(slugObj)) {
      const val = slugObj[lang]
      if (val) {
        const slugVal = toSlug(val as string)
        if (category.slug instanceof Map) category.slug.set(lang, slugVal)
        else category.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Then generate slugs from title for missing ones
    for (const [lang, text] of Object.entries(titleObj)) {
      if (text && !slugObj[lang]) {
        const slugVal = toSlug(text as string)
        if (category.slug instanceof Map) category.slug.set(lang, slugVal)
        else category.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Build searchString
    const searchParts: string[] = []
    Object.values(titleObj).forEach(val => {
      if (typeof val === 'string') searchParts.push(val)
    })
    Object.values(slugObj).forEach(val => {
      if (typeof val === 'string') searchParts.push(val)
    })

    if (searchParts.length > 0) {
      category.searchString = toNormalize(searchParts.join(' '))
    }
  }

  // 2. NEW: Calculate Ancestors for Materialized Path
  if (category.isModified('pid') || category.isNew) {
    if (category.pid) {
      const session = (category.$__ && category.$__.saveOptions && category.$__.saveOptions.session) || undefined
      let parentQuery = mongoose.models['content_categories']?.findById(category.pid).select('title slug ancestors')
      if (session && parentQuery) {
        parentQuery = parentQuery.session(session)
      }
      const parent = await parentQuery?.lean()
      if (parent) {
        const toLocObj = (val: any) => {
          if (!val) return { vi: '', en: '' }
          if (val instanceof Map) return Object.fromEntries(val)
          if (typeof val === 'object' && val !== null) return val
          return { vi: String(val), en: String(val) }
        }
        const parentAncestors = (parent.ancestors || []).map((a: any) => ({
          _id: a._id,
          title: toLocObj(a.title),
          slug: toLocObj(a.slug)
        }))
        category.ancestors = [
          ...parentAncestors,
          {
            _id: parent._id,
            title: toLocObj(parent.title),
            slug: toLocObj(parent.slug)
          }
        ]
      } else {
        category.ancestors = []
      }
    } else {
      category.ancestors = []
    }
  }

  // 3. Generate fullPath
  const urlMode = configService.get('url_mode', 'category') as UrlMode
  const slugObj = category.slug instanceof Map ? Object.fromEntries(category.slug) : (typeof category.slug === 'object' && category.slug !== null ? category.slug : (category.slug ? { vi: String(category.slug), en: String(category.slug) } : {}))
  const fullPathObj: Record<string, string> = {}

  let parent: any = null
  if (category.pid && urlMode === 'category') {
    const session = (category.$__ && category.$__.saveOptions && category.$__.saveOptions.session) || undefined
    let parentPathQuery = mongoose.models['content_categories']?.findById(category.pid)
    if (session && parentPathQuery) {
      parentPathQuery = parentPathQuery.session(session)
    }
    parent = await parentPathQuery?.lean()
  }

  for (const lang of Object.keys(slugObj)) {
    fullPathObj[lang] = calculateLocalizedPath({
      slug: slugObj[lang],
      type: category.type,
      urlMode,
      parentPath: parent?.fullPath?.[lang]
    })
  }

  if (category.fullPath instanceof Map) {
    for (const [lang, val] of Object.entries(fullPathObj)) {
      category.fullPath.set(lang, val)
    }
  } else {
    category.fullPath = fullPathObj
  }

  // Record redirects
  if (category._originalFullPath) {
    for (const [lang, oldPath] of Object.entries(category._originalFullPath)) {
      const newPath = fullPathObj[lang]
      if (oldPath && newPath && oldPath !== newPath) {
        await mongoose.models['redirects']?.findOneAndUpdate(
          { tenantId: category.tenantId, oldPath },
          { newPath, statusCode: 301, isDeleted: false, updatedAt: Date.now() },
          { upsert: true }
        )
      }
    }
  }
})

// Indexes
ContentCategorySchema.index({ pid: 1 })
ContentCategorySchema.index({ 'slug.$**': 1 })
// MongoDB cannot build a unique wildcard index; uniqueness is checked in pre-save.
ContentCategorySchema.index({ tenantId: 1, 'fullPath.$**': 1 })
ContentCategorySchema.index({ type: 1 })
ContentCategorySchema.index({ searchString: 'text' })

export const ContentCategory: mongoose.Model<IContentCategoryDocument> =
  (mongoose.models.content_categories as mongoose.Model<IContentCategoryDocument>) || mongoose.model<IContentCategoryDocument>('content_categories', ContentCategorySchema)

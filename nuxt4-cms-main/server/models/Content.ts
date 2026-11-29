import mongoose from 'mongoose'
import { ChangeDataSchema, LocalizedString, SeoDataSchema, TagSchema } from './Schemas'
import { toNormalize, toSlug, calculateLocalizedPath } from '../../shared/utils/helper'
import { configService } from '../services/config.service'

export interface IContentDocument extends Omit<Models.Content, '_id' | 'parent'>, mongoose.Document {
  parent?: Models.Content | mongoose.Types.ObjectId | string | null
  _originalFullPath?: Record<string, string>
}

const ContentSchema = new mongoose.Schema<IContentDocument>({
  type: { type: String, enum: ['post', 'page', 'item', 'project', 'service'], default: 'post' },
  format: { type: String, enum: ['standard', 'gallery', 'video', 'audio', 'quote', 'link', 'dynamic'], default: 'standard' },
  title: LocalizedString,
  slug: LocalizedString,
  fullPath: LocalizedString,
  tenantId: { type: String, default: 'default' },
  content: LocalizedString,
  excerpt: LocalizedString,
  thumbnail: { type: mongoose.Schema.Types.Mixed, default: null }, // Supports both string and Cloudinary.IFileAttach

  // Dedicated to Page to make multi-level menu (eg: Service -> Web design)
  parent: { type: mongoose.Schema.Types.ObjectId, ref: 'contents', default: null },
  // Page usually needs its own template (eg: 'full-width', 'landing', 'contact-form')
  template: { type: String, default: 'default' },

  // Gallery format
  gallery: [{ type: mongoose.Schema.Types.Mixed, default: null }],
  // Unified media structure for video, audio, iframe, etc.
  media: [{
    type: { type: String, enum: ['video', 'audio', 'iframe', 'embed'], required: true },
    url: { type: String, required: true },
    duration: Number,
    thumbnail: String,
    title: String,
    excerpt: String
  }],

  // Quote format
  quote: {
    text: LocalizedString,
    author: { type: String }
  },
  // Link format
  linkUrl: { type: String },
  author: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'users', required: true },
    name: { type: String, required: true },
    avatar: { type: String },
    url: { type: String }
  },
  source: {
    name: { type: String },
    url: { type: String },
    license: { type: String }
  },
  categories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'content_categories' }],
  tags: [TagSchema],
  status: { type: String, enum: ['draft', 'published', 'scheduled', 'archived'], default: 'draft' },
  attributes: [{
    _id: false,
    g: { type: String },
    k: { type: String, required: true },
    v: { type: String, required: true }
  }],

  // SEO fields
  seo: SeoDataSchema,

  // Stats
  views: { type: Number, default: 0 },
  likes: { type: Number, default: 0 },
  shares: { type: Number, default: 0 },
  comments: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  ratingAverage: { type: Number, default: 0 },

  // Publishing
  publishedAt: Number,
  scheduledAt: Number,
  expiredAt: Number,
  isDeleted: { type: Boolean, default: false },

  // Sort Order for Pages/Menus
  sort: { type: Number, default: 0 },

  // Display Settings
  display: {
    flags: { type: [String], default: [] }, // enum: ['featured', 'hot', 'new']
    priority: { type: Number, default: 0 }, // 0 = standard, higher = pinned
    showOnHome: { type: Boolean, default: false }
  },

  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null },

  // Shadow field for Vietnamese Search optimization
  searchString: { type: String }
}, { timestamps: { currentTime: () => Date.now() } })

ContentSchema.post('init', function () {
  const doc = this as any
  if (doc.fullPath) {
    doc._originalFullPath = doc.fullPath instanceof Map ? Object.fromEntries(doc.fullPath) : JSON.parse(JSON.stringify(doc.fullPath))
  }
})

// ============================================
// DATABASE INDEXES FOR PERFORMANCE
// ============================================

// 1. Full-Text Search
ContentSchema.index({ searchString: 'text' }) // Search titles and content

// 2. Slug & Path for URL Routing
// MongoDB cannot build a unique wildcard index, so fullPath stays non-unique
// (uniqueness is validated in the pre-save hooks).
ContentSchema.index({ tenantId: 1, 'fullPath.$**': 1 })
ContentSchema.index({ 'slug.$**': 1 }) // Wildcard index for all language slugs

// 3. Type & Status Filters (Most common queries)
ContentSchema.index({ type: 1, status: 1, publishedAt: -1 }) // Content listing
ContentSchema.index({ type: 1, status: 1, isDeleted: 1, createdAt: -1 }) // Admin listing
ContentSchema.index({ status: 1, publishedAt: -1 }) // Published content by date

// 4. Author & Categories
ContentSchema.index({ author: 1, status: 1 }) // Content by author
ContentSchema.index({ categories: 1, status: 1, publishedAt: -1 }) // Category pages
ContentSchema.index({ tags: 1, status: 1 }) // Tag pages

// 5. SEO & Display
ContentSchema.index({ 'seo.keywords': 1 }) // Keyword search
ContentSchema.index({ 'display.flags': 1, publishedAt: -1 }) // Featured/hot/new content
ContentSchema.index({ 'display.priority': -1, publishedAt: -1 }) // Priority sorting
ContentSchema.index({ 'display.showOnHome': 1, status: 1 }) // Homepage content

// 6. Analytics
ContentSchema.index({ views: -1, type: 1 }) // Most viewed
ContentSchema.index({ likes: -1, type: 1 }) // Most liked

// 7. Parent-Child Relationship (for Pages)
ContentSchema.index({ parent: 1, sort: 1 }) // Child pages sorted

// Auto-generate slug from title if not provided
ContentSchema.pre('save', async function () {
  const content = this as any

  // Map stores data as a Map object in Mongoose, but commonly accessed as object in lean().
  // However, 'this' here is a Document.
  // Mongoose Map requires .get() / .set() if strict?
  // Actually, if we pass a POJO to create(), Mongoose handles it.

  // Auto-generate slug from title
  if (content.title) {
    if (!content.slug) content.slug = {}

    // Check if title is Map or Object
    const titleObj = content.title instanceof Map ? Object.fromEntries(content.title) : (typeof content.title === 'object' && content.title !== null ? content.title : { vi: String(content.title), en: String(content.title) })
    const slugObj = content.slug instanceof Map ? Object.fromEntries(content.slug) : (typeof content.slug === 'object' && content.slug !== null ? content.slug : (content.slug ? { vi: String(content.slug), en: String(content.slug) } : {}))

    // Prepare for searchString
    let searchSource = ''

    for (const lang of Object.keys(slugObj)) {
      const val = slugObj[lang]
      if (val) {
        const slugVal = toSlug(val as string)
        if (content.slug instanceof Map) content.slug.set(lang, slugVal)
        else content.slug[lang] = slugVal
        slugObj[lang] = slugVal
        // Append slug to search source
        searchSource += ` ${slugVal}`
      }
    }

    for (const [lang, text] of Object.entries(titleObj)) {
      if (text) {
        // Slug generation for missing ones
        if (!slugObj[lang]) {
          const slugVal = toSlug(text as string)
          if (content.slug instanceof Map) content.slug.set(lang, slugVal)
          else content.slug[lang] = slugVal
          slugObj[lang] = slugVal
          searchSource += ` ${slugVal}`
        }
        // Append to search source
        searchSource += ` ${text}`
      }
    }

    // Include excerpt as well if available
    if (content.excerpt) {
      const excerptObj = content.excerpt instanceof Map ? Object.fromEntries(content.excerpt) : content.excerpt
      for (const text of Object.values(excerptObj)) {
        if (text) searchSource += ` ${text}`
      }
    }

    // Normalize and save to searchString
    if (searchSource) {
      content.searchString = toNormalize(searchSource)
    }
  }

  // Generate fullPath
  const urlMode = configService.get('url_mode', 'category') as UrlMode
  const slugObj = content.slug instanceof Map ? Object.fromEntries(content.slug) : (typeof content.slug === 'object' && content.slug !== null ? content.slug : (content.slug ? { vi: String(content.slug), en: String(content.slug) } : {}))
  const fullPathObj: Record<string, string> = {}

  let category: any = null
  if (content.categories?.[0] && urlMode === 'category') {
    category = await mongoose.models['content_categories']?.findById(content.categories[0]).lean()
  } else if (content.parent && urlMode === 'category') {
    // For pages, they might use parent instead of categories
    category = await mongoose.models['contents']?.findById(content.parent).lean()
  }

  for (const lang of Object.keys(slugObj)) {
    fullPathObj[lang] = calculateLocalizedPath({
      slug: slugObj[lang],
      type: content.type,
      urlMode,
      parentPath: category?.fullPath?.[lang]
    })
  }

  if (content.fullPath instanceof Map) {
    for (const [lang, val] of Object.entries(fullPathObj)) {
      content.fullPath.set(lang, val)
    }
  } else {
    content.fullPath = fullPathObj
  }

  // Record redirects
  if (content._originalFullPath) {
    for (const [lang, oldPath] of Object.entries(content._originalFullPath)) {
      const newPath = fullPathObj[lang]
      if (oldPath && newPath && oldPath !== newPath) {
        await mongoose.models['redirects']?.findOneAndUpdate(
          { tenantId: content.tenantId, oldPath },
          { newPath, statusCode: 301, isDeleted: false, updatedAt: Date.now() },
          { upsert: true }
        )
      }
    }
  }
})

export const Content: mongoose.Model<IContentDocument> =
  (mongoose.models.contents as mongoose.Model<IContentDocument>) || mongoose.model<IContentDocument>('contents', ContentSchema)

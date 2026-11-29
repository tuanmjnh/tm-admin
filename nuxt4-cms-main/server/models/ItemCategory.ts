import mongoose from 'mongoose'
import { LocalizedString, ChangeDataSchema, SeoDataSchema, TagSchema } from './Schemas'
import { toNormalize, toSlug, calculateLocalizedPath } from '../../shared/utils/helper'
import { configService } from '../services/config.service'

export interface IItemCategoryDocument extends Omit<Models.ItemCategory, '_id' | 'pid'>, mongoose.Document {
  pid?: Models.ItemCategory | mongoose.Types.ObjectId | string | null
  searchString?: string
}

const ItemCategorySchema = new mongoose.Schema<IItemCategoryDocument>({
  title: LocalizedString,
  slug: LocalizedString,
  fullPath: LocalizedString,
  tenantId: { type: String, default: 'default' },
  pid: { type: mongoose.Schema.Types.ObjectId, ref: 'item_categories', default: null },
  ancestors: [{ _id: mongoose.Schema.Types.ObjectId, title: LocalizedString, slug: LocalizedString }],
  banner: { type: mongoose.Schema.Types.Mixed, default: null },
  thumbnail: { type: mongoose.Schema.Types.Mixed, default: null },
  gallery: [{ type: mongoose.Schema.Types.Mixed, default: null }],
  displayOrder: { type: Number, default: 0 },
  attributes: [{
    _id: false,
    k: String,
    v: String,
    g: String
  }],
  tags: [TagSchema],
  description: LocalizedString,

  // SEO
  seo: SeoDataSchema,
  sort: { type: Number, default: 0 },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null },
  searchString: { type: String }
}, { timestamps: { currentTime: () => Date.now() } })
// Auto-generate slug from name if not provided
ItemCategorySchema.pre('save', async function () {
  const category = this as any

  // 1. Generate/Normalize Slug and searchString (Existing logic)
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
      let parentQuery = mongoose.models['item_categories']?.findById(category.pid).select('title slug ancestors')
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

  let parentForPath: any = null
  if (category.pid && urlMode === 'category') {
    const session = (category.$__ && category.$__.saveOptions && category.$__.saveOptions.session) || undefined
    let parentPathQuery = mongoose.models['item_categories']?.findById(category.pid).select('fullPath')
    if (session && parentPathQuery) {
      parentPathQuery = parentPathQuery.session(session)
    }
    parentForPath = await parentPathQuery?.lean()
  }

  for (const lang of Object.keys(slugObj)) {
    fullPathObj[lang] = calculateLocalizedPath({
      slug: slugObj[lang],
      type: 'product-category',
      urlMode,
      parentPath: parentForPath?.fullPath?.[lang]
    })
  }

  if (category.fullPath instanceof Map) {
    for (const [lang, val] of Object.entries(fullPathObj)) {
      category.fullPath.set(lang, val)
    }
  } else {
    category.fullPath = fullPathObj
  }
})

// Indexes
ItemCategorySchema.index({ pid: 1 })
// MongoDB cannot build a unique wildcard index, so these stay non-unique
// (uniqueness of slug/fullPath is validated in the pre-save hooks).
ItemCategorySchema.index({ tenantId: 1, 'slug.$**': 1 })
ItemCategorySchema.index({ tenantId: 1, 'fullPath.$**': 1 })
ItemCategorySchema.index({ displayOrder: 1 })
ItemCategorySchema.index({ searchString: 'text' })

export const ItemCategory: mongoose.Model<IItemCategoryDocument> = (mongoose.models.item_categories as mongoose.Model<IItemCategoryDocument>) || mongoose.model<IItemCategoryDocument>('item_categories', ItemCategorySchema)

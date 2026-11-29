import mongoose from 'mongoose'
import { ChangeDataSchema, LocalizedString } from './Schemas'
import { toNormalize } from '../../shared/utils/helper'

export interface IMenuDocument extends Omit<Models.Menu, '_id'>, mongoose.Document {
  searchString?: string
}

const MenuSchema = new mongoose.Schema<IMenuDocument>({
  title: LocalizedString,
  slug: LocalizedString,
  position: { type: String, default: null },
  isActive: { type: Boolean, default: true },
  sort: { type: Number, default: 0 },
  // items: [{ type: Schema.Types.ObjectId, ref: 'menu_items' }], // List of root items or all items? Usually references to roots or all.
  settings: {
    autoAddPages: { type: Boolean, default: false },
    showTitle: { type: Boolean, default: false },
    defaultVisible: { type: Boolean, default: true },
    permissionType: { type: String, enum: ['public', 'guest', 'auth', 'auth_roles'], default: 'public' },
    defaultRoles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'roles' }]
  },
  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null },
  searchString: { type: String }
}, { timestamps: { currentTime: () => Date.now() } })

// Indexes
MenuSchema.index({ position: 1, isActive: 1 })
MenuSchema.index({ 'slug.$**': 1 })
MenuSchema.index({ searchString: 'text' })

// Auto-generate slug from name if not provided
MenuSchema.pre('save', async function () {
  const menu = this as any

  if (menu.title) {
    if (!menu.slug) menu.slug = {}

    const titleObj = menu.title instanceof Map ? Object.fromEntries(menu.title) : menu.title
    const slugObj = menu.slug instanceof Map ? Object.fromEntries(menu.slug) : (menu.slug || {})

    // First ensure existing slugs are valid slugs
    for (const lang of Object.keys(slugObj)) {
      const val = slugObj[lang]
      if (val) {
        const slugVal = toSlug(val as string)
        if (menu.slug instanceof Map) menu.slug.set(lang, slugVal)
        else menu.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Then generate slugs from title for missing ones
    for (const [lang, text] of Object.entries(titleObj)) {
      if (text && !slugObj[lang]) {
        const slugVal = toSlug(text as string)
        if (menu.slug instanceof Map) menu.slug.set(lang, slugVal)
        else menu.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Build searchString
    const searchParts: string[] = []
    Object.values(titleObj).forEach(val => {
      if (typeof val === 'string') searchParts.push(val)
    })
    if (searchParts.length > 0) {
      menu.searchString = toNormalize(searchParts.join(' '))
    }
  }
})

// Virtuals
MenuSchema.virtual('itemsCount', {
  ref: 'menu_items',
  localField: '_id',
  foreignField: 'menu',
  count: true // Set to true to just get the number, not the array
})

export const Menu: mongoose.Model<IMenuDocument> =
  (mongoose.models.menus as mongoose.Model<IMenuDocument>) || mongoose.model<IMenuDocument>('menus', MenuSchema)

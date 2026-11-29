import mongoose from 'mongoose'
import { ChangeDataSchema, LocalizedString } from './Schemas'

export interface IMenuItemDocument extends Omit<Models.MenuItem, '_id' | 'menu' | 'pid' | 'refId' | 'tags' | 'permission'>, mongoose.Document {
  menu: mongoose.Types.ObjectId
  pid: mongoose.Types.ObjectId | null
  refId: mongoose.Types.ObjectId | null
  tags: mongoose.Types.ObjectId[]
  permission: {
    type: Models.MenuPermissionType
    roles: mongoose.Types.ObjectId[]
  }
}

const MenuItemSchema = new mongoose.Schema<IMenuItemDocument>({
  menu: { type: mongoose.Schema.Types.ObjectId, ref: 'menus', required: true },
  pid: { type: mongoose.Schema.Types.ObjectId, ref: 'menu_items', default: null },
  title: { ...LocalizedString, required: true },
  type: { type: String, required: true }, // enum: ['url', 'post', 'item', 'category', 'tag', 'page'],

  // Link targets
  url: LocalizedString,
  refId: { type: mongoose.Schema.Types.ObjectId, refPath: 'type' }, // Generic reference based on 'type'
  tags: [{ type: mongoose.Schema.Types.ObjectId, ref: 'keywords' }], // Multiple tags

  // Display options
  target: { type: String, default: '_self' }, // enum: ['_self', '_blank', '_parent', '_top'],
  icon: String,
  cssClass: String,

  // Ordering
  sort: { type: Number, default: 0 },
  // Visibility
  isVisible: { type: Boolean, default: true },
  // permission
  permission: {
    // Type of object being viewed
    type: {
      type: String,
      enum: ['public', 'auth', 'guest'],
      default: 'public',
      required: true
    },
    // List of roles allowed (only applies when type = 'auth')
    roles: [{ type: mongoose.Schema.Types.ObjectId, ref: 'roles' }]
  },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

// Indexes
MenuItemSchema.index({ menu: 1, sort: 1 })
MenuItemSchema.index({ pid: 1, sort: 1 })

export const MenuItem: mongoose.Model<IMenuItemDocument> =
  (mongoose.models.menu_items as mongoose.Model<IMenuItemDocument>) || mongoose.model<IMenuItemDocument>('menu_items', MenuItemSchema)

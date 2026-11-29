import mongoose from 'mongoose'
import { ChangeDataSchema, LocalizedString, SeoDataSchema, TagSchema } from './Schemas'
import { toNormalize, toSlug, calculateLocalizedPath } from '../../shared/utils/helper'
import { configService } from '../services/config.service'

export interface IItemDocument extends Omit<Models.Item, '_id'>, mongoose.Document {
  quantityAvailable: number
  getBestSupplier(): Models.SupplierPrice | null
  getBestSupplierForVariant(variantSku: string): Models.SupplierPrice | null
  updateSupplierPrice(supplierId: string, priceData: any): void
  updateVariantSupplierPrice(variantSku: string, supplierId: string, priceData: any): void
  getAllSuppliers(): string[]
}

// ============================================
// SUB-SCHEMAS
// ============================================

// 1. Supplier Price Schema - Track prices from multiple suppliers
const SupplierPriceSchema = new mongoose.Schema({
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'suppliers', required: true },
  price: { type: Number, required: true }, // Import price from this supplier
  currency: { type: String, default: 'VND' },
  supplierSku: { type: String }, // Supplier's product code (if different from ours)
  moq: { type: Number, default: 1 }, // Minimum Order Quantity
  leadTime: { type: Number }, // Lead time in days
  notes: { type: String }, // Additional notes about this supplier's pricing
  isPreferred: { type: Boolean, default: false }, // Mark preferred supplier
  updatedAt: { type: Number, default: () => Date.now() }
}, { _id: false })

// 3. Shipping Schema
const ShippingSchema = new mongoose.Schema({
  weight: { type: Number, default: 0 }, // gram
  length: { type: Number, default: 0 }, // cm
  width: { type: Number, default: 0 }, // cm
  height: { type: Number, default: 0 } // cm
}, { _id: false })

// 4. Variant Schema
const VariantSchema = new mongoose.Schema({
  sku: { type: String, required: true },

  // Barcode & QR Code (Used for barcode/QR code)
  barcode: { type: String, trim: true, default: null },
  qrCode: { type: String, trim: true, default: null }, // Save QR code content (URL or JSON)

  // Attributes: Save as an array of key-value pairs for easier indexing
  attributes: [{
    _id: false,
    k: { type: String, required: true }, // key: "color"
    v: { type: String, required: true }, // value: "red"
    g: { type: String }
  }],

  basePrice: Number, // Renamed from price to match Item
  salePrice: Number, // Add sale price for each variant
  lastImportPrice: { type: Number, default: 0 }, // Updated on inbound receive (for quick access)

  // NEW: Supplier prices tracking - Multiple suppliers with their prices
  supplierPrices: [SupplierPriceSchema],

  prices: [{ k: String, v: Number }],
  // Stock management
  stock: { type: Number, default: 0 }, // Renamed from stockQuantity
  reserved: { type: Number, default: 0 },
  minStock: { type: Number, default: 5 }, // Low stock threshold
  manageStock: { type: Boolean, default: true },

  // New: IMEI management (If this Item needs to track each item)
  hasImei: { type: Boolean, default: false },

  thumbnail: { type: mongoose.Schema.Types.Mixed, default: null }, // Supports both string and Cloudinary.IFileAttach

  // Shipping
  shipping: { type: ShippingSchema, default: () => ({}) }
})

const ItemSchema = new mongoose.Schema<IItemDocument>({
  title: LocalizedString,
  slug: LocalizedString,
  fullPath: LocalizedString,
  tenantId: { type: String, default: 'default' },
  description: { ...LocalizedString, default: {} },
  shortDesc: { ...LocalizedString, default: {} },

  categories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'item_categories' }],
  uom: { type: String },

  // Common information (For Simple Item)
  sku: { type: String, trim: true, default: null },
  basePrice: { type: Number, required: true },
  salePrice: { type: Number },
  lastImportPrice: { type: Number, default: 0 }, // Updated on inbound receive (for quick access)

  // NEW: Supplier prices tracking - Multiple suppliers with their prices
  supplierPrices: [SupplierPriceSchema],

  prices: [{ k: String, v: Number }],

  // New: Barcode & QR for Simple Item
  barcode: { type: String, trim: true, default: null },
  qrCode: { type: String, trim: true, default: null },

  // Stock management
  stock: { type: Number, default: 0 }, // Synced from Inventory
  reserved: { type: Number, default: 0 }, // Synced from Inventory
  minStock: { type: Number, default: 5 }, // Low stock threshold
  manageStock: { type: Boolean, default: true },

  // Shipping
  shipping: { type: ShippingSchema, default: () => ({}) },

  // New: IMEI for Simple Item
  hasImei: { type: Boolean, default: false },

  // Merge: Combine options and attributes into a single field
  // 3. Technical Attributes (Specs) - "Specifications"
  attributes: [{
    _id: false,
    k: { type: String, required: true },
    v: { type: String, required: true },
    g: { type: String }
  }],

  // 4. Variant Options - "Variant Options"
  options: [{
    title: { type: String, required: true }, // "Color"
    code: { type: String, required: true }, // "color"

    ui_type: {
      type: String,
      enum: ['text', 'color', 'image', 'dropdown', 'radio'],
      default: 'text'
    },

    values: [{
      label: { type: String, required: true }, // "Red", "XL"
      value: { type: String, required: true }, // "red", "xl"
      meta: { type: String } // Hex code or Image URL
    }]
  }],

  // Variants List
  variants: [VariantSchema],

  type: { type: String, enum: ['simple', 'variable'], default: 'simple' },

  status: { type: String, enum: ['draft', 'published', 'scheduled', 'archived'], default: 'draft' },
  isActive: { type: Boolean, default: true },
  thumbnail: { type: mongoose.Schema.Types.Mixed, default: null },
  gallery: [{ type: mongoose.Schema.Types.Mixed, default: null }],
  tags: [TagSchema],
  seo: SeoDataSchema,
  views: { type: Number, default: 0 },
  sales: { type: Number, default: 0 },
  sort: { type: Number, default: 0 },

  // Display Settings
  display: {
    flags: { type: [String], default: [] }, // enum: ['featured', 'hot', 'new']
    priority: { type: Number, default: 0 }, // 0 = standard, higher = pinned
    showOnHome: { type: Boolean, default: true }
  },

  isDeleted: { type: Boolean, default: false },
  history: { type: [ChangeDataSchema], default: [] },
  publishedAt: { type: Number },
  createdAt: { type: Number },
  updatedAt: { type: Number },
  deletedAt: { type: Number, default: null },

  // Shadow field
  searchString: { type: String }
}, {
  timestamps: { currentTime: () => Date.now() },
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
})

// Virtual Available
ItemSchema.virtual('quantityAvailable').get(function () {
  const doc = this as any
  const stock = doc.stock || 0
  const reserved = doc.reserved || 0
  return Math.max(0, stock - reserved)
})

// Auto-generate slug for Items
ItemSchema.pre('save', async function () {
  const Item = this as any
  if (Item.title) {
    if (!Item.slug) Item.slug = {}

    const titleObj = Item.title instanceof Map ? Object.fromEntries(Item.title) : (typeof Item.title === 'object' && Item.title !== null ? Item.title : { vi: String(Item.title), en: String(Item.title) })
    const slugObj = Item.slug instanceof Map ? Object.fromEntries(Item.slug) : (typeof Item.slug === 'object' && Item.slug !== null ? Item.slug : (Item.slug ? { vi: String(Item.slug), en: String(Item.slug) } : {}))

    // First ensure existing slugs are valid slugs
    for (const lang of Object.keys(slugObj)) {
      const val = slugObj[lang]
      if (val) {
        const slugVal = toSlug(val as string)
        if (Item.slug instanceof Map) Item.slug.set(lang, slugVal)
        else Item.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Then generate slugs from title for missing ones
    for (const [lang, text] of Object.entries(titleObj)) {
      if (text && !slugObj[lang]) {
        const slugVal = toSlug(text as string)
        if (Item.slug instanceof Map) Item.slug.set(lang, slugVal)
        else Item.slug[lang] = slugVal
        slugObj[lang] = slugVal
      }
    }

    // Build searchString
    const searchParts: string[] = []
    Object.values(titleObj).forEach(val => {
      if (typeof val === 'string') searchParts.push(val)
    })

    if (Item.sku) searchParts.push(Item.sku)
    if (Item.barcode) searchParts.push(Item.barcode)

    // Variants
    if (Item.variants && Array.isArray(Item.variants)) {
      Item.variants.forEach((v: any) => {
        if (v.sku) searchParts.push(v.sku)
        if (v.barcode) searchParts.push(v.barcode)
      })
    }

    if (searchParts.length > 0) {
      Item.searchString = toNormalize(searchParts.join(' '))
    }
  }

  // Generate fullPath
  const urlMode = configService.get('url_mode', 'category') as UrlMode
  const slugObj = Item.slug instanceof Map ? Object.fromEntries(Item.slug) : (typeof Item.slug === 'object' && Item.slug !== null ? Item.slug : (Item.slug ? { vi: String(Item.slug), en: String(Item.slug) } : {}))
  const fullPathObj: Record<string, string> = {}

  let category: any = null
  if (Item.categories?.[0] && urlMode === 'category') {
    category = await mongoose.models['item_categories']?.findById(Item.categories[0]).lean()
  }

  for (const lang of Object.keys(slugObj)) {
    fullPathObj[lang] = calculateLocalizedPath({
      slug: slugObj[lang],
      type: 'product', // Example type for items
      urlMode,
      parentPath: category?.fullPath?.[lang]
    })
  }

  if (Item.fullPath instanceof Map) {
    for (const [lang, val] of Object.entries(fullPathObj)) {
      Item.fullPath.set(lang, val)
    }
  } else {
    Item.fullPath = fullPathObj
  }

  // Auto-fill variant prices if missing
  if (Item.variants && Array.isArray(Item.variants)) {
    Item.variants.forEach((v: any) => {
      // If variant basePrice is not set, inherit from Item basePrice
      if ((v.basePrice === undefined || v.basePrice === null || v.basePrice === 0) && Item.basePrice) {
        v.basePrice = Item.basePrice
      }
    })
  }

  // 4. SKU Uniqueness Validation (Internal)
  const skus = [Item.sku, ...(Item.variants?.map((v: any) => v.sku) || [])].filter(Boolean) as string[]
  if (skus.length !== new Set(skus).size) {
    throw new Error('Duplicate SKU within the same product and its variants')
  }

  // 5. Barcode Uniqueness Validation (Internal)
  const barcodes = [Item.barcode, ...(Item.variants?.map((v: any) => v.barcode) || [])].filter(Boolean) as string[]
  if (barcodes.length !== new Set(barcodes).size) {
    throw new Error('Duplicate Barcode within the same product and its variants')
  }
})

// ============================================
// DATABASE INDEXES FOR PERFORMANCE
// ============================================

// 1. Unique Indexes
ItemSchema.index({ sku: 1 }, {
  unique: true,
  partialFilterExpression: { sku: { $type: 'string', $gt: '' } }
})
ItemSchema.index({ barcode: 1 }, {
  unique: true,
  partialFilterExpression: { barcode: { $type: 'string', $gt: '' } }
})
ItemSchema.index({ 'variants.sku': 1 }, {
  unique: true,
  partialFilterExpression: { 'variants.sku': { $type: 'string', $gt: '' } }
})
ItemSchema.index({ 'variants.barcode': 1 }, {
  unique: true,
  partialFilterExpression: { 'variants.barcode': { $type: 'string', $gt: '' } }
})

// 2. Serial Number Indexes (Moved to ItemSerial)

// 3. Full-Text Search Index
ItemSchema.index({ searchString: 'text' }) // Full-text search on titles, SKU, barcodes

// 4. Slug & Path Index for URL routing
// MongoDB cannot build a unique wildcard index, so these stay non-unique
// (uniqueness of slug/fullPath is validated in the pre-save hooks).
ItemSchema.index({ tenantId: 1, 'fullPath.$**': 1 })
ItemSchema.index({ 'slug.$**': 1 }) // Wildcard index for all language slugs

// 5. Category & Filter Indexes (Compound indexes for common queries)
ItemSchema.index({ categories: 1, isActive: 1, isDeleted: 1 }) // Category listing
ItemSchema.index({ isActive: 1, isDeleted: 1, createdAt: -1 }) // Active Items sorted by date
ItemSchema.index({ status: 1, isDeleted: 1 }) // Filter by status

// 6. Sorting & Analytics Indexes
ItemSchema.index({ sales: -1, isDeleted: 1 }) // Top selling Items
ItemSchema.index({ views: -1, isDeleted: 1 }) // Most viewed Items
ItemSchema.index({ createdAt: -1 }) // Recently added Items
ItemSchema.index({ publishedAt: -1, status: 1 }) // Published Items by date

// 7. Stock Management Indexes
ItemSchema.index({ stock: 1, isActive: 1 }) // Low stock alerts
ItemSchema.index({ manageStock: 1, stock: 1 }) // Stock tracking

// 8. Tags Index
ItemSchema.index({ tags: 1 }) // Filter by tags

// 9. Supplier Prices Indexes
ItemSchema.index({ 'supplierPrices.supplierId': 1 }) // Quick lookup by supplier
ItemSchema.index({ 'variants.supplierPrices.supplierId': 1 }) // Variant supplier lookup

// ============================================
// HELPER METHODS FOR SUPPLIER PRICING
// ============================================

/**
 * Get the best (lowest) price supplier for a simple item
 * @returns Supplier price object with lowest price, or null if none
 */
ItemSchema.methods.getBestSupplier = function () {
  if (!this.supplierPrices || this.supplierPrices.length === 0) return null

  return this.supplierPrices.reduce((best: any, current: any) => {
    if (!best || current.price < best.price) return current
    return best
  }, null)
}

/**
 * Get the best supplier for a specific variant by SKU
 * @param variantSku - The SKU of the variant
 * @returns Supplier price object with lowest price, or null
 */
ItemSchema.methods.getBestSupplierForVariant = function (variantSku: string) {
  const variant = this.variants?.find((v: any) => v.sku === variantSku)
  if (!variant || !variant.supplierPrices || variant.supplierPrices.length === 0) return null

  return variant.supplierPrices.reduce((best: any, current: any) => {
    if (!best || current.price < best.price) return current
    return best
  }, null)
}

/**
 * Update or add supplier price for simple item
 * @param supplierId - Supplier ObjectId
 * @param priceData - Price information to update
 */
ItemSchema.methods.updateSupplierPrice = function (supplierId: string, priceData: any) {
  if (!this.supplierPrices) this.supplierPrices = []

  const existingIndex = this.supplierPrices.findIndex((sp: any) =>
    sp.supplierId.toString() === supplierId.toString()
  )

  const priceEntry = {
    supplierId,
    price: priceData.price,
    currency: priceData.currency || 'VND',
    supplierSku: priceData.supplierSku,
    moq: priceData.moq || 1,
    leadTime: priceData.leadTime,
    notes: priceData.notes,
    isPreferred: priceData.isPreferred || false,
    updatedAt: Date.now()
  }

  if (existingIndex >= 0) {
    this.supplierPrices[existingIndex] = priceEntry
  } else {
    this.supplierPrices.push(priceEntry)
  }

  // Auto-update lastImportPrice with the latest price
  this.lastImportPrice = priceData.price
}

/**
 * Update supplier price for a specific variant
 * @param variantSku - Variant SKU
 * @param supplierId - Supplier ObjectId
 * @param priceData - Price information
 */
ItemSchema.methods.updateVariantSupplierPrice = function (variantSku: string, supplierId: string, priceData: any) {
  const variant = this.variants?.find((v: any) => v.sku === variantSku)
  if (!variant) throw new Error(`Variant with SKU ${variantSku} not found`)

  if (!variant.supplierPrices) variant.supplierPrices = []

  const existingIndex = variant.supplierPrices.findIndex((sp: any) =>
    sp.supplierId.toString() === supplierId.toString()
  )

  const priceEntry = {
    supplierId,
    price: priceData.price,
    currency: priceData.currency || 'VND',
    supplierSku: priceData.supplierSku,
    moq: priceData.moq || 1,
    leadTime: priceData.leadTime,
    notes: priceData.notes,
    isPreferred: priceData.isPreferred || false,
    updatedAt: Date.now()
  }

  if (existingIndex >= 0) {
    variant.supplierPrices[existingIndex] = priceEntry
  } else {
    variant.supplierPrices.push(priceEntry)
  }

  // Auto-update variant lastImportPrice
  variant.lastImportPrice = priceData.price
}

/**
 * Get all suppliers for this item (simple or all variants)
 * @returns Array of unique supplier IDs
 */
ItemSchema.methods.getAllSuppliers = function () {
  const supplierIds = new Set()

  // Add from simple item
  if (this.supplierPrices) {
    this.supplierPrices.forEach((sp: any) => supplierIds.add(sp.supplierId.toString()))
  }

  // Add from variants
  if (this.variants) {
    this.variants.forEach((v: any) => {
      if (v.supplierPrices) {
        v.supplierPrices.forEach((sp: any) => supplierIds.add(sp.supplierId.toString()))
      }
    })
  }

  return Array.from(supplierIds)
}

export const Item: mongoose.Model<IItemDocument> = (mongoose.models.items as mongoose.Model<IItemDocument>) || mongoose.model<IItemDocument>('items', ItemSchema)

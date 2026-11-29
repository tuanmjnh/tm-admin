import { z } from 'zod'
import { LocalizedStringSchema, LocalizedArraySchema, createRequiredLocalizedStringSchema, TagSchema, ImageSchema } from './common'

import { createAttributeValueSchema } from './attribute'

// Types & Enums
export const ItemStatus = ['draft', 'published', 'scheduled', 'archived'] as const
export type ItemStatus = typeof ItemStatus[number]

export const ItemType = ['simple', 'variable'] as const
export type ItemType = typeof ItemType[number]

// Sub-schemas
export const ShippingDataSchema = z.object({
  weight: z.coerce.number().min(0).default(0), // gram
  length: z.coerce.number().min(0).default(0), // cm
  width: z.coerce.number().min(0).default(0), // cm
  height: z.coerce.number().min(0).default(0) // cm
}).default({ weight: 0, length: 0, width: 0, height: 0 })

// Supplier Price Schema for multi-supplier pricing
export const createSupplierPriceSchema = (t: any) => z.object({
  supplierId: z.preprocess((val: any) => {
    if (val && typeof val === 'object') {
      if ('_id' in val) return String(val._id)
      if (val.toString) return val.toString()
    }
    return val
  }, z.string().min(1, t('error.required'))),
  price: z.coerce.number().min(0, t('error.validation')),
  currency: z.string().default('VND'),
  supplierSku: z.string().optional(),
  moq: z.coerce.number().int().min(1).default(1), // Minimum Order Quantity
  leadTime: z.coerce.number().int().optional(), // Days
  notes: z.string().max(500, t('error.max_chars', { max: 500 })).optional().or(z.literal('')),
  isPreferred: z.boolean().default(false),
  updatedAt: z.coerce.number().optional()
})

export const createItemOptionSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')),
  code: z.string().min(1, t('error.required')),
  ui_type: z.enum(['text', 'color', 'image', 'dropdown', 'radio']).default('text'),
  values: z.array(z.object({
    label: z.string().min(1, t('error.required')),
    value: z.string().min(1, t('error.required')),
    meta: z.string().optional()
  }))
})

export const createSerializedItemSchema = (t: any) => z.object({
  code: z.string().min(1, t('error.required')),
  status: z.enum(['available', 'sold', 'defective']).default('available'),
  importedAt: z.coerce.number().optional()
})

// Schema for Variant Creation/Update (API Payload)
export const createItemVariantSchema = (t: any) => z.object({
  _id: z.string().optional(),
  sku: z.string().min(1, t('error.required')),

  barcode: z.string().trim().nullable().optional().transform(v => v === '' ? null : v),
  qrCode: z.string().trim().nullable().optional().transform(v => v === '' ? null : v),

  // Key-Value attributes
  attributes: z.array(createAttributeValueSchema(t)),

  basePrice: z.coerce.number().min(0).default(0),
  salePrice: z.coerce.number().min(0).optional(),
  lastImportPrice: z.coerce.number().min(0).default(0),
  supplierPrices: z.array(createSupplierPriceSchema(t)).default([]),
  prices: z.array(z.object({ k: z.string(), v: z.number() })).default([]),
  stock: z.coerce.number().int().min(0).default(0),
  reserved: z.coerce.number().int().min(0).default(0),
  manageStock: z.boolean().default(true),

  hasImei: z.boolean().default(false),
  imeiItems: z.array(createSerializedItemSchema(t)).default([]),

  shipping: ShippingDataSchema.optional(),

  thumbnail: ImageSchema
}).refine(data => {
  // Optional: Add logic to ensure barcode is present if published, etc.
  // However, status is on Parent Item, so extensive cross-validation might be complex here.
  return true
})

// Main Item Schema (Base Info Only)
export const createItemSchema = (t: any) => z.object({
  _id: z.string().optional(),

  // Localized Fields
  title: createRequiredLocalizedStringSchema(t, 200),
  slug: LocalizedStringSchema,
  fullPath: LocalizedStringSchema.optional(),
  tenantId: z.string().default('default'),
  description: LocalizedStringSchema,
  shortDesc: LocalizedStringSchema.optional(),

  categories: z.array(z.string()).default([]),
  uom: z.string().optional(),

  // Simple Item Data
  sku: z.string().trim().max(50, t('error.max_chars', { max: 50 })).nullable().optional().transform(v => v === '' ? null : v),
  basePrice: z.coerce.number().min(0).default(0),
  salePrice: z.coerce.number().min(0).optional(),
  lastImportPrice: z.coerce.number().min(0).default(0),
  supplierPrices: z.array(createSupplierPriceSchema(t)).default([]),
  prices: z.array(z.object({ k: z.string(), v: z.number() })).default([]),

  barcode: z.string().trim().max(50, t('error.max_chars', { max: 50 })).nullable().optional().transform(v => v === '' ? null : v),
  qrCode: z.string().trim().nullable().optional().transform(v => v === '' ? null : v),

  stock: z.coerce.number().int().min(0).default(0),
  manageStock: z.boolean().default(true),

  shipping: ShippingDataSchema.optional(),

  hasImei: z.boolean().default(false),
  imeiItems: z.array(createSerializedItemSchema(t)).default([]),

  // Technical Specs
  attributes: z.array(createAttributeValueSchema(t)).default([]),

  // Variant Configuration Options
  options: z.array(createItemOptionSchema(t)).default([]),

  // Variants are NOT included in the main create/update payload
  variants: z.array(z.any()).default([]),

  type: z.enum(ItemType).default('simple'),
  status: z.enum(ItemStatus).default('draft'),
  isActive: z.boolean().default(true),

  thumbnail: ImageSchema,
  gallery: z.array(z.union([z.string(), z.any()])).default([]),
  tags: z.array(TagSchema).default([]),

  seo: z.object({
    title: LocalizedStringSchema.optional(),
    description: LocalizedStringSchema.optional(),
    keywords: LocalizedArraySchema.optional(),
    image: ImageSchema,
    ogType: z.string().optional(),
    robots: z.string().optional()
  }).default({}),

  // Display Settings
  display: z.object({
    flags: z.array(z.string()).default([]),
    priority: z.coerce.number().default(0),
    showOnHome: z.boolean().default(true)
  }).default({
    flags: [],
    priority: 0,
    showOnHome: true
  }),

  // Read-only metrics
  views: z.coerce.number().default(0),
  sales: z.coerce.number().default(0),
  sort: z.coerce.number().default(0)

}).strip().superRefine((data, ctx) => {
  // Cross-field validation
  if (data.status === 'published' && data.type === 'simple') {
    if (!data.sku) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('error.sku_required'),
        path: ['sku']
      })
    }
  }
})

export const ItemPaginationSchema = z.object({
  cursor: z.string().optional().nullable(),
  limit: z.number().default(20),
  sort: z.union([z.string(), z.record(z.string(), z.any())]).default('-createdAt'),
  fields: z.string().optional(),

  // Filters
  search: z.string().optional(),
  category: z.array(z.string()).optional(),
  status: z.array(z.enum(ItemStatus)).optional(),
  type: z.array(z.enum(ItemType)).optional(),
  isDeleted: z.boolean().default(false)
})

export type ItemInput = z.infer<ReturnType<typeof createItemSchema>>
export type ItemVariantInput = z.infer<ReturnType<typeof createItemVariantSchema>>
export type SupplierPriceInput = z.infer<ReturnType<typeof createSupplierPriceSchema>>

import { z } from 'zod'
import { LocalizedStringSchema, createRequiredLocalizedStringSchema, LocalizedArraySchema, TagSchema } from './common'
import { createAttributeValueSchema } from './attribute'

export const createItemCategorySchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: createRequiredLocalizedStringSchema(t),
  slug: LocalizedStringSchema.optional(),
  fullPath: LocalizedStringSchema.optional(),
  tenantId: z.string().default('default'),
  description: LocalizedStringSchema.optional(),

  // Media
  banner: z.any().optional(),
  thumbnail: z.any().optional(),
  gallery: z.array(z.any()).default([]),

  // Hierarchy
  pid: z.string().optional().nullable(), // Can be string ID or object
  sort: z.coerce.number().default(0),

  // Relations
  attributes: z.array(createAttributeValueSchema(t)).default([]),
  tags: z.array(TagSchema).optional().default([]),

  // SEO
  seo: z.object({
    title: LocalizedStringSchema.optional(),
    description: LocalizedStringSchema.optional(),
    keywords: z.union([z.string(), z.array(z.string()), LocalizedArraySchema]).optional(), // Sometimes comes as string, sometimes array or object
    image: z.any().optional(),
    ogType: z.string().optional(),
    robots: z.string().optional()
  }).optional(),

  // System
  isDeleted: z.boolean().default(false),
  createdAt: z.coerce.number().optional(),
  updatedAt: z.coerce.number().optional()
})

export type CategoryInput = z.infer<ReturnType<typeof createItemCategorySchema>>

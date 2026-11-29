import { z } from 'zod'
import { LocalizedStringSchema, LocalizedArraySchema, createRequiredLocalizedStringSchema, createLocalizedStringSchema, TagSchema } from './common'
import { createAttributeValueSchema } from './attribute'

export const createContentCategorySchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: createRequiredLocalizedStringSchema(t, 200),
  description: createLocalizedStringSchema(t, 500),
  slug: createLocalizedStringSchema(t, 255),
  fullPath: LocalizedStringSchema.optional(),
  tenantId: z.string().default('default'),

  // Media
  image: z.any().optional(),
  banner: z.any().optional(),
  thumbnail: z.any().optional(),
  gallery: z.array(z.any()).default([]),

  // Hierarchy
  pid: z.string().optional().nullable(),
  sort: z.coerce.number().default(0),

  type: z.string().default('post'), // 'post', 'page', etc.
  attributes: z.array(createAttributeValueSchema(t)).default([]),
  tags: z.array(TagSchema).optional().default([]),

  // SEO
  seo: z.object({
    title: LocalizedStringSchema.optional(),
    description: LocalizedStringSchema.optional(),
    keywords: LocalizedArraySchema.optional(),
    image: z.any().optional(),
    ogType: z.string().optional(),
    robots: z.string().optional()
  }).optional(),

  // System
  isDeleted: z.boolean().default(false),
  createdAt: z.coerce.number().optional(),
  updatedAt: z.coerce.number().optional()
})

export type ContentCategoryInput = z.infer<ReturnType<typeof createContentCategorySchema>>

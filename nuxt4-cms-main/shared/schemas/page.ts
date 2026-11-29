import { z } from 'zod'
import { LocalizedStringSchema, LocalizedArraySchema, createRequiredLocalizedStringSchema, createLocalizedStringSchema, AuthorSnapshotSchema, SourceSchema } from './common'
import { createAttributeValueSchema } from './attribute'

// Enums
export const PageStatus = ['draft', 'published', 'scheduled', 'archived'] as const
export type PageStatus = typeof PageStatus[number]

// Schema
export const createPageSchema = (t: any) => z.object({
  _id: z.string().optional(),

  // Localized Fields
  title: createRequiredLocalizedStringSchema(t, 255),
  slug: createLocalizedStringSchema(t, 255),
  fullPath: LocalizedStringSchema.optional(),
  tenantId: z.string().default('default'),
  content: createLocalizedStringSchema(t),
  excerpt: createLocalizedStringSchema(t, 500),

  // System
  type: z.literal('page').default('page'),
  status: z.enum(PageStatus).default('draft'),
  template: z.string().default('default'),
  author: AuthorSnapshotSchema.optional(),
  source: SourceSchema.optional().nullable(),

  // Hierarchy
  parent: z.any().optional().nullable(), // ID or Object
  sort: z.coerce.number().default(0),

  // SEO
  seo: z.object({
    title: LocalizedStringSchema.optional(),
    description: LocalizedStringSchema.optional(),
    keywords: z.union([z.string(), z.array(z.string()), LocalizedArraySchema]).optional(),
    image: z.any().optional(),
    ogType: z.string().optional(),
    robots: z.string().optional()
  }).default({}),

  // Display Options
  display: z.object({
    flags: z.array(z.string()).default([]),
    priority: z.coerce.number().default(0),
    showOnHome: z.boolean().default(false)
  }).default({
    flags: [],
    priority: 0,
    showOnHome: false
  }),

  // Relations & Tags
  tags: z.array(z.string()).default([]),
  attributes: z.array(createAttributeValueSchema(t)).default([]),

  // Media
  thumbnail: z.any().optional(),
  gallery: z.array(z.any()).default([]),

  // Metrics
  views: z.coerce.number().default(0),

  // Dates
  createdAt: z.union([z.number(), z.string(), z.date()]).optional(),
  updatedAt: z.union([z.number(), z.string(), z.date()]).optional(),
  publishedAt: z.union([z.number(), z.string(), z.date()]).optional()
}).strip()

export type PageInput = z.infer<ReturnType<typeof createPageSchema>>

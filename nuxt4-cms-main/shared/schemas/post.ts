import { z } from 'zod'
import { LocalizedStringSchema, LocalizedArraySchema, createRequiredLocalizedStringSchema, createLocalizedStringSchema, TagSchema, AuthorSnapshotSchema, SourceSchema, ImageSchema } from './common'

import { createAttributeValueSchema } from './attribute'

// Enums
export const PostStatus = ['draft', 'published', 'scheduled', 'archived'] as const
export type PostStatus = typeof PostStatus[number]

export const ContentFormat = ['standard', 'video', 'gallery', 'audio', 'quote', 'link', 'dynamic'] as const
export type ContentFormat = typeof ContentFormat[number]

// Schema
export const createPostSchema = (t: any) => z.object({
  _id: z.string().optional(),

  // Localized Fields
  title: createRequiredLocalizedStringSchema(t, 255),
  slug: createLocalizedStringSchema(t, 255),
  fullPath: LocalizedStringSchema.optional(),
  tenantId: z.string().default('default'),
  description: createLocalizedStringSchema(t).optional(), // Legacy?
  excerpt: createLocalizedStringSchema(t, 500),
  content: createLocalizedStringSchema(t),

  // System
  type: z.literal('post').default('post'),
  status: z.enum(PostStatus).default('draft'),

  // Organization
  categories: z.array(z.string().nullable()).default([]), // IDs
  tags: z.array(TagSchema).default([]),

  // Author
  author: AuthorSnapshotSchema.optional(),
  source: SourceSchema.optional().nullable(),

  // Meta
  format: z.enum(ContentFormat).default('standard'),

  // Dates
  scheduledAt: z.union([z.number(), z.string(), z.date()]).optional().nullable(),
  expiredAt: z.union([z.number(), z.string(), z.date()]).optional().nullable(),
  createdAt: z.union([z.number(), z.string(), z.date()]).optional(),
  updatedAt: z.union([z.number(), z.string(), z.date()]).optional(),
  publishedAt: z.union([z.number(), z.string(), z.date()]).optional(),

  // SEO
  seo: z.object({
    title: LocalizedStringSchema.optional(),
    description: LocalizedStringSchema.optional(),
    keywords: LocalizedArraySchema.optional(),
    image: ImageSchema,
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

  attributes: z.array(createAttributeValueSchema(t)).default([]),

  // Media
  thumbnail: ImageSchema,
  image: ImageSchema,
  gallery: z.array(z.union([z.string(), z.any()])).default([]),
  media: z.array(z.object({
    type: z.enum(['video', 'audio', 'iframe', 'embed']),
    url: z.string().min(1, t('error.required_url')),
    title: z.string().optional(),
    excerpt: z.string().optional(),
    duration: z.number().optional(),
    thumbnail: ImageSchema
  })).default([]),
  quote: z.object({
    text: LocalizedStringSchema.optional(),
    author: z.string().optional()
  }).optional().nullable(),

  // Metrics
  views: z.coerce.number().default(0)
}).strip()

export type PostInput = z.infer<ReturnType<typeof createPostSchema>>

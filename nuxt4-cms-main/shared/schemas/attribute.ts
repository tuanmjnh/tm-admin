import { z } from 'zod'
// export const AttributeType = ['content', 'item'] as const
// export type AttributeType = typeof AttributeType[number]

export const createAttributeSchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  slug: z.string().optional(),
  type: z.string().default('content'), // z.enum(AttributeType).default('content'),
  values: z.array(z.string().max(100, t('error.max_chars', { max: 100 }))).default([]).refine((vals) => vals.some((v) => v.trim() !== ''), t('error.required')),
  sort: z.number().default(0),
  isDeleted: z.boolean().default(false)
})

export type AttributeInput = z.infer<ReturnType<typeof createAttributeSchema>>

export const createAttributeValueSchema = (t: any) => z.object({
  k: z.string(),
  v: z.string(),
  g: z.string().optional()
})

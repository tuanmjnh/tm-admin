import { z } from 'zod'

export const createMediaSchema = (t: any) => z.object({
  filename: z.string().min(1, t('error.required')),
  path: z.string().min(1, t('error.required')),
  mimetype: z.string().min(1, t('error.required')),
  size: z.coerce.number(),
  type: z.enum(['image', 'video', 'document', 'other']).default('other'),
  ownerId: z.string(),
  metadata: z.object({
    width: z.coerce.number().optional(),
    height: z.coerce.number().optional(),
    duration: z.coerce.number().optional()
  }).optional(),
  isPublic: z.boolean().default(false),
  isDeleted: z.boolean().default(false)
})

export type MediaInput = z.infer<ReturnType<typeof createMediaSchema>>

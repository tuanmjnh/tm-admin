import { z } from 'zod'
import { LocalizedStringSchema, createRequiredLocalizedStringSchema, ImageSchema } from './common'

export const createSystemDataSchema = (t: any) => z.object({
  title: createRequiredLocalizedStringSchema(t, 200),
  code: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  type: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  group: z.string().max(50, t('error.max_chars', { max: 50 })).default('general'),
  description: LocalizedStringSchema.optional(),
  meta: z.any().optional().transform((val) => {
    if (typeof val === 'string') {
      try {
        return JSON.parse(val)
      } catch {
        return val
      }
    }
    return val
  }),
  img: ImageSchema,
  sort: z.coerce.number().default(0),
  isDeleted: z.boolean().default(false)
})

export type SystemDataInput = z.infer<ReturnType<typeof createSystemDataSchema>>

import { z } from 'zod'

export const createSystemRouteSchema = (t: any) => z.object({
  path: z.string().min(1, t('error.required')).max(255, t('error.max_chars', { max: 255 })),
  name: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  label: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  icon: z.string().optional(),
  permissions: z.array(z.string()).default([]),
  sort: z.coerce.number().default(0),
  isVisible: z.boolean().default(true),
  parent: z.string().optional(),
  isDeleted: z.boolean().default(false)
})

export type SystemRouteInput = z.infer<ReturnType<typeof createSystemRouteSchema>>

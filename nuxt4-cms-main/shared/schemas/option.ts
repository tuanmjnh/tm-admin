import { z } from 'zod'

export const createOptionSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  code: z.string().max(50, t('error.max_chars', { max: 50 })).optional(),
  ui_type: z.enum(['text', 'color', 'image', 'dropdown', 'radio', 'checkbox']).default('text'),
  values: z.array(z.object({
    label: z.string().min(1, t('error.required')),
    value: z.string().min(1, t('error.required')),
    meta: z.string().optional()
  })).default([])
})

import { z } from 'zod'

export const createSystemConfigSchema = (t: any) => z.object({
  key: z.string().min(1, t('error.required')),
  value: z.any(),
  type: z.enum(['string', 'number', 'boolean', 'json']).default('string'),
  isPublic: z.boolean().default(false),
  description: z.string().optional(),
  group: z.string().default('general')
})

export type SystemConfigInput = z.infer<ReturnType<typeof createSystemConfigSchema>>

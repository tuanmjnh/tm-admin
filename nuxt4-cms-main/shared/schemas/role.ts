import { z } from 'zod'

export const createRoleSchema = (t: any) => z.object({
  _id: z.string().optional(),
  code: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })).trim().toUpperCase(),
  title: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })).trim(),
  description: z.string().max(255, t('error.max_chars', { max: 255 })).optional().default(''),
  color: z.string().default('#3b82f6'),
  icon: z.string().default('i-lucide-shield'),
  allowedRoutes: z.array(z.string()).default([]),
  types: z.array(z.string()).default([]),
  sort: z.number().default(0),
  isDefault: z.boolean().default(false),
  isDeleted: z.boolean().default(false),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional()
})

export type RoleInput = z.infer<ReturnType<typeof createRoleSchema>>
// export type Role = RoleInput & { _id: string }

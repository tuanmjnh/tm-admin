import { z } from 'zod'

export const createWarehouseSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  code: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  address: z.string().max(255, t('error.max_chars', { max: 255 })).optional(),
  avatar: z.any().optional(),
  manager: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  managerId: z.union([
    z.string(),
    z.object({ _id: z.string() }).passthrough()
  ]).optional().nullable(),
  phone: z.string().max(15, t('error.max_chars', { max: 15 })).optional(),
  description: z.string().max(500, t('error.max_chars', { max: 500 })).optional(),
  status: z.enum(['active', 'inactive']).default('active'),
  sort: z.number().default(0),
  isDeleted: z.boolean().default(false)
})

export type WarehouseInput = z.infer<ReturnType<typeof createWarehouseSchema>>

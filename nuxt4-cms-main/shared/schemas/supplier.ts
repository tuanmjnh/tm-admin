import { z } from 'zod'

export const createSupplierSchema = (t: any, opts?: { checkCode?: (code: string) => Promise<boolean> }) => z.object({
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  code: opts?.checkCode
    ? z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })).refine(async (val) => {
      const exists = await opts.checkCode!(val)
      return !exists
    }, { message: t('error.exist_code') })
    : z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  contactPerson: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(15, t('error.max_chars', { max: 15 })).optional(),
  address: z.string().max(255, t('error.max_chars', { max: 255 })).optional(),
  description: z.string().max(500, t('error.max_chars', { max: 500 })).optional(),
  avatar: z.any().optional(),
  rating: z.number().min(0).max(5).default(0).optional(),
  status: z.enum(['active', 'inactive']).default('active'),
  itemsSupplied: z.array(
    z.union([
      z.string(),
      z.object({ _id: z.string() }).passthrough()
    ])
  ).default([]),
  sort: z.number().default(0),
  isDeleted: z.boolean().default(false)
})

export type SupplierInput = z.infer<ReturnType<typeof createSupplierSchema>>

import { z } from 'zod'

export const createCustomerSegmentSchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  code: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })).toUpperCase(),
  description: z.string().max(255, t('error.max_chars', { max: 255 })).optional().nullable(),
  defaultDiscountPercent: z.coerce.number().default(0),
  freeShipping: z.boolean().default(false),
  thumbnail: z.any().optional().nullable(),
  gallery: z.array(z.any()).default([]),
  autoJoinCriteria: z.object({
    minSpent: z.coerce.number().default(0),
    minOrders: z.coerce.number().default(0)
  }).default({
    minSpent: 0,
    minOrders: 0
  }),
  sort: z.number().default(0)
})

export type CustomerSegmentInput = z.infer<ReturnType<typeof createCustomerSegmentSchema>>
// export type CustomerSegment = CustomerSegmentInput & { _id: string; createdAt?: number; updatedAt?: number }

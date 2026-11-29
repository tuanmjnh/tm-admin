import { z } from 'zod'
import { createAddressSchema } from './common'

export const createCustomerSchema = (t: any) => z.object({
  _id: z.string().optional(),
  code: z.string().optional(), // Often generated on backend

  // Profile / Auth Fields (mapped to User in backend)
  email: z.string()
    .min(1, t('error.required'))
    .max(150, t('error.max_chars', { max: 150 }))
    .email(t('error.invalid_email')),
  fullName: z.string()
    .min(1, t('error.required'))
    .max(100, t('error.max_chars', { max: 100 })),
  phone: z.string()
    .max(15, t('error.max_chars', { max: 15 }))
    .optional().or(z.literal('')),
  gender: z.enum(['male', 'female', 'other']).default('other'),
  birthday: z.coerce.number().optional(),
  avatar: z.any().optional(),
  bio: z.string().max(500, t('error.max_chars', { max: 500 })).optional().or(z.literal('')),
  address: z.string().max(255, t('error.max_chars', { max: 255 })).optional().or(z.literal('')),
  city: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  country: z.string().max(100, t('error.max_chars', { max: 100 })).default('Vietnam'),

  // eCommerce / Customer Fields
  customerSegment: z.string().nullable().optional(),
  loyaltyPoints: z.coerce.number().default(0),
  addresses: z.array(createAddressSchema(t)).default([]),
  bankAccounts: z.array(z.any()).optional(),
  social: z.array(z.any()).optional(),

  // Status
  userId: z.string().nullable().optional(),
  isActive: z.boolean().default(true),
  note: z.string().max(500, t('error.max_chars', { max: 500 })).optional().or(z.literal(''))
})

export type CustomerInput = z.infer<ReturnType<typeof createCustomerSchema>>
// export type Customer = CustomerInput & { _id: string; createdAt?: number; updatedAt?: number }

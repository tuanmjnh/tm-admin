import { z } from 'zod'
import { createProfileSchema, PushSubscriptionSchema } from './common'

export const createUserSchema = (t: any) => z.object({
  _id: z.string().optional(),
  email: z.string().min(1, t('error.required')).email(t('error.invalid_email')).max(100, t('error.max_chars', { max: 100 })),
  password: z.string().min(6, t('error.min_chars', { min: 6 })).max(50, t('error.max_chars', { max: 50 })).optional().or(z.literal('')),
  username: z.string().min(3, t('error.min_chars', { min: 3 })).max(50, t('error.max_chars', { max: 50 })),

  // User Classification & Link
  type: z.string().default('system'),
  warehouseId: z.string().optional(), // Link to Warehouse
  supplierId: z.string().optional(), // Link to Supplier

  // Profile
  profile: createProfileSchema(t).optional(),

  // Staff Profile (Virtual/Linked)
  staffProfile: z.object({
    positionCode: z.string().optional(),
    workStatus: z.enum(['probation', 'official', 'resigned']).default('probation'),
    jobDescription: z.string().optional()
  }).optional(),

  // Authentication & Security
  salt: z.string().optional(),
  lastLogin: z.coerce.number().optional(),
  lastChangePass: z.coerce.number().optional(),

  // Status
  isActive: z.boolean().default(true),
  isDeleted: z.boolean().default(false),
  deletedAt: z.coerce.number().optional(),

  // FCM & Web Push Subscriptions
  pushSubscriptions: z.array(PushSubscriptionSchema).optional(),

  // History & Audit
  history: z.array(z.any()).optional(),

  // Root user flag
  isRoot: z.boolean().optional(),

  // Authorization
  roleId: z.string().min(1, t('error.required'))
})

export type UserInput = z.infer<ReturnType<typeof createUserSchema>>
// export type User = UserInput & { _id: string; createdAt?: number; updatedAt?: number }

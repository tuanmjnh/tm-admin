import { z } from 'zod'
export const LocalizedStringSchema = z.record(z.string(), z.string()).default({})
export const TagSchema = z.union([
  z.string(),
  z.object({
    title: z.string(),
    slug: z.string()
  })
])

export const createAddressSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  recipientName: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  phone: z.string().min(1, t('error.required')).max(20, t('error.max_chars', { max: 20 })),
  street: z.string().min(1, t('error.required')).max(255, t('error.max_chars', { max: 255 })),
  ward: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  // district: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  city: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  country: z.string().max(100, t('error.max_chars', { max: 100 })).default('Vietnam'),
  isDefault: z.boolean().default(false),
  sort: z.number().default(0)
})

export type AddressSchemaInput = z.infer<ReturnType<typeof createAddressSchema>>

export const createSocialLinkSchema = (t: any) => z.object({
  platform: z.string().min(1, t('error.required')).max(50, t('error.max_chars', { max: 50 })),
  url: z.string().url(t('error.invalid_url')).min(1, t('error.required')).max(255, t('error.max_chars', { max: 255 })),
  icon: z.string().optional(),
  color: z.string().optional(),
  sort: z.number().default(0),
  showInFloat: z.boolean().optional().default(false)
})

export const FileAttachSchema = z.object({
  public_id: z.string().nullable().optional(),
  display_name: z.string().nullable().optional(),
  url: z.string().nullable().optional(),
  thumbnail_url: z.string().nullable().optional(),
  format: z.string().nullable().optional(),
  bytes: z.number().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  created_at: z.number().optional()
})

export const ImageSchema = z.union([z.string(), FileAttachSchema, z.null()]).optional()

export const createBankAccountSchema = (t: any) => z.object({
  bankName: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  number: z.string().max(50, t('error.max_chars', { max: 50 })).optional().or(z.literal('')),
  owner: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  qrCode: ImageSchema,
  isActive: z.boolean().default(true),
  isDefault: z.boolean().default(false),
  sort: z.number().default(0)
})

export const createProfileSchema = (t: any) => z.object({
  fullName: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  phone: z.string().max(20, t('error.max_chars', { max: 20 })).optional().or(z.literal('')),
  avatar: ImageSchema,
  gender: z.enum(['male', 'female', 'other']).optional(),
  birthday: z.coerce.number().optional(),
  address: z.string().max(255, t('error.max_chars', { max: 255 })).optional().or(z.literal('')),
  bio: z.string().max(500, t('error.max_chars', { max: 500 })).optional().or(z.literal('')),
  city: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  country: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  social: z.array(createSocialLinkSchema(t)).optional(),
  bankAccounts: z.array(createBankAccountSchema(t)).optional()
})

export type ProfileSchemaInput = z.infer<ReturnType<typeof createProfileSchema>>

export const createRequiredLocalizedStringSchema = (t: any, max?: number) => z.record(z.string(), z.string()).superRefine((data, ctx) => {
  if (!Object.values(data).some((val) => val && val.trim().length > 0)) {
    Object.keys(data).forEach((key) => {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('error.required'),
        path: [key]
      })
    })

    if (Object.keys(data).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: t('error.required')
      })
    }
  }

  if (max) {
    Object.entries(data).forEach(([key, val]) => {
      if (val && val.length > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t('error.max_chars', { max }),
          path: [key]
        })
      }
    })
  }
}).default({})

export const LocalizedArraySchema = z.record(z.string(), z.array(z.string())).default({})

export const createLocalizedStringSchema = (t: any, max?: number) => z.record(z.string(), z.string()).superRefine((data, ctx) => {
  if (max) {
    Object.entries(data).forEach(([key, val]) => {
      if (val && val.length > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t('error.max_chars', { max }),
          path: [key]
        })
      }
    })
  }
}).default({})

export const AuthorSnapshotSchema = z.object({
  userId: z.string(),
  name: z.string(),
  avatar: z.string().optional().nullable(),
  url: z.string().optional().nullable()
})

export const SourceSchema = z.object({
  name: z.string(),
  url: z.string().optional(),
  license: z.string().optional()
})

export const PushSubscriptionSchema = z.object({
  endpoint: z.string().optional(),
  keys: z.object({
    p256dh: z.string(),
    auth: z.string()
  }).optional(),
  fcmToken: z.string().optional(),
  deviceType: z.string().optional(),
  createdAt: z.number().optional()
})

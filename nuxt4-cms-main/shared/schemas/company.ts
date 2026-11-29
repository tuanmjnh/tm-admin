import { LocalizedStringSchema, LocalizedArraySchema, createRequiredLocalizedStringSchema, createBankAccountSchema, createSocialLinkSchema, ImageSchema } from './common'
import { z } from 'zod'

export const createCompanySchema = (t: any) => z.object({
  name: createRequiredLocalizedStringSchema(t, 100),
  shortName: LocalizedStringSchema.optional().superRefine((data, ctx) => {
    if (data) {
      Object.entries(data).forEach(([key, val]) => {
        if (val && val.length > 50) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 50 }), path: [key] })
        }
      })
    }
  }),
  slogan: LocalizedStringSchema.optional().superRefine((data, ctx) => {
    if (data) {
      Object.entries(data).forEach(([key, val]) => {
        if (val && val.length > 200) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 200 }), path: [key] })
        }
      })
    }
  }),
  badge: LocalizedStringSchema.optional().superRefine((data, ctx) => {
    if (data) {
      Object.entries(data).forEach(([key, val]) => {
        if (val && val.length > 100) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 100 }), path: [key] })
        }
      })
    }
  }),
  desc: LocalizedStringSchema.optional().superRefine((data, ctx) => {
    if (data) {
      Object.entries(data).forEach(([key, val]) => {
        if (val && val.length > 1000) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 1000 }), path: [key] })
        }
      })
    }
  }),
  address: z.array(z.object({
    address: LocalizedStringSchema.superRefine((data, ctx) => {
      if (data) {
        Object.entries(data).forEach(([key, val]) => {
          if (val && val.length > 255) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 255 }), path: [key] })
          }
        })
      }
    }),
    isDefault: z.boolean().default(false),
    sort: z.number().default(0)
  })).optional(),
  phone: z.string().max(20, t('error.max_chars', { max: 20 })).optional(),
  fax: z.string().max(20, t('error.max_chars', { max: 20 })).optional(),
  email: z.string().email().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal('')),
  hotline: z.string().max(20, t('error.max_chars', { max: 20 })).optional(),
  website: z.string().url().max(255, t('error.max_chars', { max: 255 })).optional().or(z.literal('')),
  taxCode: z.string().max(20, t('error.max_chars', { max: 20 })).optional(),
  openingHours: LocalizedStringSchema.optional().superRefine((data, ctx) => {
    if (data) {
      Object.entries(data).forEach(([key, val]) => {
        if (val && val.length > 100) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 100 }), path: [key] })
        }
      })
    }
  }),
  mapEmbed: z.string().max(2000, t('error.max_chars', { max: 2000 })).optional(),
  logo: ImageSchema,
  favicon: ImageSchema,
  banner: ImageSchema,
  gallery: z.array(z.union([z.string(), z.any()])).optional(),
  social: z.array(createSocialLinkSchema(t)).optional(),
  seo: z.object({
    title: LocalizedStringSchema.optional().superRefine((data, ctx) => {
      if (data) {
        Object.entries(data).forEach(([key, val]) => {
          if (val && val.length > 100) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 100 }), path: [key] })
          }
        })
      }
    }),
    description: LocalizedStringSchema.optional().superRefine((data, ctx) => {
      if (data) {
        Object.entries(data).forEach(([key, val]) => {
          if (val && val.length > 255) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: t('error.max_chars', { max: 255 }), path: [key] })
          }
        })
      }
    }),
    keywords: LocalizedArraySchema.optional(),
    image: ImageSchema,
    ogType: z.string().optional(),
    robots: z.string().optional()
  }).optional(),
  bankAccounts: z.array(createBankAccountSchema(t)).optional()
})

export type CompanyInput = z.infer<ReturnType<typeof createCompanySchema>>

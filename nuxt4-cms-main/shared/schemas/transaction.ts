import { z } from 'zod'
import { REF_MODELS, PAYMENT_METHODS, TRANSACTION_SOURCES, PARTNER_TYPES } from '../utils/constants'

export const createTransactionSchema = (t: (key: string, params?: any) => string) => z.object({
  amount: z.number().positive(t('error.amount_positive')),
  type: z.enum(['in', 'out']),
  category: z.string().min(1, t('error.required')),
  source: z.enum(TRANSACTION_SOURCES).optional().default('admin'),
  method: z.enum(PAYMENT_METHODS),
  referenceId: z.string().max(50, t('error.max_chars', { max: 50 })).optional().or(z.literal('')),
  referenceCode: z.string().max(50, t('error.max_chars', { max: 50 })).optional().or(z.literal('')),
  referenceModel: z.enum(REF_MODELS).optional().default('None'),
  partnerId: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  partnerName: z.string().optional(),
  partnerType: z.enum(PARTNER_TYPES).optional(),
  partnerAvatar: z.string().optional(),
  note: z.string().max(500, t('error.max_chars', { max: 500 })).optional()
}).superRefine((data, ctx) => {
  const debtCategories = ['sale', 'debt_collection', 'purchase', 'debt_payment']
  if (debtCategories.includes(data.category)) {
    // If no referenceId AND no referenceCode, then it's an error
    if (!data.referenceId && !data.referenceCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['referenceCode'],
        message: t('error.required')
      })
    }
  }
})

export type TransactionInput = z.infer<ReturnType<typeof createTransactionSchema>>

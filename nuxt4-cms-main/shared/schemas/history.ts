import { z } from 'zod'

export const createHistorySchema = (t: any) => z.object({
  _id: z.string().optional(),
  docId: z.string().min(1, t('error.required')),
  modelName: z.string().min(1, t('error.required')),
  appName: z.string().min(1, t('error.required')),
  ip: z.string().optional(),
  by: z.object({
    _id: z.string().min(1, t('error.required')),
    name: z.string().optional(),
    username: z.string().optional(),
    avatar: z.string().optional()
  }),
  at: z.number(),
  action: z.string().min(1, t('error.required')),
  changes: z.any().optional()
})

export type HistoryInput = z.infer<ReturnType<typeof createHistorySchema>>

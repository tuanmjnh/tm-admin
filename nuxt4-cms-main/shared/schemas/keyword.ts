import { z } from 'zod'

export const KeywordType = ['tag', 'keyword', 'hashtag'] as const
export type KeywordType = typeof KeywordType[number]

export const KeywordScope = ['item', 'content', 'share'] as const
export type KeywordScope = typeof KeywordScope[number]

export const createKeywordSchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: z.string().min(1, t('error.required')).max(100, t('error.max_chars', { max: 100 })),
  slug: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  type: z.enum(KeywordType).default('tag'),
  scope: z.enum(KeywordScope).default('share'),
  description: z.string().max(500, t('error.max_chars', { max: 500 })).optional(),
  color: z.string().default('#3B82F6'),
  count: z.coerce.number().default(0),
  isDeleted: z.boolean().default(false)
})

export type KeywordInput = z.infer<ReturnType<typeof createKeywordSchema>>

import { z } from 'zod'

export const broadcastNotificationSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')).max(150, t('error.max_chars', { max: 150 })),
  message: z.string().min(1, t('error.required')).max(1000, t('error.max_chars', { max: 1000 })),
  type: z.string().default('system'),
  priority: z.enum(['low', 'normal', 'high']).default('normal'),
  actionUrl: z.string().max(255, t('error.max_chars', { max: 255 })).optional().or(z.literal('')),
  recipientType: z.enum(['all', 'role', 'users']).default('all'),
  roles: z.array(z.string()).optional(),
  userIds: z.string().optional(),
  excludeUserIds: z.string().optional(),
  data: z.any().optional(),
  correlationId: z.string().optional(),
  expiresAt: z.number().optional()
}).superRefine((data, ctx) => {
  if (data.recipientType === 'role' && (!data.roles || data.roles.length === 0)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: t('error.required'),
      path: ['roles']
    })
  }
  if (data.recipientType === 'users' && !data.userIds) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: t('error.required'),
      path: ['userIds']
    })
  }
})

export type BroadcastNotificationInput = z.infer<ReturnType<typeof broadcastNotificationSchema>>

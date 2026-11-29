import { z } from 'zod'

export const createConnectSchema = (t: any) => z.object({
  title: z.string().min(1, t('error.required')),
  key: z.string().min(1, t('error.required')),
  provider: z.string().min(1, t('error.required')),
  clientID: z.string().optional().nullable(),
  credentials: z.record(z.string(), z.any()).optional().nullable(),
  authUri: z.string().optional().nullable(),
  redirectUris: z.array(z.string()).default([]),
  profile: z.record(z.string(), z.any()).optional().nullable(),
  config: z.record(z.string(), z.any()).optional().nullable(),
  sort: z.coerce.number().default(0)
})

export type ConnectInput = z.infer<ReturnType<typeof createConnectSchema>>

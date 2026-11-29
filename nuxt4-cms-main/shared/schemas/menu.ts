import { z } from 'zod'
import { LocalizedStringSchema, createRequiredLocalizedStringSchema } from './common'

export const MenuPermissionType = ['public', 'guest', 'auth', 'auth_roles'] as const
export type MenuPermissionType = typeof MenuPermissionType[number]

export const MenuSettingsSchema = z.object({
  autoAddPages: z.boolean().default(false),
  showTitle: z.boolean().default(false),
  defaultVisible: z.boolean().default(true),
  permissionType: z.enum(MenuPermissionType).default('public'),
  defaultRoles: z.array(z.string()).default([])
})

export const createMenuSchema = (t: any) => z.object({
  _id: z.string().optional(),
  title: createRequiredLocalizedStringSchema(t),
  slug: LocalizedStringSchema.optional(),
  position: z.string().min(1, t('error.required')),
  isActive: z.boolean().default(true),
  sort: z.coerce.number().default(0),
  isDeleted: z.boolean().default(false),
  settings: MenuSettingsSchema.default({
    autoAddPages: false,
    showTitle: false,
    defaultVisible: true,
    permissionType: 'public',
    defaultRoles: []
  }),
  items: z.array(z.any()).optional() // Types for items can be complex, using any for now or specific MenuItemSchema later
})

export type MenuInput = z.infer<ReturnType<typeof createMenuSchema>>

export const createMenuItemSchema = (t: any) => z.object({
  _id: z.string().optional(),
  menu: z.string().optional(),
  pid: z.string().nullable().optional(), // Parent ID
  title: createRequiredLocalizedStringSchema(t),
  type: z.string().default('url'),
  url: LocalizedStringSchema.optional(),
  refId: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  target: z.string().default('_self'),
  icon: z.string().optional(),
  cssClass: z.string().max(100, t('error.max_chars', { max: 100 })).optional(),
  sort: z.coerce.number().default(0),
  isVisible: z.boolean().default(true),
  permission: z.object({
    type: z.enum(MenuPermissionType).default('public'),
    roles: z.array(z.string()).default([])
  }).default({ type: 'public', roles: [] })
})

export type MenuItemInput = z.infer<ReturnType<typeof createMenuItemSchema>>

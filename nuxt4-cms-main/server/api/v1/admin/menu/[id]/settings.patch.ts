import { z } from 'zod'
import { Menu } from '~~/server/models/Menu'

const settingsSchema = z.object({
  autoAddPages: z.boolean(),
  showTitle: z.boolean(),
  defaultVisible: z.boolean(),
  permissionType: z.enum(['public', 'guest', 'auth', 'auth_roles']),
  defaultRoles: z.array(z.string())
})

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id)
      throw createError({ statusCode: 400, message: 'ID required', statusMessage: 'error.validation' })

    const body = await readBody(event)
    const settings = settingsSchema.parse(body)
    const currentUser = event.context.user

    const menu = await Menu.findByIdAndUpdate(
      id,
      {
        $set: { settings },
        $push: {
          history: {
            at: Date.now(),
            by: currentUser.userId,
            ip: getRequestIP(event, { xForwardedFor: true }) || null,
            action: 'update_settings'
          }
        }
      },
      { returnDocument: 'after' }
    )

    if (!menu)
      throw createError({ statusCode: 404, message: 'Menu not found', statusMessage: 'error.not_found' })

    return { success: true, data: menu }
  } catch (error: any) {
    if (error.name === 'ZodError') throw createError({ statusCode: 400, message: error.errors, statusMessage: 'error.validation' })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

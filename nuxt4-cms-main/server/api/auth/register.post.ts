import { z } from 'zod'
import { userService } from '~~/server/services/user.service'

const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  username: z.string().min(3, 'Username must be at least 3 characters').regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores and dashes'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(2, 'Name must be at least 2 characters'),
  role: z.string().optional()
})

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    const body = await readBody(event)
    const data = registerSchema.parse(body)
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined

    const newUser = await userService.register(
      data,
      currentUser?.permissions,
      currentUser?.userId,
      ip
    )

    return {
      success: true,
      data: {
        user: {
          id: newUser._id.toString(),
          email: newUser.email,
          username: newUser.username,
          profile: newUser.profile,
          roleId: newUser.roleId
        }
      }
    }
  } catch (error: any) {
    if (error.name === 'ZodError')
      throw createError({ statusCode: 400, message: 'Validation error', statusMessage: 'error.validation', data: error.errors })
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

import { userService } from '~~/server/services/user.service'
import { configService } from '~~/server/services/config.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'User ID is required' })

    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

    // Use configured password or generate random
    const configuredPassword = configService.get('password_reset')
    const newPassword = configuredPassword ? configuredPassword : Math.random().toString(36).slice(-8)
    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    const { password } = await userService.resetPassword(id, newPassword, currentUser.userId, ip)

    // In a real app, send email here.
    // Since we don't have email setup info, we return the password so the admin can give it to the user.
    return { success: true, newPassword: password }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

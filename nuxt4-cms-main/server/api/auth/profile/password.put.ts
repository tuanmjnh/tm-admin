import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    // Get user from context (set by auth middleware)
    const currentUser = event.context.user

    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    const body = await readBody(event)
    const { currentPassword, newPassword } = body

    if (!currentPassword || !newPassword)
      throw createError({ statusCode: 400, message: 'Current password and new password are required', statusMessage: 'error.validation' })

    const ip = getRequestIP(event, { xForwardedFor: true })
    await userService.changePassword(currentUser.userId, currentPassword, newPassword, ip)

    return { success: true, message: 'Password updated successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

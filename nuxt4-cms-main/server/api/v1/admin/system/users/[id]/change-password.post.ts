import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'User ID is required' })
    const body = await readBody(event)
    // TODO: Add password strength validation if critical
    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Unauthorized' })

    const ip = getRequestIP(event, { xForwardedFor: true }) || undefined
    await userService.resetPassword(id, body.password, currentUser.userId, ip)

    return { success: true }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

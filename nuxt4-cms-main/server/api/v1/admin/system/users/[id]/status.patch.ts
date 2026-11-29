import { User } from '~~/server/models/User'

export default defineEventHandler(async (event) => {
  try {
    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.validation', message: 'User ID is required' })

    const body = await readBody(event)
    const { isActive } = body

    if (typeof isActive !== 'boolean')
      throw createError({
        statusCode: 400,
        statusMessage: 'error.validation',
        message: 'isActive status is required and must be a boolean'
      })

    const currentUser = event.context.user
    const user = await User.findById(id)
    if (!user) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'User not found' })
    user.isActive = isActive

    // History
    if (!user.history) user.history = []
    user.history.push({
      at: Date.now(),
      by: currentUser.userId,
      ip: getRequestIP(event, { xForwardedFor: true }) || null,
      action: isActive ? 'unlock_user' : 'lock_user'
    })

    await user.save()

    return { success: true, isActive: user.isActive }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

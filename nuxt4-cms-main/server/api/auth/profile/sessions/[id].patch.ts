import { sessionService } from '~~/server/services/session.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, message: 'Session ID required' })

    await sessionService.revokeSession(currentUser.userId, id)

    return { success: true, message: 'Session revoked successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

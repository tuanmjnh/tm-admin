import { sessionService } from '~~/server/services/session.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    await sessionService.revokeAllOtherSessions(currentUser.userId, currentUser.sessionId)

    return { success: true, message: 'All other sessions revoked successfully' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

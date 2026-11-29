import { sessionService } from '~~/server/services/session.service'

export default defineEventHandler(async (event) => {
  try {
    const userId = getRouterParam(event, 'id')
    if (!userId) throw createError({ statusCode: 400, statusMessage: 'error.user_not_found', message: 'User ID is required' })

    const body = await readBody(event)
    const { sessionId, all } = body || {}

    if (sessionId) {
      await sessionService.revokeSession(userId, sessionId)
    } else if (all) {
      await sessionService.revokeAllUserSessions(userId)
    } else {
      throw createError({ statusCode: 400, statusMessage: 'error.invalid_input', message: 'Session ID or "all" flag is required' })
    }

    return { success: true }
  } catch (e: any) {
    if (e.statusCode) throw e
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: e.message })
  }
})

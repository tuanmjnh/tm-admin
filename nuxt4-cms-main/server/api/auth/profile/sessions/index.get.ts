import { sessionService } from '~~/server/services/session.service'

export default defineEventHandler(async (event) => {
  try {
    const currentUser = event.context.user
    if (!currentUser) throw createError({ statusCode: 401, message: 'Not authenticated', statusMessage: 'error.unauthorized' })

    const query = getQuery(event)
    const limit = Number(query.limit) || 10
    const cursor = query.cursor as string
    const status = query.status !== undefined ? query.status === 'true' : true // Default to active sessions

    const sessions = await sessionService.getUserSessions(currentUser.userId)

    const items = sessions.map((session: any) => ({
      ...session,
      isCurrent: session._id.toString() === currentUser.sessionId
    }))

    return { success: true, data: { items, currentSessionId: currentUser.sessionId } }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: error.message, statusMessage: 'error.server_error' })
  }
})

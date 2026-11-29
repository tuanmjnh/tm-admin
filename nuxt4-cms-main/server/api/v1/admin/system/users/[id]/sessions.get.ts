import { UserSession } from '~~/server/models/UserSession'

export default defineEventHandler(async (event) => {
  try {
    const userId = event.context.params?.id
    // Fetch all sessions for this user
    const sessions = await UserSession.find({ user: userId })
      .sort({ isActive: -1, lastActiveAt: -1 }) // Active first, then recent
      .lean()

    const items = sessions.map((session: any) => ({
      ...session,
      isCurrent: session._id.toString() === event.context.user?.sessionId
    }))

    return {
      success: true,
      data: {
        items,
        currentSessionId: event.context.user?.sessionId
      }
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

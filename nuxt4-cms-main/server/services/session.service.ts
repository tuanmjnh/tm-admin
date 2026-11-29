/**
 * Session Service - Handles user session tracking and revocation
 */

import { UserSession } from '~~/server/models/UserSession'

export const sessionStatusCache = new Map<string, { isActive: boolean, timestamp: number }>()

export const sessionService = {
  async getUserSessions(userId: string) {
    return await UserSession.find({ user: userId }).sort({ lastActiveAt: -1 }).lean()
  },

  async revokeSession(userId: string, sessionId: string) {
    await UserSession.updateOne({ _id: sessionId, user: userId }, { isActive: false, revokedAt: Date.now() })
    sessionStatusCache.delete(sessionId)
  },

  async updateSessionName(userId: string, sessionId: string, displayName: string) {
    await UserSession.updateOne({ _id: sessionId, user: userId }, { displayName })
  },

  async revokeAllOtherSessions(userId: string, currentSessionId: string) {
    await UserSession.updateMany(
      { user: userId, _id: { $ne: currentSessionId }, isActive: true },
      { isActive: false, revokedAt: Date.now() }
    )
    // Clear all except current? Easier to clear cache entirely or selectively.
    sessionStatusCache.clear()
  },

  async revokeAllUserSessions(userId: string) {
    await UserSession.updateMany(
      { user: userId, isActive: true },
      { isActive: false, revokedAt: Date.now() }
    )
    // Clear all cache to be safe as we can't easily filter by userId in the current cache structure
    sessionStatusCache.clear()
  },

  updateCache(sessionId: string, isActive: boolean) {
    sessionStatusCache.set(sessionId, { isActive, timestamp: Date.now() })
  },

  async deleteSession(userId: string, sessionId: string) {
    await UserSession.deleteOne({ _id: sessionId, user: userId })
    sessionStatusCache.delete(sessionId)
  },

  async deleteAllUserSessions(userId: string) {
    await UserSession.deleteMany({ user: userId })
    sessionStatusCache.clear()
  },

  async logoutByToken(refreshToken: string) {
    if (refreshToken) {
      const session = await UserSession.findOne({ refreshToken }).select('_id')
      await UserSession.updateOne({ refreshToken }, { isActive: false, revokedAt: Date.now() })
      if (session) {
        sessionStatusCache.delete(session._id.toString())
      }
    }
  }
}

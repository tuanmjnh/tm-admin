/**
 * API: Get User Notifications
 * GET /api/v1/notifications
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    // Check authentication
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required (API)' })

    const query = getQuery(event)
    const limit = Number(query.limit) || 20
    const cursor = query.cursor as string
    const unreadOnly = query.unreadOnly === 'true'
    const type = query.type as string
    const priority = query.priority as string
    const search = query.q as string

    const result = await notificationService.getUserNotifications(user.userId, {
      cursor,
      limit,
      unreadOnly,
      type,
      priority,
      search
    })

    return {
      success: true,
      ...result
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

/**
 * API: Mark All Notifications as Read
 * POST /api/v1/notifications/read-all
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    // Check authentication
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    const count = await notificationService.markAllAsRead(user.userId.toString())

    return { success: true, message: `Marked ${count} notifications as read`, count }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

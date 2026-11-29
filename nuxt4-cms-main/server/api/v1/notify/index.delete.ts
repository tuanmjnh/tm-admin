/**
 * API: Delete Multiple Notifications (User)
 * DELETE /api/v1/notify
 * Body: { ids: string[] }
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required (API)' })

    const body = await readBody(event)
    const { ids } = body

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'No IDs provided for deletion' })
    }

    const result = await notificationService.deleteUserNotifications(user.userId, ids)

    return {
      success: true,
      message: `Deleted ${result.deletedCount} notifications`,
      deletedCount: result.deletedCount
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

/**
 * API: Get Notification Stats
 * GET /api/v1/admin/notifications/stats
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    // Strict Admin Check
    // if (!user || (!user.isRoot && !user.roles?.some((r: any) => r.title === 'Admin' || r.title === 'Root')))
    //   throw createError({ statusCode: 403, statusMessage: 'error.forbidden', message: 'Access denied' })

    const stats = await notificationService.getStats()

    return { success: true, data: stats }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

/**
 * API: Mark Notification as Read
 * PATCH /api/v1/notifications/:id/read
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    // Check authentication
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'Notification ID is required' })

    const result = await notificationService.markAsRead(id, user.userId.toString())

    if (!result) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Notification not found or not owned by user' })

    return { success: true, message: 'Notification marked as read' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

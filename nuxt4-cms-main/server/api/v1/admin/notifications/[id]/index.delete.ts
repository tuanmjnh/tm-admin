/**
 * API: Delete Notification
 * DELETE /api/v1/admin/notifications/:id
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    // Strict Admin Check
    // if (!user || (!user.isRoot && !user.roles?.some((r: any) => r.title === 'Admin' || r.title === 'Root')))
    //   throw createError({ statusCode: 403, statusMessage: 'error.forbidden', message: 'Access denied' })

    const id = getRouterParam(event, 'id')
    if (!id) throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'ID is required' })

    const success = await notificationService.delete(id)

    if (!success) throw createError({ statusCode: 404, statusMessage: 'error.not_found', message: 'Notification not found' })

    return { success: true, message: 'Notification deleted' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

/**
 * API: Send Broadcast Notification
 * POST /api/v1/admin/notifications/broadcast
 */

import { notificationService } from '~~/server/services/notification.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    // Strict Admin Check
    // if (!user || (!user.isRoot && !user.roles?.some((r: any) => r.title === 'Admin' || r.title === 'Root')))
    //   throw createError({ statusCode: 403, statusMessage: 'error.forbidden', message: 'Access denied' })

    const body = await readBody(event)

    if (!body.title || !body.message) throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'Title and message are required' })

    // Use the broadcast service which handles recipient resolution
    const result = await notificationService.broadcast({
      title: body.title,
      message: body.message,
      actionUrl: body.actionUrl,
      type: body.type || 'system',
      priority: body.priority || 'normal',
      recipientType: body.recipientType || (body.userIds && body.userIds.length > 0 ? 'users' : 'all'),
      roles: body.roles,
      userIds: body.userIds,
      excludeUserIds: body.excludeUserIds,
      correlationId: body.correlationId,
      data: body.data,
      expiresAt: body.expiresAt
    })
    // for (let i = 0; i < 50; i++) {
    //   await new Promise((resolve) => setTimeout(resolve, 500))
    //   await notificationService.broadcast({
    //     title: body.title + i,
    //     message: body.message,
    //     actionUrl: body.actionUrl,
    //     type: body.type || 'system',
    //     priority: body.priority || 'normal',
    //     recipientType: body.recipientType || (body.userIds && body.userIds.length > 0 ? 'users' : 'all'),
    //     roles: body.roles,
    //     userIds: body.userIds,
    //     excludeUserIds: body.excludeUserIds,
    //     correlationId: `admin_broadcast_${Date.now()}`,
    //     data: body.data,
    //     expiresAt: body.expiresAt
    //   })
    // }
    return { success: true, message: `Broadcast queued for ${result.sentCount} users` }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

/**
 * API: Unsubscribe from Web Push Notifications
 * POST /api/v1/notifications/unsubscribe
 */

import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    const body = await readBody(event)
    const { endpoint, fcmToken } = body
    const identifier = endpoint || fcmToken

    if (!identifier) throw createError({ statusCode: 400, statusMessage: 'error.bad_request', message: 'Endpoint or FCM Token is required' })

    const result = await userService.removePushSubscription(user.userId, identifier)

    return { success: true, message: 'Successfully unsubscribed from push notifications', removed: result.modifiedCount > 0 }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

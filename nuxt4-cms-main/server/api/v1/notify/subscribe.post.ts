/**
 * API: Subscribe to Web Push Notifications
 * POST /api/v1/notifications/subscribe
 */

import { userService } from '~~/server/services/user.service'

export default defineEventHandler(async (event) => {
  try {
    const user = event.context.user
    if (!user || !user.userId) throw createError({ statusCode: 401, statusMessage: 'error.unauthorized', message: 'Authentication required' })

    const body = await readBody(event)
    const { deviceType, ...subscriptionData } = body

    // Normalize: if FCM token is provided directly in body, or nested subscription object
    const finalSubscription = body.subscription || subscriptionData

    await userService.addPushSubscription(user.userId, finalSubscription, deviceType)

    return { success: true, message: 'Successfully subscribed to push notifications' }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, statusMessage: 'error.server_error', message: error.message })
  }
})

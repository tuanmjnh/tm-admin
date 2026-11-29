/**
 * Push Service - Handles low-level notification delivery (Web Push, FCM, etc.)
 */

import webpush, { type RequestOptions } from 'web-push'
import { configService } from '~~/server/services/config.service'
import { User } from '~~/server/models/User'
import { userService } from '~~/server/services/user.service'
import { firebaseNotificationService } from '~~/server/services/notification.firebase.service'

/**
 * Configure web-push with VAPID keys from configService
 */
function configureWebPush() {
  const isEnabled = configService.get('notification_enabled', false)
  if (!isEnabled) return false

  const vapidPublicKey = configService.get('vapid_public_key')
  const vapidPrivateKey = configService.get('vapid_private_key')
  const vapidSubject = configService.get('vapid_subject')

  if (!vapidPublicKey || !vapidPrivateKey) {
    console.warn('⚠️  VAPID keys not configured in System Config. Web Push notifications will not work.')
    return false
  }

  try {
    webpush.setVapidDetails(
      vapidSubject || 'mailto:admin@example.com',
      vapidPublicKey,
      vapidPrivateKey
    )
    return true
  } catch (error) {
    console.error('❌ Failed to configure Web Push:', error)
    return false
  }
}

export const pushService = {
  /**
   * Send Web Push notification to all user's devices
   */
  async sendWebPushToUser(userId: string, options: any): Promise<void> {
    try {
      const provider = configService.get('notification_provider', 'mongodb')

      const user = await User.findById(userId).select('pushSubscriptions').lean()
      if (!user || !user.pushSubscriptions || user.pushSubscriptions.length === 0) {
        return
      }

      const payload: any = {
        title: options.title,
        body: options.body,
        icon: options.icon || '/pwa-192x192.png',
        badge: options.badge || '/favicon.ico',
        image: options.image,
        url: options.url || '/',
        data: options.data || {},
        requireInteraction: options.requireInteraction || false,
        silent: options.silent || false,
        timestamp: Date.now()
      }

      const pushOptions: RequestOptions = {
        TTL: 24 * 60 * 60, // 24 hours
        urgency: options.requireInteraction ? 'high' : 'normal'
      }

      // Send to all subscriptions based on their type and provider
      const results = await Promise.allSettled(
        user.pushSubscriptions.map(async (subscription: any) => {
          try {
            // 1. If it's an FCM Token and provider is Firebase
            if (subscription.fcmToken && provider === 'firebase') {
              return await firebaseNotificationService.sendPush(subscription.fcmToken, payload)
            }

            // 2. Otherwise use standard Web Push (if keys available)
            if (subscription.endpoint && subscription.keys?.p256dh) {
              if (!configureWebPush()) return

              await webpush.sendNotification(
                {
                  endpoint: subscription.endpoint,
                  keys: {
                    p256dh: subscription.keys.p256dh,
                    auth: subscription.keys.auth
                  }
                },
                JSON.stringify(payload),
                pushOptions
              )
              return { success: true, endpoint: subscription.endpoint }
            }
          } catch (error: any) {
            // Handle expired or invalid subscriptions
            // FCM: 'messaging/registration-token-not-registered'
            // Web Push: 410 (Gone) or 404 (Not Found)
            const errorCode = error.code || error.errorInfo?.code
            const statusCode = error.statusCode || error.errorInfo?.httpStatusCode

            if (statusCode === 410 || statusCode === 404 || errorCode === 'messaging/registration-token-not-registered') {
              const identifier = subscription.fcmToken || subscription.endpoint
              console.log(`🗑️  Removing expired subscription: ${identifier}`)
              await userService.removePushSubscription(userId, identifier)
            } else {
              console.error('❌ Push error:', errorCode || error.message)
            }
            throw error
          }
        })
      )

      const successful = results.filter(r => r.status === 'fulfilled').length
      const failed = results.filter(r => r.status === 'rejected').length

      if (successful > 0 || failed > 0) {
        console.log(`📤 Web Push sent to ${userId}: ${successful} successful, ${failed} failed`)
      }
    } catch (error) {
      console.error('❌ Error sending Web Push:', error)
    }
  }
}

import { configService } from '~~/server/services/config.service'
import { firebaseNotificationService } from '~~/server/services/notification.firebase.service'
import { mongodbNotificationService } from '~~/server/services/notification.mongodb.service'

export const inboxService = {
  /**
   * Get user notifications with pagination
   */
  async getUserNotifications(userId: string, options: any = {}) {
    const provider = configService.get('notification_provider', 'firebase')

    if (provider === 'firebase') {
      return await firebaseNotificationService.getUserNotifications(userId, options)
    }

    return await mongodbNotificationService.getUserNotifications(userId, options)
  },

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    const provider = configService.get('notification_provider', 'firebase')

    if (provider === 'firebase') {
      return await firebaseNotificationService.markAsRead(notificationId, userId)
    }

    return await mongodbNotificationService.markAsRead(notificationId, userId)
  },

  /**
   * Mark all notifications as read for a user
   */
  async markAllAsRead(userId: string): Promise<number> {
    const provider = configService.get('notification_provider', 'firebase')

    if (provider === 'firebase') {
      return await firebaseNotificationService.markAllAsRead(userId)
    }

    return await mongodbNotificationService.markAllAsRead(userId)
  },

  /**
   * Delete multiple notifications for a user
   */
  async deleteUserNotifications(userId: string, ids: string[]) {
    const provider = configService.get('notification_provider', 'firebase')

    if (provider === 'firebase') {
      return { deletedCount: await firebaseNotificationService.deleteNotifications(userId, ids) }
    }

    return await mongodbNotificationService.deleteNotifications(userId, ids)
  }
}

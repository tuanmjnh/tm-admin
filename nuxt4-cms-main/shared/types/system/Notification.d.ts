export { }

declare global {
  namespace Models {
    interface NotificationActor {
      _id: string
      name: string
      username: string
      avatar?: string
    }

    interface Notification {
      _id: string
      recipientId: string | User
      taskId: string | NotificationTask
      isRead: boolean
      createdAt: number
      updatedAt: number
    }

    interface NotificationTask {
      _id: string
      title: string
      message: string
      type: string
      sender?: NotificationActor
      recipientType: 'all' | 'role' | 'users'
      targetRoles?: string[]
      actionUrl?: string
      correlationId?: string
      priority?: 'low' | 'normal' | 'high'
      data?: Record<string, any>
      stats?: {
        totalSent: number
        totalRead: number
      }
      expiresAt?: number
      createdAt?: number
      updatedAt?: number
    }
  }
  namespace Notification {
    interface CreateNotificationDTO {
      senderId: string
      recipientId: string
      type: string
      title: string
      message: string
      actionUrl?: string
      data?: Record<string, any>
      priority?: 'low' | 'normal' | 'high'
      correlationId?: string
      expiresAt?: number
    }

    interface BroadcastNotificationDTO {
      title: string
      message: string
      type: string
      priority?: 'low' | 'normal' | 'high'
      actionUrl?: string
      data?: Record<string, any>
      recipientType: 'all' | 'role' | 'users'
      roles?: string[]
      userIds?: string[]
      excludeUserIds?: string[]
      correlationId?: string
      expiresAt?: number
    }

    interface SendWebPushOptions {
      title: string
      body: string
      icon?: string
      badge?: string
      image?: string
      url?: string
      data?: Record<string, any>
      requireInteraction?: boolean
      silent?: boolean
    }
  }
}

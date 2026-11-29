import { User } from '~~/server/models/User'
import { Role } from '~~/server/models/Role'
import { configService } from '~~/server/services/config.service'
import { pushService } from '~~/server/services/push.service'
import { inboxService } from '~~/server/services/inbox.service'
import { firebaseNotificationService } from '~~/server/services/notification.firebase.service'
import { mongodbNotificationService } from '~~/server/services/notification.mongodb.service'

export const notificationService = {
  // Proxy inbox methods for backward compatibility
  getUserNotifications: inboxService.getUserNotifications,
  markAsRead: inboxService.markAsRead,
  markAllAsRead: inboxService.markAllAsRead,
  deleteUserNotifications: inboxService.deleteUserNotifications,

  /**
   * Shortcut to get the correct provider service
   */
  getProvider() {
    const provider = configService.get('notification_provider', 'firebase')
    return provider === 'firebase' ? firebaseNotificationService : mongodbNotificationService
  },

  /**
   * Create notification and send Push to all user's devices
   */
  async createAndSend(dto: any): Promise<any> {
    try {
      const isEnabled = configService.get('notification_enabled', false)
      const isPushEnabled = configService.get('notification_push_enabled', false)
      const isDbEnabled = configService.get('notification_db_enabled', false)
      const provider = configService.get('notification_provider', 'firebase')

      if (!isEnabled) return null
      if (!isPushEnabled && !isDbEnabled) return null

      let taskId = dto.taskId
      let senderSnapshot: Models.NotificationActor | undefined = dto.sender

      // Resolve sender snapshot if missing
      if (!senderSnapshot) {
        let senderId = dto.senderId
        if (!dto.taskId && !senderId) {
          const rootUser = await User.findOne({ isRoot: true }).select('_id name username avatar').lean()
          if (rootUser) {
            senderSnapshot = {
              _id: rootUser._id.toString(),
              name: (rootUser as any).profile?.fullName || rootUser.username || 'System',
              username: rootUser.username,
              avatar: (rootUser as any).profile?.avatar || null
            }
          }
        } else if (senderId) {
          const user = await User.findById(senderId).select('_id username profile').lean()
          if (user) {
            senderSnapshot = {
              _id: user._id.toString(),
              name: (user as any).profile?.fullName || user.username,
              username: user.username,
              avatar: (user as any).profile?.avatar || null
            }
          }
        }
      }

      // 1. Save to DB (Inbox)
      let notification: any = null
      if (isDbEnabled) {
        if (provider === 'firebase') {
          if (!taskId) {
            taskId = await firebaseNotificationService.saveTask({
              title: dto.title,
              message: dto.message,
              type: dto.type,
              sender: senderSnapshot,
              recipientType: 'users',
              actionUrl: dto.actionUrl || '',
              priority: dto.priority || 'normal',
              data: dto.data || {},
              correlationId: dto.correlationId || null,
              expiresAt: dto.expiresAt || null,
              stats: { totalSent: 1, totalRead: 0 }
            })
          }

          const firestoreId = await firebaseNotificationService.saveNotification({
            taskId: taskId || null,
            sender: senderSnapshot || null,
            recipientId: dto.recipientId.toString(),
            title: dto.title,
            message: dto.message,
            actionUrl: dto.actionUrl || '',
            type: dto.type || 'system',
            priority: dto.priority || 'normal',
            data: dto.data || {},
            isRead: false,
            readAt: null
          })
          if (firestoreId) {
            notification = { _id: firestoreId, recipientId: dto.recipientId, isFirebase: true, taskId }
          }
        } else {
          // MongoDB Implementation
          if (!taskId) {
            const task = await mongodbNotificationService.saveTask({
              title: dto.title,
              message: dto.message,
              type: dto.type,
              sender: senderSnapshot,
              recipientType: 'users',
              actionUrl: dto.actionUrl,
              priority: dto.priority || 'normal',
              data: dto.data || {},
              correlationId: dto.correlationId,
              expiresAt: dto.expiresAt,
              stats: { totalSent: 1, totalRead: 0 }
            })
            taskId = task?._id
          }

          if (taskId) {
            notification = await mongodbNotificationService.saveNotification({
              recipientId: dto.recipientId,
              taskId: taskId,
              isRead: false,
              createdAt: Date.now()
            })
          }
        }
      }

      // 2. Send Push
      if (isPushEnabled) {
        await pushService.sendWebPushToUser(dto.recipientId.toString(), {
          title: dto.title,
          body: dto.message,
          url: dto.actionUrl,
          data: {
            notificationId: notification?._id?.toString(),
            type: dto.type,
            ...dto.data
          },
          requireInteraction: dto.priority === 'high'
        })
      }

      return notification
    } catch (error) {
      console.error('❌ Notification Engine Error:', error)
      return null
    }
  },

  /**
   * Send notification to multiple users
   */
  async sendToMultipleUsers(userIds: string[], notification: any): Promise<void> {
    const promises = userIds.map(userId =>
      this.createAndSend({
        ...notification,
        recipientId: userId
      })
    )
    await Promise.allSettled(promises)
  },

  /**
   * Send notification to a specific customer/user
   */
  async sendToCustomer(customerId: string, notification: any): Promise<void> {
    await this.createAndSend({
      ...notification,
      recipientId: customerId
    })
  },

  /**
   * Send notification to all administrative users
   */
  async sendToAdmins(notification: any): Promise<void> {
    const adminRoles = await Role.find({
      code: { $in: ['ADMIN', 'SUPERADMIN', 'ACCOUNTANT', 'MANAGER'] }
    }).select('_id')

    const roleIds = adminRoles.map(r => r._id)
    const adminUsers = await User.find({
      $or: [
        { isRoot: true },
        { roleId: { $in: roleIds } }
      ],
      isActive: true,
      isDeleted: false
    }).select('_id')

    const userIds = adminUsers.map(u => u._id.toString())
    if (userIds.length > 0) {
      const uniqueUserIds = [...new Set(userIds)]
      await this.sendToMultipleUsers(uniqueUserIds, notification)
    }
  },

  /**
   * Broadcast notification to groups of users
   */
  async broadcast(dto: any) {
    try {
      let targetUserIds: string[] = []

      switch (dto.recipientType) {
        case 'all':
          const allUsers = await User.find({ isActive: true, isDeleted: false }).select('_id')
          targetUserIds = allUsers.map(u => u._id.toString())
          break
        case 'role': {
          const roleIds = Array.isArray(dto.roles) ? dto.roles : (dto.roleId ? [dto.roleId] : [])

          const usersInRoles = await User.find({
            roleId: { $in: roleIds },
            isActive: true,
            isDeleted: false
          }).select('_id')

          targetUserIds = usersInRoles.map(u => u._id.toString())
          break
        }
        case 'users':
          targetUserIds = dto.userIds || []
          break
      }

      if (dto.excludeUserIds?.length) {
        targetUserIds = targetUserIds.filter(id => !dto.excludeUserIds!.includes(id))
      }

      const isEnabled = configService.get('notification_enabled', false)
      const isPushEnabled = configService.get('notification_push_enabled', false)
      const isDbEnabled = configService.get('notification_db_enabled', false)

      if (!isEnabled) return { sentCount: 0 }
      if (!isPushEnabled && !isDbEnabled) return { sentCount: 0 }

      let taskId: string | null | undefined
      const provider = configService.get('notification_provider', 'firebase')

      if (isDbEnabled) {
        // Resolve sender snapshot
        let senderSnapshot: Models.NotificationActor | undefined = dto.sender
        if (!senderSnapshot) {
          const rootUser = await User.findOne({ isRoot: true }).select('_id username profile').lean()
          if (rootUser) {
            senderSnapshot = {
              _id: rootUser._id.toString(),
              name: (rootUser as any).profile?.fullName || rootUser.username || 'System',
              username: rootUser.username,
              avatar: (rootUser as any).profile?.avatar || null
            }
          }
        }

        const taskData = {
          title: dto.title,
          message: dto.message,
          type: dto.type,
          sender: senderSnapshot,
          recipientType: dto.recipientType,
          targetRoles: dto.recipientType === 'role' ? dto.roles : [],
          actionUrl: dto.actionUrl || '',
          correlationId: dto.correlationId || null,
          priority: dto.priority || 'normal',
          data: dto.data || {},
          stats: {
            totalSent: targetUserIds.length,
            totalRead: 0
          },
          expiresAt: dto.expiresAt || null
        }

        if (provider === 'firebase') {
          taskId = await firebaseNotificationService.saveTask(taskData)
        } else {
          const task = await mongodbNotificationService.saveTask(taskData)
          taskId = task?._id?.toString()
        }
      }

      if (targetUserIds.length > 0) {
        await this.sendToMultipleUsers(targetUserIds, {
          ...dto,
          taskId
        })
      }
      return { sentCount: targetUserIds.length }
    } catch (e) {
      console.error('❌ Broadcast failed:', e)
      return { sentCount: 0 }
    }
  },

  /**
   * Administrative & Cleanup methods
   */
  async getTasks(options: any = {}) {
    return await this.getProvider().getTasks(options)
  },

  async getTaskDetails(id: string, options: any = {}) {
    return await this.getProvider().getTaskDetails(id, options)
  },

  async delete(ids: string[] | string): Promise<boolean> {
    const targetIds = Array.isArray(ids) ? ids : [ids]
    return await this.getProvider().bulkDelete(targetIds)
  },

  async getStats(): Promise<any> {
    return await this.getProvider().getStats()
  }
}

import mongoose from 'mongoose'
import { NotificationSchema } from '~~/server/models/Notification'
import { NotificationTaskSchema } from '~~/server/models/NotificationTask'
import { configService } from '~~/server/services/config.service'
import { mongoService } from '~~/server/utils/mongo.helper'
import { createConnectionHelper } from '~~/server/utils/mongo.database'

// Removed local state in favor of globalThis (history-service pattern)

export const mongodbNotificationService = {
  /**
   * Gets models for notification logging in a potentially separate DB.
   */
  async getModels() {
    try {
      const uri = configService.get('notification_mongo_uri')
      if (!uri) return { Notification: null, NotificationTask: null } as any

      // Use globalThis to persist connection across HMR/reloads
      const globalNotif = globalThis as any
      if (!globalNotif.__notifConn) {
        globalNotif.__notifConn = null
        globalNotif.__notifUri = null
        globalNotif.__notifModel = null
        globalNotif.__notifTaskModel = null
        globalNotif.__notifLastAttempt = 0
      }

      // If URI changed, reset
      if (globalNotif.__notifUri !== uri) {
        if (globalNotif.__notifConn) {
          await globalNotif.__notifConn.close().catch(() => { })
        }
        globalNotif.__notifConn = null
        globalNotif.__notifModel = null
        globalNotif.__notifTaskModel = null
        globalNotif.__notifUri = uri
        globalNotif.__notifLastAttempt = 0
      }

      // 1. Return if ready
      if (globalNotif.__notifConn && globalNotif.__notifModel && globalNotif.__notifTaskModel && globalNotif.__notifConn.readyState === 1) {
        return { Notification: globalNotif.__notifModel, NotificationTask: globalNotif.__notifTaskModel }
      }

      // 2. Cooldown check (60s)
      const now = Date.now()
      if (globalNotif.__notifLastAttempt && (now - globalNotif.__notifLastAttempt < 60000)) {
        return { Notification: null, NotificationTask: null } as any
      }

      // 3. Try connect
      const dbName = configService.get('notification_mongodb_name')
      const cleanUri = uri.trim()
      globalNotif.__notifLastAttempt = now

      try {
        globalNotif.__notifConn = await createConnectionHelper(cleanUri, dbName, 'Notification')

        globalNotif.__notifConn.on('error', (err: any) => {
          console.error(`[NotificationService] Separate DB disconnected: ${err.message}`)
          globalNotif.__notifConn = null
          globalNotif.__notifModel = null
          globalNotif.__notifTaskModel = null
        })

        globalNotif.__notifModel = globalNotif.__notifConn.model('notifications', NotificationSchema)
        globalNotif.__notifTaskModel = globalNotif.__notifConn.model('notification_tasks', NotificationTaskSchema)

        return { Notification: globalNotif.__notifModel, NotificationTask: globalNotif.__notifTaskModel }
      } catch (e: any) {
        console.error(`[NotificationService] Separate DB Connection Failed: ${e.message}`)
        globalNotif.__notifConn = null
        globalNotif.__notifModel = null
        globalNotif.__notifTaskModel = null
        return { Notification: null, NotificationTask: null } as any
      }
    } catch (error) {
      return { Notification: null, NotificationTask: null } as any
    }
  },

  /**
   * Get user notifications with pagination
   */
  async getUserNotifications(userId: string, options: any = {}) {
    const { cursor, limit = 20, unreadOnly = false, type, priority, search } = options
    const { Notification, NotificationTask } = await this.getModels()

    if (!Notification || !NotificationTask) {
      return { success: true, data: [], total: 0, unreadCount: 0, nextCursor: null }
    }

    const query: any = { recipientId: userId }
    if (unreadOnly) query.isRead = false

    if (type || priority || search) {
      const taskQuery: any = {}
      if (type) taskQuery.type = type
      if (priority) taskQuery.priority = priority
      if (search) {
        taskQuery.$or = [
          { title: { $regex: search, $options: 'i' } },
          { message: { $regex: search, $options: 'i' } }
        ]
      }

      const tasks = await NotificationTask.find(taskQuery).select('_id').lean()
      if (tasks.length === 0) {
        const unreadCount = await Notification.countDocuments({ recipientId: userId, isRead: false })
        return { data: [], nextCursor: null, total: 0, unreadCount }
      }
      query.taskId = { $in: tasks.map((t: any) => t._id) }
    }

    const [result, unreadCount] = await Promise.all([
      mongoService.getPaginationList({
        model: Notification,
        query,
        sort: { createdAt: -1 },
        limit,
        cursor,
        populate: [{ path: 'taskId' }]
      }),
      Notification.countDocuments({ recipientId: userId, isRead: false })
    ])

    return { ...result, unreadCount }
  },

  /**
   * Get all tasks (for Admin)
   */
  async getTasks(options: any = {}) {
    const { cursor, limit = 20, type, priority, search, sort = { createdAt: -1 } } = options
    const { NotificationTask } = await this.getModels()

    if (!NotificationTask) return { data: [], total: 0, nextCursor: null }

    const query: any = {}
    if (type) query.type = type
    if (priority) query.priority = priority
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { message: { $regex: search, $options: 'i' } }
      ]
    }

    const [result, total] = await Promise.all([
      mongoService.getPaginationList({
        model: NotificationTask,
        query,
        sort,
        limit,
        cursor
      }),
      NotificationTask.countDocuments(query)
    ])

    return {
      ...result,
      total
    }
  },

  /**
   * Get Task Details (Task info + Recipients list)
   */
  async getTaskDetails(id: string, options: any = {}) {
    const { cursor, limit = 20 } = options
    const { Notification, NotificationTask } = await this.getModels()
    if (!Notification || !NotificationTask) return null

    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id)
    const taskQuery = isObjectId ? { _id: id } : { correlationId: id }
    const task = await NotificationTask.findOne(taskQuery).lean()
    if (!task) return null

    const taskId = task._id.toString()
    const result = await mongoService.getPaginationList({
      model: Notification,
      query: { taskId },
      sort: { createdAt: -1 },
      limit,
      cursor
    })

    return {
      ...task,
      recipients: result.data,
      nextCursor: result.nextCursor
    }
  },

  /**
   * Save notification to DB
   */
  async saveNotification(data: any) {
    const { Notification } = await this.getModels()
    if (!Notification) return null
    return await Notification.create(data)
  },

  /**
   * Save task to DB
   */
  async saveTask(data: any) {
    const { NotificationTask } = await this.getModels()
    if (!NotificationTask) return null
    return await NotificationTask.create(data)
  },

  /**
   * Mark as read
   */
  async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    const { Notification, NotificationTask } = await this.getModels()
    if (!Notification || !NotificationTask) return false

    try {
      const notif = await Notification.findOne({ _id: notificationId, recipientId: userId })
      if (!notif) return false

      if (!notif.isRead) {
        notif.isRead = true
        await notif.save()

        if (notif.taskId) {
          await NotificationTask.updateOne({ _id: notif.taskId }, { $inc: { 'stats.totalRead': 1 } })
        }
      }
      return true
    } catch (error) {
      console.error('❌ Error marking notification as read:', error)
      return false
    }
  },

  /**
   * Mark all as read
   */
  async markAllAsRead(userId: string): Promise<number> {
    const { Notification, NotificationTask } = await this.getModels()
    if (!Notification || !NotificationTask) return 0

    try {
      const unread = await Notification.find({ recipientId: userId, isRead: false }).select('taskId')
      if (unread.length === 0) return 0

      const result = await Notification.updateMany(
        { recipientId: userId, isRead: false },
        { isRead: true }
      )

      if (result.modifiedCount > 0) {
        const taskCounts: Record<string, number> = {}
        unread.forEach((n: any) => {
          if (n.taskId) {
            const tid = n.taskId.toString()
            taskCounts[tid] = (taskCounts[tid] || 0) + 1
          }
        })

        await Promise.all(Object.keys(taskCounts).map(tid =>
          NotificationTask.updateOne({ _id: tid }, { $inc: { 'stats.totalRead': taskCounts[tid] } })
        ))
      }

      return result.modifiedCount
    } catch (error) {
      console.error('❌ Error marking all notifications as read:', error)
      return 0
    }
  },

  /**
   * Delete notifications
   */
  async deleteNotifications(userId: string, ids: string[]) {
    const { Notification } = await this.getModels()
    if (!Notification) return { deletedCount: 0 }
    return await Notification.deleteMany({
      _id: { $in: ids },
      recipientId: userId
    })
  },

  /**
   * Bulk delete (Admin)
   */
  async bulkDelete(ids: string[]) {
    const { Notification, NotificationTask } = await this.getModels()
    if (!Notification || !NotificationTask) return false

    const result = await NotificationTask.deleteMany({ _id: { $in: ids } })
    if (result.deletedCount > 0) {
      await Notification.deleteMany({ taskId: { $in: ids } })
      return true
    }
    return false
  },

  /**
   * Get Notification Stats
   */
  async getStats(): Promise<any> {
    const { Notification, NotificationTask } = await this.getModels()
    if (!Notification || !NotificationTask) {
      return { total: 0, unread: 0, read: 0, readRate: 0, byType: {} }
    }

    const total = await Notification.countDocuments()
    const unread = await Notification.countDocuments({ isRead: false })
    const read = total - unread
    const byType = await NotificationTask.aggregate([
      { $group: { _id: '$type', count: { $sum: '$stats.totalSent' } } }
    ])

    return {
      total,
      unread,
      read,
      readRate: total > 0 ? Math.round((read / total) * 100) : 0,
      byType: byType.reduce((acc: any, curr: any) => {
        acc[curr._id] = curr.count
        return acc
      }, {})
    }
  }
}

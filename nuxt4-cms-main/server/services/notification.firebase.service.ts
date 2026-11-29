import { createRequire } from 'module'
const require = createRequire(import.meta.url)

import { initializeApp, cert, getApp, getApps, type App } from 'firebase-admin/app'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { configService } from '~~/server/services/config.service'

let firebaseApp: App | null = null

/**
 * Helper to recursively transform Firestore Timestamps to numbers
 */
const transformTimestamps = (data: any): any => {
  if (data === null || data === undefined) return data
  if (Array.isArray(data)) return data.map(transformTimestamps)
  if (typeof data === 'object') {
    // Check if it's a Firestore Timestamp (has toDate method or specific structure)
    if (typeof data.toDate === 'function') {
      return data.toDate().getTime()
    }
    // Handle serialized timestamps if any
    if (data._seconds !== undefined && data._nanoseconds !== undefined) {
      return data._seconds * 1000 + Math.floor(data._nanoseconds / 1000000)
    }
    // Recurse into object
    const result: any = {}
    for (const key in data) {
      result[key] = transformTimestamps(data[key])
    }
    return result
  }
  return data
}
const isAuthError = (error: any) => {
  return error?.message?.includes('16 UNAUTHENTICATED') || error?.code === 16;
}

export const firebaseNotificationService = {
  /**
   * Initialize Firebase Admin SDK
   */
  async init() {
    const globalFirebase = globalThis as any
    if (globalFirebase.__firebaseApp) return globalFirebase.__firebaseApp

    const projectId = configService.get('firebase_project_id')
    const clientEmail = configService.get('firebase_client_email')
    let privateKey = configService.get('firebase_private_key')

    if (!projectId || !clientEmail || !privateKey) {
      console.warn('⚠️ Firebase credentials missing:', { projectId, clientEmail, hasKey: !!privateKey })
      return null
    }

    // Advanced private key cleaning
    privateKey = privateKey.replace(/\\n/g, '\n').replace(/\n/g, '\n').trim().replace(/^['"]|['"]$/g, '')

    if (!privateKey.includes('-----BEGIN PRIVATE KEY-----')) {
      console.error('❌ Invalid Private Key format. Missing headers.')
      return null
    }

    try {
      if (getApps().length > 0) {
        const existingApp = getApps().find(app => app.name === 'notification_app')
        if (existingApp) {
          globalFirebase.__firebaseApp = existingApp
          return existingApp
        }
      }

      globalFirebase.__firebaseApp = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey
        })
      }, 'notification_app')

      console.log(`[${projectId}] Firebase Admin SDK (Firestore-only) initialized.`)
      return globalFirebase.__firebaseApp
    } catch (error) {
      console.error(`[${projectId}] Failed to initialize Firebase Admin SDK:`, error)
      return null
    }
  },

  /**
   * Get Firestore instance
   */
  async getFirestore() {
    const app = await this.init()
    // Explicitly use '(default)' to avoid resolution issues
    return app ? getFirestore(app, '(default)') : null
  },

  /**
   * Get Messaging (FCM) instance
   */
  async getMessaging() {
    const app = await this.init()
    return app ? getMessaging(app) : null
  },

  async saveNotification(notification: any) {
    const db = await this.getFirestore()
    if (!db) return null

    try {
      const docRef = await db.collection('notifications').add({
        ...notification,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      })
      return docRef.id
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error saving to Firestore:', error)
      return null
    }
  },

  /**
   * Save task/broadcast to Firestore
   */
  async saveTask(task: any) {
    const db = await this.getFirestore()
    if (!db) return null

    try {
      const docRef = await db.collection('notification_tasks').add({
        ...task,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      })
      return docRef.id
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error saving task to Firestore:', error)
      return null
    }
  },

  /**
   * Get all tasks (for Admin)
   */
  async getTasks(options: any = {}) {
    const db = await this.getFirestore()
    if (!db) return { success: true, data: [], total: 0, nextCursor: null }

    try {
      const { limit = 20, type, priority, search } = options
      let query: any = db.collection('notification_tasks')

      if (type) query = query.where('type', '==', type)
      if (priority) query = query.where('priority', '==', priority)
      // Firestore doesn't support easy regex search like MongoDB,
      // but we can do a simple prefix search or just skip it if not indexed.
      // For now we'll skip complex search to avoid index requirements.

      const snapshot = await query.orderBy('createdAt', 'desc').limit(limit).get()

      // Get total count (using a separate query for Firestore)
      const countSnapshot = await query.count().get()
      const total = countSnapshot.data().count

      const data = snapshot.docs.map((doc: any) => ({
        _id: doc.id,
        ...transformTimestamps(doc.data())
      }))

      return {
        success: true,
        data,
        total,
        nextCursor: null // Firebase pagination placeholder
      }
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error getting tasks:', error)
      return { success: true, data: [], total: 0, nextCursor: null }
    }
  },

  /**
   * Get Task Details (for Admin)
   */
  async getTaskDetails(taskId: string, options: any = {}) {
    const db = await this.getFirestore()
    if (!db) return null

    try {
      const { limit = 20 } = options

      let taskDoc: any = null
      const taskRef = db.collection('notification_tasks').doc(taskId)
      const taskDocSnap = await taskRef.get()

      if (taskDocSnap.exists) {
        taskDoc = taskDocSnap
      } else {
        // Try searching by correlationId (e.g. admin_broadcast_...)
        const q = await db.collection('notification_tasks')
          .where('correlationId', '==', taskId)
          .limit(1)
          .get()
        if (!q.empty) {
          taskDoc = q.docs[0]
        }
      }

      if (!taskDoc) return null

      const actualTaskId = taskDoc.id

      // Fetch notifications (recipients) for this task
      const snapshot = await db.collection('notifications')
        .where('taskId', '==', actualTaskId)
        .limit(limit)
        .get()

      const recipients = snapshot.docs.map(doc => ({
        _id: doc.id,
        ...transformTimestamps(doc.data())
      }))

      return transformTimestamps({
        _id: actualTaskId,
        ...taskDoc.data(),
        recipients,
        nextCursor: null
      })
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error getting task details:', error)
      return null
    }
  },

  /**
   * Send Push via FCM
   */
  async sendPush(token: string, payload: any) {
    const messaging = await this.getMessaging()
    if (!messaging) return null

    try {
      const response = await messaging.send({
        token,
        notification: {
          title: payload.title,
          body: payload.body
        },
        data: payload.data || {},
        webpush: {
          fcmOptions: {
            link: payload.url
          }
        }
      })
      return response
    } catch (error: any) {
      if (isAuthError(error)) return null
      // Re-throw so the caller (pushService) can handle cleanup (e.g. remove invalid tokens)
      throw error
    }
  },

  /**
   * Get user notifications from Firestore
   */
  async getUserNotifications(userId: string, options: any = {}) {
    const db = await this.getFirestore()
    const defaultReturn = { success: true, data: [], total: 0, unreadCount: 0, nextCursor: null }
    if (!db) return defaultReturn

    try {
      const { limit = 20, unreadOnly = false } = options
      let query = db.collection('notifications').where('recipientId', '==', userId)

      if (unreadOnly) {
        query = query.where('isRead', '==', false)
      }

      // Firestore pagination usually uses startAfter(docSnap), but for simplicity we'll use basic fetch
      const snapshot = await query.orderBy('createdAt', 'desc').limit(limit).get()
      const unreadSnapshot = await db.collection('notifications')
        .where('recipientId', '==', userId)
        .where('isRead', '==', false)
        .get()

      const data = snapshot.docs.map((doc: any) => ({
        _id: doc.id,
        ...transformTimestamps(doc.data())
      }))

      return {
        data,
        total: snapshot.size, // This is only count of fetched docs, Firestore count() is separate
        unreadCount: unreadSnapshot.size,
        nextCursor: null // Simplified for now
      }
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error getting user notifications:', error)
      return defaultReturn
    }
  },

  /**
   * Mark as read in Firestore
   */
  async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    const db = await this.getFirestore()
    if (!db) return false

    try {
      const docRef = db.collection('notifications').doc(notificationId)
      const doc = await docRef.get()
      if (!doc.exists || doc.data()?.recipientId !== userId) return false

      await docRef.update({
        isRead: true,
        readAt: FieldValue.serverTimestamp()
      })
      return true
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error marking as read in Firestore:', error)
      return false
    }
  },

  /**
   * Mark all as read for user in Firestore
   */
  async markAllAsRead(userId: string): Promise<number> {
    const db = await this.getFirestore()
    if (!db) return 0

    try {
      const batch = db.batch()
      const snapshot = await db.collection('notifications')
        .where('recipientId', '==', userId)
        .where('isRead', '==', false)
        .get()

      if (snapshot.empty) return 0

      snapshot.docs.forEach(doc => {
        batch.update(doc.ref, {
          isRead: true,
          readAt: FieldValue.serverTimestamp()
        })
      })

      await batch.commit()
      return snapshot.size
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error marking all as read in Firestore:', error)
      return 0
    }
  },

  /**
   * Delete notifications in Firestore
   */
  async deleteNotifications(userId: string, ids: string[]): Promise<number> {
    const db = await this.getFirestore()
    if (!db) return 0

    try {
      // Security: Only delete if recipientId matches.
      // Firestore 'in' query works for up to 30 items.
      const chunks = []
      for (let i = 0; i < ids.length; i += 30) {
        chunks.push(ids.slice(i, i + 30))
      }

      let totalDeleted = 0
      for (const chunk of chunks) {
        const batch = db.batch()
        const snapshot = await db.collection('notifications')
          .where('recipientId', '==', userId)
          .where('__name__', 'in', chunk)
          .get()

        snapshot.docs.forEach(doc => {
          batch.delete(doc.ref)
          totalDeleted++
        })
        await batch.commit()
      }

      return totalDeleted
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error deleting from Firestore:', error)
      return 0
    }
  },

  /**
   * Bulk delete tasks
   */
  async bulkDelete(ids: string[]): Promise<boolean> {
    const db = await this.getFirestore()
    if (!db) return false

    // Ensure ids is an array
    const targetIds = Array.isArray(ids) ? ids : [ids]

    try {
      const batch = db.batch()

      for (const id of targetIds) {
        // Delete task
        batch.delete(db.collection('notification_tasks').doc(id))

        // Find and delete associated notifications (limited batch size)
        const notifications = await db.collection('notifications')
          .where('taskId', '==', id)
          .get()

        notifications.docs.forEach(doc => {
          batch.delete(doc.ref)
        })
      }

      await batch.commit()
      return true
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error bulk deleting from Firestore:', error)
      return false
    }
  },

  /**
   * Get stats
   */
  async getStats(): Promise<any> {
    const db = await this.getFirestore()
    if (!db) return { total: 0, unread: 0, read: 0, readRate: 0, byType: {} }

    try {
      const totalCount = await db.collection('notifications').count().get()
      const total = totalCount.data().count

      const unreadCount = await db.collection('notifications').where('isRead', '==', false).count().get()
      const unread = unreadCount.data().count

      const read = total - unread

      return {
        total,
        unread,
        read,
        readRate: total > 0 ? Math.round((read / total) * 100) : 0,
        byType: {} // Complex aggregation not easily done with basic Firestore count
      }
    } catch (error: any) {
      if (!isAuthError(error)) console.error('❌ Error getting Firestore stats:', error)
      return { total: 0, unread: 0, read: 0, readRate: 0, byType: {} }
    }
  }
}

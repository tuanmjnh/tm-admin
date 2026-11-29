import mongoose from 'mongoose'

export interface INotificationDocument extends Omit<Models.Notification, '_id'>, mongoose.Document { }

export const NotificationSchema = new mongoose.Schema<INotificationDocument>({
  recipientId: { type: mongoose.Schema.Types.ObjectId, required: true },
  taskId: { type: mongoose.Schema.Types.ObjectId, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

// Index for getting user notifications
NotificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 })

export const Notification: mongoose.Model<INotificationDocument> = (mongoose.models.notifications as mongoose.Model<INotificationDocument>) || mongoose.model<INotificationDocument>('notifications', NotificationSchema)

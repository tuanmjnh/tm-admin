import mongoose from 'mongoose'

export interface INotificationTaskDocument extends Omit<Models.NotificationTask, '_id'>, mongoose.Document { }

export const NotificationTaskSchema = new mongoose.Schema<INotificationTaskDocument>({
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, required: true },
  sender: {
    _id: mongoose.Schema.Types.ObjectId,
    name: String,
    username: String,
    avatar: String
  },
  recipientType: { type: String, enum: ['all', 'role', 'users'], default: 'all' },
  targetRoles: [{ type: mongoose.Schema.Types.ObjectId }],
  actionUrl: String,
  correlationId: { type: String, unique: true, sparse: true },
  priority: { type: String, default: 'normal' },
  data: mongoose.Schema.Types.Mixed,
  stats: {
    totalSent: { type: Number, default: 0 },
    totalRead: { type: Number, default: 0 }
  },
  expiresAt: Number,
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, { timestamps: { currentTime: () => Date.now() } })

export const NotificationTask: mongoose.Model<INotificationTaskDocument> = (mongoose.models.notification_tasks as mongoose.Model<INotificationTaskDocument>) || mongoose.model<INotificationTaskDocument>('notification_tasks', NotificationTaskSchema)

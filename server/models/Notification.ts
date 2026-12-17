import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type NotificationCategory = 'order' | 'inventory' | 'finance' | 'system';
export type NotificationSeverity = 'info' | 'warning' | 'success';

export interface NotificationDoc {
  _id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  read: boolean;
  readByAccountIds?: string[];
  targetAccountIds?: string[];
  actor: string;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<NotificationDoc>(
  {
    title: { type: String, required: true, trim: true },
    message: { type: String, default: '', trim: true },
    category: {
      type: String,
      enum: ['order', 'inventory', 'finance', 'system'],
      default: 'system',
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'success'],
      default: 'info',
    },
    read: { type: Boolean, default: false },
    readByAccountIds: { type: [String], default: [] },
    targetAccountIds: { type: [String], default: [] },
    actor: { type: String, default: 'Hệ thống', trim: true },
  },
  { timestamps: true, collection: 'notifications' }
);

notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ read: 1, createdAt: -1 });
notificationSchema.index({ readByAccountIds: 1, createdAt: -1 });
notificationSchema.index({ category: 1, createdAt: -1 });

export function getNotificationModel(conn: Connection): Model<NotificationDoc> {
  return (
    (conn.models.Notification as Model<NotificationDoc> | undefined) ??
    conn.model<NotificationDoc>('Notification', notificationSchema)
  );
}

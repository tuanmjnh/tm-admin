import type { Connection } from 'mongoose';
import {
  emitRealtimeEvent,
  type NotificationEventPayload,
} from '@/server/events/realtimeBus';
import {
  getNotificationModel,
  type NotificationCategory,
  type NotificationDoc,
  type NotificationSeverity,
} from '@/server/models/Notification';

function formatNotificationDateTime(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mi} · ${dd}/${mm}`;
}

export function serializeNotification(
  doc: NotificationDoc & { _id: { toString: () => string } }
): NotificationEventPayload {
  return {
    id: doc._id.toString(),
    title: doc.title,
    message: doc.message ?? '',
    category: doc.category,
    severity: doc.severity,
    read: doc.read ?? false,
    actor: doc.actor ?? 'Hệ thống',
    createdAt: formatNotificationDateTime(doc.createdAt),
  };
}

export interface CreateNotificationInput {
  title: string;
  message?: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  actor?: string;
}

export async function createNotificationAndBroadcast(
  conn: Connection,
  input: CreateNotificationInput
): Promise<NotificationEventPayload> {
  const Notification = getNotificationModel(conn);
  const created = await Notification.create({
    title: input.title,
    message: input.message ?? '',
    category: input.category,
    severity: input.severity,
    read: false,
    actor: input.actor || 'Hệ thống',
  });
  const serialized = serializeNotification(
    created.toObject() as unknown as NotificationDoc & { _id: { toString: () => string } }
  );
  emitRealtimeEvent({
    type: 'notification.created',
    payload: serialized,
  });
  return serialized;
}

/**
 * Best-effort notification insert + realtime SSE broadcast for domain side effects
 * (new orders, out-of-stock alerts, public website inquiries) so parent mutations
 * never fail if notification persistence is unavailable.
 */
export async function pushAdminNotification(
  conn: Connection,
  input: CreateNotificationInput
): Promise<NotificationEventPayload | null> {
  try {
    return await createNotificationAndBroadcast(conn, input);
  } catch {
    return null;
  }
}

export async function markAllNotificationsRead(conn: Connection): Promise<void> {
  const Notification = getNotificationModel(conn);
  await Notification.updateMany({ read: false }, { $set: { read: true } });
  emitRealtimeEvent({
    type: 'notification.read_all',
    payload: { timestamp: new Date().toISOString() },
  });
}

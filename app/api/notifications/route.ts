import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getNotificationModel,
  type NotificationDoc,
} from '@/server/models/Notification';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
} from '@/server/api/listQuery';
import { createNotificationSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDateTime(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mi} · ${dd}/${mm}`;
}

function serializeNotification(doc: NotificationDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    message: doc.message ?? '',
    category: doc.category,
    severity: doc.severity,
    read: doc.read ?? false,
    actor: doc.actor ?? 'Hệ thống',
    createdAt: formatDateTime(doc.createdAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 150,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      read: 'read',
      category: 'category',
      severity: 'severity',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const category = pickAllowedParam(
      searchParams,
      'category',
      new Set(['order', 'inventory', 'finance', 'system'])
    );
    const severity = pickAllowedParam(
      searchParams,
      'severity',
      new Set(['info', 'warning', 'success'])
    );
    const readParam = searchParams.get('read');
    if (category) filter.category = category;
    if (severity) filter.severity = severity;
    if (readParam === 'true') filter.read = true;
    if (readParam === 'false') filter.read = false;
    applySearchFilter(filter, query.q, ['title', 'message', 'actor']);

    const Notification = getNotificationModel(conn);
    const [docs, total] = await Promise.all([
      Notification.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Notification.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeNotification(
            d as unknown as NotificationDoc & { _id: { toString: () => string } }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'notifications.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load notifications' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid notification payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Notification = getNotificationModel(conn);
    const created = await Notification.create({
      ...parsed.data,
      read: false,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeNotification(
          created.toObject() as unknown as NotificationDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'notifications.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create notification' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Notification = getNotificationModel(conn);
    await Notification.updateMany({ read: false }, { $set: { read: true } });
    return NextResponse.json({ connected: true, markedAllRead: true }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'notifications.patch_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to mark notifications read' },
      { status: 500, headers: baseHeaders }
    );
  }
}

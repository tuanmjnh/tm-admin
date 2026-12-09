import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId, Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMenuItemModel,
  normalizeMenuLocation,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
import { mapToRecord } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createMenuItemSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const MenuItem = getMenuItemModel(conn);
    const [docs, rawMenus] = await Promise.all([
      MenuItem.find({}).sort({ location: 1, sortOrder: 1, sort: 1, createdAt: 1 }).lean(),
      conn.db
        ? conn.db.collection('menus').find({ isDeleted: { $ne: true } }).sort({ sort: 1 }).toArray()
        : Promise.resolve([]),
    ]);

    const menuPositionById = new Map<string, string>();
    const menuGroups = rawMenus.map((m) => {
      const id = m._id.toString();
      const pos = typeof m.position === 'string' ? m.position : 'header';
      menuPositionById.set(id, pos);
      return {
        id,
        title: mapToRecord(m.title as Map<string, string>),
        slug: mapToRecord(m.slug as Map<string, string>),
        position: pos,
        sort: Number(m.sort ?? 0) || 0,
        active: typeof m.isActive === 'boolean' ? m.isActive : true,
      };
    });

    return NextResponse.json(
      {
        connected: true,
        menuGroups,
        items: docs.map((d) =>
          serializeMenuItem(
            d as unknown as MenuItemDoc & { _id: { toString: () => string } },
            menuPositionById
          )
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'menus.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load menu items' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createMenuItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid menu item payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const MenuItem = getMenuItemModel(conn);
    let resolvedLocation = parsed.data.location;
    if (parsed.data.menuId && conn.db && isValidObjectId(parsed.data.menuId)) {
      const groupDoc = await conn.db
        .collection('menus')
        .findOne({ _id: new Types.ObjectId(parsed.data.menuId) });
      if (groupDoc && typeof groupDoc.position === 'string') {
        resolvedLocation = normalizeMenuLocation(groupDoc.position);
      }
    }
    const created = await MenuItem.create({
      ...parsed.data,
      location: resolvedLocation,
      menu: parsed.data.menuId ?? null,
    });
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Tạo mục menu',
      summary: `${parsed.data.label?.vi || parsed.data.label?.en || created._id.toString()}`,
      targetCode: created._id.toString(),
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeMenuItem(
          created.toObject() as unknown as MenuItemDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'menus.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create menu item' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

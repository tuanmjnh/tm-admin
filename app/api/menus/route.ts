import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMenuItemModel,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
import { requireWorkspacePermission } from '@/server/auth/guard';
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
    const docs = await MenuItem.find({}).sort({ location: 1, sortOrder: 1, createdAt: 1 }).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeMenuItem(d as unknown as MenuItemDoc & { _id: { toString: () => string } })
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
    const created = await MenuItem.create(parsed.data);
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

import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMenuItemModel,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateMenuItemSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid menu item ID' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateMenuItemSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid menu update payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  if (parsed.data.parentId && parsed.data.parentId === id) {
    return NextResponse.json(
      { error: 'Menu item cannot reference itself as parent' },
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
    const updated = await MenuItem.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Menu item not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Cập nhật mục menu',
      summary: `${id}`,
      targetCode: id,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeMenuItem(
          updated as unknown as MenuItemDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'menus.update_failed', requestId, {
      menuId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update menu item' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid menu item ID' },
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
    const deleted = await MenuItem.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Menu item not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    // Promote any direct child items to top-level to prevent dangling parent references
    await MenuItem.updateMany({ parentId: id }, { $set: { parentId: null } }).catch(() => {});

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Xóa mục menu',
      summary: `${id}`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { connected: true, deletedId: id },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'menus.delete_failed', requestId, {
      menuId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete menu item' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

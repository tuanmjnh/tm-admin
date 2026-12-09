import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId, Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getMenuItemModel, normalizeMenuLocation } from '@/server/models/MenuItem';
import { mapToRecord } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateGroupSchema = z
  .object({
    title: z.record(z.string(), z.string()),
    slug: z.record(z.string(), z.string()),
    position: z.string().trim().min(1).max(64),
    sort: z.number().int().min(0).max(9999),
    active: z.boolean(),
  })
  .partial();

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid menu group ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid update payload' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn || !conn.db) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const updateDoc: Record<string, unknown> = { updatedAt: Date.now() };
    if (parsed.data.title !== undefined) updateDoc.title = parsed.data.title;
    if (parsed.data.slug !== undefined) updateDoc.slug = parsed.data.slug;
    if (parsed.data.position !== undefined) updateDoc.position = parsed.data.position;
    if (parsed.data.sort !== undefined) updateDoc.sort = parsed.data.sort;
    if (parsed.data.active !== undefined) updateDoc.isActive = parsed.data.active;

    const updated = await conn.db
      .collection('menus')
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id) },
        { $set: updateDoc },
        { returnDocument: 'after' }
      );

    if (!updated) {
      return NextResponse.json({ error: 'Menu group not found' }, { status: 404, headers: baseHeaders });
    }

    if (parsed.data.position !== undefined) {
      const normalizedLoc = normalizeMenuLocation(parsed.data.position);
      const MenuItem = getMenuItemModel(conn);
      await MenuItem.updateMany(
        { $or: [{ menuId: id }, { menu: id }] },
        { $set: { location: normalizedLoc } }
      ).catch(() => {});
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Cập nhật nhóm menu',
      summary: `${id}`,
      targetCode: id,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: {
          id: updated._id.toString(),
          title: mapToRecord(updated.title as unknown as Map<string, string>),
          slug: mapToRecord(updated.slug as unknown as Map<string, string>),
          position: typeof updated.position === 'string' ? updated.position : 'header',
          sort: Number(updated.sort ?? 0) || 0,
          active: typeof updated.isActive === 'boolean' ? updated.isActive : true,
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'menu_groups.update_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update menu group' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid menu group ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn || !conn.db) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const res = await conn.db.collection('menus').updateOne(
      { _id: new Types.ObjectId(id) },
      { $set: { isDeleted: true, deletedAt: Date.now(), updatedAt: Date.now() } }
    );
    if (res.matchedCount === 0) {
      return NextResponse.json({ error: 'Menu group not found' }, { status: 404, headers: baseHeaders });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Xóa nhóm menu',
      summary: `${id}`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json({ connected: true, ok: true }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'menu_groups.delete_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete menu group' },
      { status: 500, headers: baseHeaders }
    );
  }
}

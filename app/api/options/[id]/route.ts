import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  cleanOptionValues,
  getOptionModel,
  serializeOption,
  slugifyOptionCode,
} from '@/server/models/Option';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { invalidateCatalogCache } from '@/server/cache/catalogCache';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateOptionSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid option ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateOptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid option payload', details: parsed.error.flatten().fieldErrors },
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
    const Option = getOptionModel(conn);
    const existing = await Option.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Option not found' }, { status: 404, headers: baseHeaders });
    }

    const data = parsed.data;
    const updateSet: Record<string, unknown> = {};
    if (data.title !== undefined) updateSet.title = data.title.trim();
    if (data.code !== undefined) {
      const nextCode = data.code.trim()
        ? data.code.trim().toLowerCase()
        : slugifyOptionCode(data.title?.trim() || existing.title);
      if (!nextCode) {
        return NextResponse.json({ error: 'Option code is required' }, { status: 400, headers: baseHeaders });
      }
      updateSet.code = nextCode;
    }
    if (data.uiType !== undefined) updateSet.ui_type = data.uiType;
    if (data.values !== undefined) updateSet.values = cleanOptionValues(data.values);
    if (data.isDeleted !== undefined) {
      updateSet.isDeleted = data.isDeleted;
      updateSet.deletedAt = data.isDeleted ? Date.now() : null;
    }
    updateSet.updatedAt = Date.now();

    const updated = await Option.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Option not found' }, { status: 404, headers: baseHeaders });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: data.isDeleted === false ? 'Khôi phục bộ lựa chọn' : 'Cập nhật bộ lựa chọn',
      summary: `${updated.ui_type} · ${updated.title}`,
      targetCode: updated.code,
      severity: 'info',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:options:`);

    return NextResponse.json(
      {
        connected: true,
        item: serializeOption(
          updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Option code already exists' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'options.update_failed', requestId, {
      optionId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update option' }, { status: 500, headers: baseHeaders });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid option ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Option = getOptionModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Option.findByIdAndDelete(id).lean()
      : await Option.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          { $set: { isDeleted: true, deletedAt: Date.now(), updatedAt: Date.now() } },
          { new: true }
        ).lean();

    if (!deleted) {
      return NextResponse.json({ error: 'Option not found' }, { status: 404, headers: baseHeaders });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: permanent ? 'Xóa vĩnh viễn bộ lựa chọn' : 'Chuyển bộ lựa chọn vào thùng rác',
      summary: `${deleted.ui_type} · ${deleted.title}`,
      targetCode: deleted.code,
      severity: 'warning',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:options:`);

    return NextResponse.json({ connected: true, deletedId: id }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'options.delete_failed', requestId, {
      optionId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete option' }, { status: 500, headers: baseHeaders });
  }
}

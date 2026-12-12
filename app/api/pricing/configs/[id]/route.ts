import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updatePricingConfigSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function resolveObjectId(context: RouteContext) {
  const { id } = await context.params;
  return Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const objectId = await resolveObjectId(context);
  if (!objectId) {
    return NextResponse.json(
      { error: 'Invalid configuration id' },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const parsed = updatePricingConfigSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const data = parsed.data;
  const group = data.group ?? 'default';
  const set: Record<string, unknown> = { updatedAt: Date.now() };

  if (data.titleVi !== undefined || data.titleEn !== undefined) {
    set.title = {
      vi: data.titleVi ?? '',
      en: data.titleEn || data.titleVi || '',
    };
  }
  if (data.group !== undefined) set.group = data.group;
  if (data.sort !== undefined) set.sort = data.sort;
  if (
    data.columns !== undefined ||
    data.priceColumns !== undefined ||
    data.statuses !== undefined ||
    data.group !== undefined
  ) {
    const current = await conn
      .collection('system_datas')
      .findOne({ _id: objectId, type: 'item_pricing', isDeleted: { $ne: true } });
    if (!current) {
      return NextResponse.json(
        { error: 'Pricing configuration not found' },
        { status: 404, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
      );
    }
    const currentMeta =
      current.meta && typeof current.meta === 'object'
        ? (current.meta as Record<string, unknown>)
        : {};
    set.meta = {
      columns: data.columns ?? currentMeta.columns ?? [],
      price_columns:
        group === 'prices' ? (data.priceColumns ?? currentMeta.price_columns ?? []) : [],
      status: data.statuses ?? currentMeta.status ?? [],
    };
  }

  try {
    const result = await conn
      .collection('system_datas')
      .updateOne(
        { _id: objectId, type: 'item_pricing', isDeleted: { $ne: true } },
        { $set: set }
      );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { error: 'Pricing configuration not found' },
        { status: 404, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Cập nhật cấu hình bảng giá',
      summary: `Cấu hình bảng giá ${String(objectId)}`,
      targetCode: String(objectId),
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      { connected: true, ok: true },
      { headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pricing.configs_update_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update pricing configuration' },
      { status: 500, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const objectId = await resolveObjectId(context);
  if (!objectId) {
    return NextResponse.json(
      { error: 'Invalid configuration id' },
      { status: 400, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }

  try {
    const now = Date.now();
    const result = await conn.collection('system_datas').updateOne(
      { _id: objectId, type: 'item_pricing', isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: now, updatedAt: now } }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json(
        { error: 'Pricing configuration not found' },
        { status: 404, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Xóa cấu hình bảng giá',
      summary: `Cấu hình bảng giá ${String(objectId)}`,
      targetCode: String(objectId),
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { connected: true, ok: true },
      { headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pricing.configs_delete_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete pricing configuration' },
      { status: 500, headers: { ...NO_STORE, 'X-Request-Id': requestId } }
    );
  }
}

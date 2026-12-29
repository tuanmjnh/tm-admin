import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getWarehouseModel,
  serializeWarehouse,
  type WarehouseDoc,
} from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import {
  requireInventoryTrackingEnabled,
  requireMultiWarehouseEnabled,
} from '@/server/auth/inventoryGuard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createWarehouseSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const modeGuard = await requireInventoryTrackingEnabled(conn, {
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
  });
  if (!modeGuard.ok) return modeGuard.response;

  try {
    const Warehouse = getWarehouseModel(conn);
    const docs = await Warehouse.find().sort({ isDefault: -1, createdAt: 1 }).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeWarehouse(d as unknown as WarehouseDoc & { _id: { toString: () => string } })
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'warehouses.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load warehouses' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const whGuard = await requireMultiWarehouseEnabled(conn, {
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
  });
  if (!whGuard.ok) return whGuard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createWarehouseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Warehouse = getWarehouseModel(conn);
    if (parsed.data.isDefault) {
      await Warehouse.updateMany({}, { $set: { isDefault: false } });
    }
    const created = await Warehouse.create({
      ...parsed.data,
      code: parsed.data.code.toUpperCase(),
    });
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Tạo kho hàng',
      summary: `${created.code} · ${created.name}`,
      targetCode: created.code,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeWarehouse(
          created as unknown as WarehouseDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Warehouse code already exists' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'warehouses.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create warehouse' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

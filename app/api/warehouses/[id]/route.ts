import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getWarehouseModel,
  serializeWarehouse,
  type WarehouseDoc,
} from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requireMultiWarehouseEnabled } from '@/server/auth/inventoryGuard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateWarehouseSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid warehouse identifier' },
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

  const parsed = updateWarehouseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Warehouse = getWarehouseModel(conn);
    const existing = await Warehouse.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Warehouse not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const willBeDefault = parsed.data.isDefault ?? existing.isDefault;
    if (willBeDefault && parsed.data.active === false) {
      return NextResponse.json(
        { error: 'Cannot deactivate the default warehouse' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (parsed.data.isDefault) {
      await Warehouse.updateMany({ _id: { $ne: id } }, { $set: { isDefault: false } });
    }
    const updatePayload = {
      ...parsed.data,
      ...(parsed.data.code ? { code: parsed.data.code.toUpperCase() } : {}),
    };
    const updated = await Warehouse.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Warehouse not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Cập nhật kho hàng',
      summary: `${updated.code} · ${updated.name}`,
      targetCode: updated.code,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeWarehouse(
          updated as unknown as WarehouseDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Warehouse code already exists' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'warehouses.update_failed', requestId, {
      warehouseId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update warehouse' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid warehouse identifier' },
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

  const whGuard = await requireMultiWarehouseEnabled(conn, {
    'Cache-Control': 'no-store',
    'X-Request-Id': requestId,
  });
  if (!whGuard.ok) return whGuard.response;

  try {
    const Warehouse = getWarehouseModel(conn);
    const existing = await Warehouse.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Warehouse not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (existing.isDefault) {
      return NextResponse.json(
        { error: 'Cannot delete the default warehouse' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await Warehouse.findByIdAndDelete(id);
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Xóa kho hàng',
      summary: `${existing.code} · ${existing.name}`,
      targetCode: existing.code,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deleted: true },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'warehouses.delete_failed', requestId, {
      warehouseId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete warehouse' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

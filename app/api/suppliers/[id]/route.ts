import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getSupplierModel, type SupplierDoc } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateSupplierSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeSupplier(doc: SupplierDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    supplierCode: doc.supplierCode,
    name: doc.name,
    contactName: doc.contactName ?? '',
    phone: doc.phone ?? '',
    email: doc.email ?? '',
    taxCode: doc.taxCode ?? '',
    address: doc.address ?? '',
    debtBalance: doc.debtBalance ?? 0,
    note: doc.note ?? '',
    active: doc.active ?? true,
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'purchasing', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid supplier ID' },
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

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid supplier payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Supplier = getSupplierModel(conn);
    const updated = await Supplier.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Supplier not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      {
        connected: true,
        item: serializeSupplier(
          updated as unknown as SupplierDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'suppliers.update_failed', requestId, {
      supplierId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update supplier' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'purchasing', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid supplier ID' },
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
    const Supplier = getSupplierModel(conn);
    const existing = await Supplier.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Supplier not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (Math.abs(existing.debtBalance ?? 0) > 0) {
      return NextResponse.json(
        { error: 'Cannot delete supplier with unsettled debt balance' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const PurchaseOrder = getPurchaseOrderModel(conn);
    const hasOpenPo = await PurchaseOrder.exists({
      supplierId: id,
      status: { $in: ['draft', 'ordered'] },
    });
    if (hasOpenPo) {
      return NextResponse.json(
        { error: 'Cannot delete supplier with open purchase orders' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    await Supplier.findByIdAndDelete(id);
    await getAuditLogModel(conn)
      .create({
        module: 'products',
        action: 'supplier_deleted',
        summary: `Xóa nhà cung cấp ${existing.name} (${existing.supplierCode})`,
        actor: auth.user?.displayName || 'Hệ thống',
        targetCode: existing.supplierCode,
        severity: 'warning',
      })
      .catch(() => {});

    return NextResponse.json(
      { connected: true, deleted: true },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'suppliers.delete_failed', requestId, {
      supplierId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete supplier' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

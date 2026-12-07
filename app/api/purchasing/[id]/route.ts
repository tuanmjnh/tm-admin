import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { updatePurchaseOrder } from '@/server/services/purchasingService';
import { updatePurchaseOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid purchase order ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updatePurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid purchase order payload' },
      { status: 400, headers }
    );
  }

  try {
    const item = await updatePurchaseOrder(conn, {
      id,
      patch: parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, item }, { headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'purchasing.update_failed',
      fallbackMessage: 'Unable to update purchase order',
      headers,
      extraMeta: { poId: id },
    });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid purchase order ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await PurchaseOrder.findByIdAndDelete(id).lean()
      : await PurchaseOrder.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Purchase order not found' }, { status: 404, headers });
    }
    await getAuditLogModel(conn)
      .create({
        module: 'products',
        action: permanent ? 'po_purged' : 'po_trashed',
        summary: `${permanent ? 'Xóa vĩnh viễn' : 'Chuyển thùng rác'} phiếu nhập ${deleted.poCode ?? id}`,
        actor: auth.user?.displayName || auth.user?.email || 'Hệ thống',
        targetCode: deleted.poCode ?? id,
        severity: 'warning',
      })
      .catch(() => {});
    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.delete_failed', requestId, {
      poId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete purchase order' },
      { status: 500, headers }
    );
  }
}

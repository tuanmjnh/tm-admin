import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getPurchaseOrderModel, type PurchaseOrderDoc } from '@/server/models/PurchaseOrder';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requirePurchasingEnabled } from '@/server/auth/inventoryGuard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { serializePurchaseOrder, updatePurchaseOrder } from '@/server/services/purchasingService';
import { updatePurchaseOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatReceiptDateTime(d: Date | string | undefined | null): string {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'view', requestId);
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

  const poGuard = await requirePurchasingEnabled(conn, headers);
  if (!poGuard.ok) return poGuard.response;

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const poDoc = (await PurchaseOrder.findById(id).lean()) as
      | (PurchaseOrderDoc & { _id: { toString: () => string } })
      | null;
    if (!poDoc) {
      return NextResponse.json({ error: 'Purchase order not found' }, { status: 404, headers });
    }

    const StockMovement = getStockMovementModel(conn);
    const movements = await StockMovement.find({
      referenceCode: poDoc.poCode,
      type: 'import',
    })
      .sort({ createdAt: -1 })
      .limit(300)
      .lean();

    type BatchBucket = {
      batchKey: string;
      warehouseName: string;
      actor: string;
      note: string;
      createdAt: string;
      sortMs: number;
      totalQty: number;
      lines: Array<{
        productId: string;
        sku: string;
        variantSku: string;
        productName: string;
        quantity: number;
        movementCode: string;
      }>;
    };

    const batchMap = new Map<string, BatchBucket>();
    for (const mv of movements) {
      const code = String(mv.movementCode ?? '');
      // movementCode format: NK-<poBody>-<batchSuffix>-<lineIdx> or NK-<poBody>-<lineIdx>
      const batchPrefix = code.replace(/-\d+$/, '') || code;
      const createdDate = mv.createdAt ? new Date(mv.createdAt) : null;
      const timeMinuteBucket =
        createdDate && !Number.isNaN(createdDate.getTime())
          ? `${createdDate.getUTCFullYear()}-${createdDate.getUTCMonth()}-${createdDate.getUTCDate()}-${createdDate.getUTCHours()}-${createdDate.getUTCMinutes()}`
          : '';
      const batchKey = `${batchPrefix}|${mv.warehouseName ?? ''}|${timeMinuteBucket}`;

      let bucket = batchMap.get(batchKey);
      if (!bucket) {
        bucket = {
          batchKey: batchPrefix,
          warehouseName: mv.warehouseName ?? '',
          actor: mv.actor ?? '',
          note: mv.note ?? '',
          createdAt: formatReceiptDateTime(mv.createdAt),
          sortMs: createdDate ? createdDate.getTime() : 0,
          totalQty: 0,
          lines: [],
        };
        batchMap.set(batchKey, bucket);
      }
      const qty = Math.max(0, Number(mv.quantityDelta ?? 0));
      bucket.totalQty += qty;
      bucket.lines.push({
        productId: mv.productId ?? '',
        sku: mv.productSku ?? '',
        variantSku: mv.variantSku ?? '',
        productName: mv.productName ?? '',
        quantity: qty,
        movementCode: code,
      });
    }

    const receiptBatches = Array.from(batchMap.values())
      .sort((a, b) => b.sortMs - a.sortMs)
      .map(({ sortMs: _ignore, ...rest }) => rest);

    return NextResponse.json(
      {
        connected: true,
        item: serializePurchaseOrder(poDoc),
        receiptBatches,
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.get_failed', requestId, {
      poId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load purchase order details' },
      { status: 500, headers }
    );
  }
}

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

  const poGuard = await requirePurchasingEnabled(conn, headers);
  if (!poGuard.ok) return poGuard.response;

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

  const poGuard = await requirePurchasingEnabled(conn, headers);
  if (!poGuard.ok) return poGuard.response;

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

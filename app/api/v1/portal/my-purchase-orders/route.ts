import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getPurchaseOrderModel, type PurchaseOrderDoc } from '@/server/models/PurchaseOrder';
import { getSupplierModel } from '@/server/models/Supplier';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '';
  const date = new Date(d);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Authenticated Supplier Portal self-service purchase order history.
 * Resolves the supplier from the session's linked entity code only (S-14) and never
 * trusts the account email or a client-supplied supplier identifier.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'supplier' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Supplier portal access required' },
      { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const rl = checkRateLimit(req, `portal-my-pos:${auth.user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      {
        status: 429,
        headers: {
          'Cache-Control': 'no-store',
          'Retry-After': String(rl.retryAfterSec),
          'X-Request-Id': requestId,
        },
      }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Supplier = getSupplierModel(conn);
    const PurchaseOrder = getPurchaseOrderModel(conn);

    // The account email is never a key (S-14): matching it let an account whose email
    // equalled a supplier's email read that supplier's purchase orders.
    const supplierCriteria: Record<string, unknown>[] = [];
    if (auth.user.linkedEntityCode) {
      supplierCriteria.push({ supplierCode: auth.user.linkedEntityCode.toUpperCase() });
    }

    if (supplierCriteria.length === 0) {
      return NextResponse.json(
        { connected: true, items: [] },
        { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const matchedSuppliers = await Supplier.find({ $or: supplierCriteria }).lean();
    if (matchedSuppliers.length === 0) {
      return NextResponse.json(
        { connected: true, items: [] },
        { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const supplierIds = matchedSuppliers.map((s) => String(s._id));
    const supplierNames = matchedSuppliers.map((s) => s.name);
    const supplierCodeById = new Map(
      matchedSuppliers.map((s) => [String(s._id), s.supplierCode])
    );

    const docs = await PurchaseOrder.find({
      $or: [
        { supplierId: { $in: supplierIds } },
        { supplierName: { $in: supplierNames } },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const items = docs.map((raw) => {
      const doc = raw as unknown as PurchaseOrderDoc & { _id: { toString: () => string } };
      return {
        poCode: doc.poCode,
        supplierName: doc.supplierName,
        supplierCode: supplierCodeById.get(doc.supplierId) ?? matchedSuppliers[0]?.supplierCode ?? '',
        status: doc.status,
        warehouseName: doc.warehouseName ?? '',
        total: doc.total ?? 0,
        receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
        items: (doc.items ?? []).map((it) => ({
          sku: it.sku ?? '',
          productName: it.productName,
          quantity: it.quantity,
          receivedQuantity:
            it.receivedQuantity !== undefined
              ? Math.min(it.quantity, Math.max(0, Number(it.receivedQuantity) || 0))
              : doc.status === 'received'
                ? it.quantity
                : 0,
          unitCost: it.unitCost,
          lineTotal: it.lineTotal,
        })),
        createdAt: formatDate(doc.createdAt),
      };
    });

    return NextResponse.json(
      { connected: true, items },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'portal.my_purchase_orders.failed', requestId, {
      userId: auth.user.id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load your purchase orders' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getAuditLogModel } from '@/server/models/AuditLog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const bulkOrdersSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('set_status'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
    status: z.enum(['pending', 'confirmed', 'shipping', 'completed']),
  }),
  z.object({
    action: z.literal('set_payment'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
    paymentStatus: z.enum(['unpaid', 'partial', 'paid', 'refunded']),
  }),
]);

function formatOrderDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeOrder(doc: OrderDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    orderCode: doc.orderCode,
    customerName: doc.customerName,
    customerPhone: doc.customerPhone ?? '',
    customerEmail: doc.customerEmail ?? '',
    channel: doc.channel,
    items: doc.items ?? [],
    subtotal: doc.subtotal ?? 0,
    discount: doc.discount ?? 0,
    total: doc.total ?? 0,
    paidAmount:
      typeof doc.paidAmount === 'number'
        ? doc.paidAmount
        : doc.paymentStatus === 'paid'
          ? (doc.total ?? 0)
          : 0,
    paymentStatus: doc.paymentStatus,
    status: doc.status,
    note: doc.note ?? '',
    createdAt: formatOrderDate(doc.createdAt),
  };
}

/**
 * POST /api/orders/bulk
 * Batch fulfillment status or payment status update for non-cancelled Orders.
 * Automatically skips already-cancelled orders to preserve inventory integrity.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:orders-bulk', 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many bulk order requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = bulkOrdersSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid bulk order request' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const AuditLog = getAuditLogModel(conn);
    const data = parsed.data;
    const uniqueIds = Array.from(new Set(data.ids));
    const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));

    const filter = {
      _id: { $in: objectIds },
      status: { $ne: 'cancelled' as const },
    };

    const updateDoc =
      data.action === 'set_status'
        ? data.status === 'completed'
          ? { $set: { status: 'completed', paymentStatus: 'paid' } }
          : { $set: { status: data.status } }
        : { $set: { paymentStatus: data.paymentStatus } };

    const res = await Order.updateMany(filter, updateDoc);
    const updatedDocs = await Order.find({ _id: { $in: objectIds } }).lean();

    try {
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'orders',
        action: data.action === 'set_status' ? 'bulk_set_order_status' : 'bulk_set_order_payment',
        targetCode: `BULK-${res.modifiedCount}`,
        summary:
          data.action === 'set_status'
            ? `Updated order status to "${data.status}" for ${res.modifiedCount} orders`
            : `Updated payment status to "${data.paymentStatus}" for ${res.modifiedCount} orders`,
        severity: 'info',
      });
    } catch {
      // Non-blocking audit log
    }

    return NextResponse.json(
      {
        ok: true,
        action: data.action,
        affectedCount: res.modifiedCount,
        items: updatedDocs.map((d) =>
          serializeOrder(
            d as unknown as Parameters<typeof serializeOrder>[0]
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'orders.bulk.failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to execute bulk order update' },
      { status: 500, headers: baseHeaders }
    );
  }
}

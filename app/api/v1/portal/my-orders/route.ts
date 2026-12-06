import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel } from '@/server/models/Customer';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Authenticated Customer Portal self-service order history.
 * Ownership resolves only from the verified session's account id or linked customer code
 * (S-14, D1 = A) — never from the account email and never from a client-supplied filter.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'customer' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Customer portal access required' },
      { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const rl = checkRateLimit(req, `portal-my-orders:${auth.user.id}`, 40, 60_000);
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
    const Customer = getCustomerModel(conn);
    const Order = getOrderModel(conn);

    // Resolve the customer strictly from the verified session: account id or linked code.
    // The account email is never a key (S-14): matching it here let an account whose email
    // equalled a customer's email read that customer's orders.
    const customerQuery: Record<string, unknown>[] = [];
    if (auth.user.id) {
      customerQuery.push({ hubUserId: auth.user.id });
    }
    if (auth.user.linkedEntityCode) {
      customerQuery.push({ customerCode: auth.user.linkedEntityCode.toUpperCase() });
    }

    const customerDoc =
      customerQuery.length > 0 ? await Customer.findOne({ $or: customerQuery }).lean() : null;

    // Orders carry snapshot contact fields, so they are matched on the resolved customer's
    // own phone/email — attributes of the identified customer, not lookup keys.
    const matchClauses: Record<string, unknown>[] = [];
    if (customerDoc?.phone) {
      matchClauses.push({ customerPhone: customerDoc.phone });
    }
    if (customerDoc?.email) {
      matchClauses.push({
        customerEmail: { $regex: `^${escapeRegex(customerDoc.email)}$`, $options: 'i' },
      });
    }

    if (matchClauses.length === 0) {
      return NextResponse.json(
        { connected: true, items: [] },
        { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const docs = await Order.find({ $or: matchClauses })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const items = docs.map((raw) => {
      const doc = raw as unknown as OrderDoc & { _id: { toString: () => string } };
      return {
        orderCode: doc.orderCode,
        customerLabel: doc.customerName,
        channel: doc.channel,
        status: doc.status,
        paymentStatus: doc.paymentStatus,
        subtotal: doc.subtotal ?? 0,
        discount: doc.discount ?? 0,
        total: doc.total ?? 0,
        items: (doc.items ?? []).map((it) => ({
          sku: it.sku ?? '',
          productName: it.productName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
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
    logServerEvent('error', 'portal.my_orders.failed', requestId, {
      userId: auth.user.id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load your orders' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

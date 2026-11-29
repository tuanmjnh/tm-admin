import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { requireAdminOrServiceKey } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = new Set(['pending', 'confirmed', 'shipping', 'completed', 'cancelled']);
const ALLOWED_CHANNELS = new Set(['pos', 'website', 'wholesale']);

/**
 * Authenticated Service API v1: Orders Feed for TM-Site / ERP Reconciliation.
 * Requires `X-Service-Key` or an authenticated `admin` Bearer session token.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'service:orders', 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }

  const auth = await requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const params = req.nextUrl.searchParams;
  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(params.get('limit') ?? '30', 10) || 30));
  const rawStatus = (params.get('status') ?? '').trim();
  const rawChannel = (params.get('channel') ?? '').trim();

  const query: Record<string, unknown> = {};
  if (rawStatus && ALLOWED_STATUSES.has(rawStatus)) {
    query.status = rawStatus;
  }
  if (rawChannel && ALLOWED_CHANNELS.has(rawChannel)) {
    query.channel = rawChannel;
  }

  try {
    const Order = getOrderModel(conn);
    const [docs, total] = await Promise.all([
      Order.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(query),
    ]);

    return NextResponse.json(
      {
        version: 'v1',
        page,
        limit,
        total,
        items: docs.map((d) => {
          const doc = d as unknown as OrderDoc & { _id: { toString: () => string } };
          return {
            id: doc._id.toString(),
            orderCode: doc.orderCode,
            customerName: doc.customerName,
            channel: doc.channel,
            status: doc.status,
            paymentStatus: doc.paymentStatus,
            subtotal: doc.subtotal,
            discount: doc.discount,
            total: doc.total,
            itemCount: Array.isArray(doc.items) ? doc.items.length : 0,
            createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
          };
        }),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'service.orders_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load orders feed' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

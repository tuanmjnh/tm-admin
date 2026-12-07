import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { bulkUpdateOrders } from '@/server/services/orderService';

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

/**
 * POST /api/orders/bulk
 * Batch fulfillment status or payment status update for non-cancelled Orders.
 * Automatically skips already-cancelled orders to preserve inventory integrity.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'admin:orders-bulk', 20, 60_000);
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
    const result = await bulkUpdateOrders(conn, {
      ...parsed.data,
      user: auth.user,
    });
    return NextResponse.json({ ok: true, ...result }, { headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'orders.bulk.failed',
      fallbackMessage: 'Unable to execute bulk order update',
      headers: baseHeaders,
    });
  }
}

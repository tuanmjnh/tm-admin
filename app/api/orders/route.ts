import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
} from '@/server/api/listQuery';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { createOrder, serializeOrder } from '@/server/services/orderService';
import { createOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9._-]{8,128}$/;

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      total: 'total',
      orderCode: 'orderCode',
      status: 'status',
      customerName: 'customerName',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['pending', 'confirmed', 'shipping', 'completed', 'cancelled'])
    );
    const channel = pickAllowedParam(
      searchParams,
      'channel',
      new Set(['pos', 'website', 'wholesale'])
    );
    const paymentStatus = pickAllowedParam(
      searchParams,
      'paymentStatus',
      new Set(['unpaid', 'partial', 'paid', 'refunded'])
    );
    const orderType = pickAllowedParam(
      searchParams,
      'orderType',
      new Set(['retail', 'wholesale', 'project_tender'])
    );
    if (status) filter.status = status;
    if (channel) filter.channel = channel;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    if (orderType) {
      if (orderType === 'retail') {
        filter.$or = [{ orderType: 'retail' }, { orderType: { $exists: false } }];
      } else {
        filter.orderType = orderType;
      }
    }
    applySearchFilter(filter, query.q, [
      'orderCode',
      'customerName',
      'customerPhone',
      'customerEmail',
      'packageCode',
      'investorName',
      'receivingUnit',
      'note',
    ]);

    const Order = getOrderModel(conn);
    const [docs, total] = await Promise.all([
      Order.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Order.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeOrder(d as unknown as OrderDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'orders.list.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load orders' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  const rawIdempotencyKey = req.headers.get('x-idempotency-key')?.trim();

  if (
    rawIdempotencyKey !== undefined &&
    rawIdempotencyKey !== '' &&
    !IDEMPOTENCY_KEY_RE.test(rawIdempotencyKey)
  ) {
    return NextResponse.json(
      { error: 'Invalid X-Idempotency-Key header format' },
      { status: 400, headers }
    );
  }
  const idempotencyKey = rawIdempotencyKey || undefined;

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

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order payload' }, { status: 400, headers });
  }

  try {
    const result = await createOrder(conn, {
      ...parsed.data,
      idempotencyKey,
      user: auth.user,
      requestId,
    });

    if (result.replayed) {
      return NextResponse.json(
        { connected: true, replayed: true, item: result.item },
        {
          status: 200,
          headers: { ...headers, 'X-Idempotency-Replayed': 'true' },
        }
      );
    }

    return NextResponse.json({ connected: true, item: result.item }, { status: 201, headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'orders.create.failed',
      fallbackMessage: 'Unable to create order',
      headers,
    });
  }
}

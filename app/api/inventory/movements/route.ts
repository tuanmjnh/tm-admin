import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getStockMovementModel,
  serializeStockMovement,
  type StockMovementDoc,
} from '@/server/models/StockMovement';
import { requireWorkspacePermission } from '@/server/auth/guard';
import {
  requireInventoryTrackingEnabled,
  requireMultiWarehouseEnabled,
} from '@/server/auth/inventoryGuard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { createStockMovement } from '@/server/services/inventoryService';
import { createStockMovementSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'inventory', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 200,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      quantityDelta: 'quantityDelta',
      balanceAfter: 'balanceAfter',
      movementCode: 'movementCode',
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
      { headers }
    );
  }

  const modeGuard = await requireInventoryTrackingEnabled(conn, headers);
  if (!modeGuard.ok) return modeGuard.response;

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const type = pickAllowedParam(
      searchParams,
      'type',
      new Set(['import', 'export', 'transfer', 'adjust'])
    );
    const warehouseId = pickTrimmedParam(searchParams, 'warehouseId', 64);
    const productId = pickTrimmedParam(searchParams, 'productId', 64);
    if (type) filter.type = type;
    if (warehouseId) filter.warehouseId = warehouseId;
    if (productId) filter.productId = productId;
    applySearchFilter(filter, query.q, [
      'movementCode',
      'productSku',
      'productName',
      'warehouseName',
      'referenceCode',
      'actor',
      'note',
    ]);

    const StockMovement = getStockMovementModel(conn);
    const [docs, total] = await Promise.all([
      StockMovement.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      StockMovement.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeStockMovement(
            d as unknown as StockMovementDoc & { _id: { toString: () => string } }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'inventory.movements.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load stock movements' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'inventory', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  const modeGuard = await requireInventoryTrackingEnabled(conn, headers);
  if (!modeGuard.ok) return modeGuard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = createStockMovementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  if (parsed.data.type === 'transfer') {
    const whGuard = await requireMultiWarehouseEnabled(conn, headers);
    if (!whGuard.ok) return whGuard.response;
  }

  try {
    const result = await createStockMovement(conn, {
      ...parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { status: 201, headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'inventory.movements.create_failed',
      fallbackMessage: 'Unable to record stock movement',
      headers,
    });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import {
  requireInventoryTrackingEnabled,
  requireMultiWarehouseEnabled,
} from '@/server/auth/inventoryGuard';
import { getRequestId } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { createStockMovementBatch } from '@/server/services/inventoryService';
import { createStockMovementBatchSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

  const parsed = createStockMovementBatchSchema.safeParse(body);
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
    const result = await createStockMovementBatch(conn, {
      ...parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { status: 201, headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'inventory.movements.batch_create_failed',
      fallbackMessage: 'Unable to record multi-line stock voucher',
      headers,
    });
  }
}

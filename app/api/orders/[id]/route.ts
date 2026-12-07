import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel } from '@/server/models/Order';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { updateOrder } from '@/server/services/orderService';
import { updateOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid order identifier' }, { status: 400, headers });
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

  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid order update payload' }, { status: 400, headers });
  }

  try {
    const result = await updateOrder(conn, {
      id,
      patch: parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'orders.update.failed',
      fallbackMessage: 'Unable to update order',
      headers,
      extraMeta: { orderId: id },
    });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid order identifier' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const deleted = await Order.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404, headers });
    }
    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'orders.delete.failed', requestId, {
      orderId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete order' }, { status: 500, headers });
  }
}

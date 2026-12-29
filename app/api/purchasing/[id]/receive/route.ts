import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requirePurchasingEnabled } from '@/server/auth/inventoryGuard';
import { getRequestId } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { receivePurchaseOrderItems } from '@/server/services/purchasingService';
import { receivePurchaseOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Partial or full goods receipt for a Purchase Order.
 * Delegates atomic receipt, stock updates, ledger entries, finance payable voucher,
 * supplier debt increment, and audit logging to purchasingService.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid purchase order ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = receivePurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid receive payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  const poGuard = await requirePurchasingEnabled(conn, baseHeaders);
  if (!poGuard.ok) return poGuard.response;

  try {
    const result = await receivePurchaseOrderItems(conn, {
      id,
      items: parsed.data.items,
      warehouseId: parsed.data.warehouseId,
      warehouseName: parsed.data.warehouseName,
      note: parsed.data.note,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'purchasing.receive_failed',
      fallbackMessage: 'Unable to receive purchase order items',
      headers: baseHeaders,
      extraMeta: { poId: id },
    });
  }
}

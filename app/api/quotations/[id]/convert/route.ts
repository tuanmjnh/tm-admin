import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { convertQuotationToOrder } from '@/server/services/quotationService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Atomically converts an eligible Quotation into a confirmed Order.
 * Delegates claim, stock deduction + rollback, order creation, ledger entries,
 * customer stats sync, and audit logging to quotationService.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid quotation ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const result = await convertQuotationToOrder(conn, {
      id,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { status: 201, headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'quotations.convert_failed',
      fallbackMessage: 'Unable to convert quotation to order',
      headers: baseHeaders,
      extraMeta: { quotationId: id },
    });
  }
}

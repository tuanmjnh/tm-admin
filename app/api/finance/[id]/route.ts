import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { updateFinanceTransaction } from '@/server/services/financeService';
import { updateFinanceTxSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400, headers });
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

  const parsed = updateFinanceTxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid transaction payload' }, { status: 400, headers });
  }

  try {
    const item = await updateFinanceTransaction(conn, {
      id,
      patch: parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, item }, { headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'finance.update_failed',
      fallbackMessage: 'Unable to update transaction',
      headers,
      extraMeta: { txId: id },
    });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid transaction ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const FinanceTx = getFinanceTransactionModel(conn);
    const deleted = await FinanceTx.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404, headers });
    }
    return NextResponse.json({ connected: true, deleted: true }, { headers });
  } catch (err) {
    logServerEvent('error', 'finance.delete_failed', requestId, {
      txId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete transaction' },
      { status: 500, headers }
    );
  }
}

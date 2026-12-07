import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { recordDebtSettlement } from '@/server/services/financeService';
import { recordFinancePaymentSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = recordFinancePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payment payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  if (!Types.ObjectId.isValid(parsed.data.targetId)) {
    return NextResponse.json({ error: 'Invalid target ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const result = await recordDebtSettlement(conn, {
      ...parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { status: 201, headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'finance.payments.failed',
      fallbackMessage: 'Unable to record debt settlement',
      headers,
    });
  }
}

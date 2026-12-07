import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { loadDebtReconciliation } from '@/server/services/financeService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        receivables: [],
        payables: [],
        summary: {
          totalReceivables: 0,
          totalPayables: 0,
          netPosition: 0,
          receivableCount: 0,
          payableCount: 0,
        },
      },
      { status: 200, headers }
    );
  }

  try {
    const data = await loadDebtReconciliation(conn);
    return NextResponse.json({ connected: true, ...data }, { headers });
  } catch (err) {
    logServerEvent('error', 'finance.debts.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load debt reconciliation data' }, { status: 500, headers });
  }
}

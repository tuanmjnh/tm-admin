import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection, getMongoDiagnostics } from '@/server/db/mongodb';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const conn = await getMongoConnection();
  const diag = getMongoDiagnostics();
  const database = conn ? 'connected' : 'unconfigured';
  const databaseStatus = conn
    ? 'connected'
    : diag.configured
      ? 'unreachable'
      : 'unconfigured';

  return NextResponse.json(
    {
      ok: true,
      service: 'tm-admin',
      database,
      databaseStatus,
      databaseConfigured: diag.configured,
      ...(process.env.NODE_ENV !== 'production' &&
      databaseStatus === 'unreachable' &&
      diag.reason
        ? { databaseReason: diag.reason }
        : {}),
      requestId,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
}

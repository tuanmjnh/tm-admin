import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Kubernetes / Cloud Run readiness probe.
 * Verifies live MongoDB connectivity via ping without exposing URI or credentials.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const conn = await getMongoConnection();

  if (!conn || !conn.db) {
    return NextResponse.json(
      {
        ready: false,
        service: 'tm-admin',
        database: 'unavailable',
        requestId,
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }

  try {
    await conn.db.admin().ping();
    return NextResponse.json(
      {
        ready: true,
        service: 'tm-admin',
        database: 'ready',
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
  } catch (err) {
    logServerEvent('error', 'readiness.db_ping_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        ready: false,
        service: 'tm-admin',
        database: 'error',
        requestId,
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }
}

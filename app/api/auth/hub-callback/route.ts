import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Legacy OAuth redirect callback has been retired.
 * TM-Admin authenticates exclusively via TM-Hub Direct API + TOTP (/api/auth/login & /api/auth/totp).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  return NextResponse.json(
    {
      error:
        'TM-Hub OAuth callback is retired. Use TM-Hub Direct API sign-in at /login.',
      requestId,
    },
    {
      status: 410,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
}

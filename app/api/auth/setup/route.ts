import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Local administrator bootstrap has been retired.
 * TM-Admin authenticates exclusively via TM-Hub Direct API + TOTP.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  return NextResponse.json(
    {
      error:
        'Local admin setup is retired. Please sign in with your TM-Hub administrator account.',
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

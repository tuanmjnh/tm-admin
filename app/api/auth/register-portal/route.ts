import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public self-registration is disabled.
 * All administrator, staff, customer, and supplier/partner accounts
 * must be provisioned by an administrator via /api/accounts.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  return NextResponse.json(
    {
      error:
        'Public registration is disabled. Customer and supplier accounts must be created by an administrator.',
      requestId,
    },
    {
      status: 403,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
}

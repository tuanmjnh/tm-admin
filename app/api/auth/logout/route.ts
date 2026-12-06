import { NextRequest, NextResponse } from 'next/server';
import { isCrossOriginCookieMutation } from '@/server/auth/guard';
import {
  clearSessionCookie,
  extractBearerToken,
  revokeSessionTokenPersistent,
} from '@/server/auth/session';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  if (isCrossOriginCookieMutation(req)) {
    logServerEvent('warn', 'auth.logout.cross_origin_rejected', requestId);
    return NextResponse.json(
      { error: 'Cross-origin cookie mutation rejected' },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, 'auth:logout', 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const token = extractBearerToken(req);
  if (token) {
    await revokeSessionTokenPersistent(token, '', 'logout');
  }
  const count = recordAuthMetric('logout_success');
  logServerEvent('info', 'auth.logout.succeeded', requestId, {
    hadToken: Boolean(token),
    count,
  });
  return clearSessionCookie(NextResponse.json({ ok: true }, { headers: baseHeaders }), req);
}

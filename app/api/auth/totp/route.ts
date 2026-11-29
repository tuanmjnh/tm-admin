import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { attachSessionCookie, signSessionToken, type SessionUser } from '@/server/auth/session';
import { verifyTotpWithTmHub } from '@/server/auth/tmHub';
import { getRequestId } from '@/server/observability/logger';
import {
  getHomeRouteForRole,
  getKnownDbRoleCodes,
  resolveUserPermissions,
} from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const totpSchema = z.object({
  code: z.string().trim().min(4).max(12),
  pendingTotpToken: z.string().trim().min(8).max(1024),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:totp', 12, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = totpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Verification code is required.' },
      { status: 400, headers: baseHeaders }
    );
  }

  const knownDbRoleCodes = await getKnownDbRoleCodes();
  const outcome = await verifyTotpWithTmHub({ ...parsed.data, knownDbRoleCodes });
  if (!outcome.ok || outcome.totpRequired) {
    return NextResponse.json(
      { error: outcome.ok ? 'Verification incomplete.' : outcome.error },
      { status: outcome.ok ? 401 : outcome.status, headers: baseHeaders }
    );
  }

  const user: SessionUser = {
    ...outcome.user,
    provider: 'tm-hub',
  };
  const permissions = await resolveUserPermissions(user);
  const session = signSessionToken(user);

  return attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user,
        permissions,
        homeRoute: getHomeRouteForRole(user.role),
        token: session.token,
        expiresAt: session.expiresAt,
      },
      { headers: baseHeaders }
    ),
    session.token,
    req
  );
}

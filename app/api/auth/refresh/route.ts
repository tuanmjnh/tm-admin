import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  extractBearerToken,
  revokeSessionTokenPersistent,
  signSessionToken,
  verifySessionTokenVerified,
} from '@/server/auth/session';
import { getRequestId } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Rotates an active TM-Hub session token.
 * Verifies persistent revocation status, revokes the previous jti in MongoDB (TTL),
 * and issues a fresh 12-hour signed session token with updated DB permissions.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:refresh', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many refresh requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const currentToken = extractBearerToken(req);
  if (!currentToken) {
    return NextResponse.json(
      { error: 'Authentication required' },
      { status: 401, headers: baseHeaders }
    );
  }

  const verified = await verifySessionTokenVerified(currentToken);
  if (!verified) {
    return NextResponse.json(
      { error: 'Session expired or revoked' },
      { status: 401, headers: baseHeaders }
    );
  }

  await revokeSessionTokenPersistent(currentToken, verified.user.email, 'refresh_rotation');
  const permissions = await resolveUserPermissions(verified.user);
  const rotated = signSessionToken(verified.user);

  return attachSessionCookie(
    NextResponse.json(
      {
        ok: true,
        user: verified.user,
        permissions,
        homeRoute: getHomeRouteForRole(verified.user.role),
        token: rotated.token,
        expiresAt: rotated.expiresAt,
      },
      { headers: baseHeaders }
    ),
    rotated.token,
    req
  );
}

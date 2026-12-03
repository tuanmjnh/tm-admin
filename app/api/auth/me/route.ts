import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserVerified, toTmAuthSession } from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRequestId } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:me', 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const [user, conn] = await Promise.all([
    getAuthenticatedUserVerified(req),
    getMongoConnection(),
  ]);

  const permissions = user ? await resolveUserPermissions(user, conn) : {};

  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user,
      session: toTmAuthSession(user),
      permissions,
      homeRoute: user ? getHomeRouteForRole(user.role) : null,
      authMode: 'standalone',
    },
    { headers: baseHeaders }
  );
}

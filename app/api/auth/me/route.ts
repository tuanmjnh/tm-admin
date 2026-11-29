import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUserVerified } from '@/server/auth/session';
import { resolveTmHubConfig } from '@/server/auth/tmHub';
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

  const [user, hubRuntime] = await Promise.all([
    getAuthenticatedUserVerified(req),
    resolveTmHubConfig(),
  ]);

  const permissions = user ? await resolveUserPermissions(user) : {};

  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user,
      permissions,
      homeRoute: user ? getHomeRouteForRole(user.role) : null,
      setupRequired: false,
      passcodeConfigured: false,
      hubConfigured: hubRuntime.configured,
      hubLoginUrl: null,
    },
    { headers: baseHeaders }
  );
}

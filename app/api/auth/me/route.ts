import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedUser,
  isAdminPasscodeConfigured,
} from '@/server/auth/session';
import { getTmHubStatus, resolveTmHubConfig } from '@/server/auth/tmHub';
import { getRequestId } from '@/server/observability/logger';
import { getHomeRouteForRole } from '@/server/policies/permissions';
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

  const user = getAuthenticatedUser(req);
  const hub = getTmHubStatus();
  const hubRuntime = await resolveTmHubConfig();

  return NextResponse.json(
    {
      authenticated: Boolean(user),
      user,
      homeRoute: user ? getHomeRouteForRole(user.role) : null,
      setupRequired: false,
      passcodeConfigured: isAdminPasscodeConfigured(),
      hubConfigured: hubRuntime.configured,
      hubLoginUrl: hub.loginUrl,
    },
    { headers: baseHeaders }
  );
}

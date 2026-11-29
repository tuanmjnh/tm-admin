import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  attachSessionCookie,
  signSessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { authenticateWithTmHub, resolveTmHubConfig } from '@/server/auth/tmHub';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  getHomeRouteForRole,
  getKnownDbRoleCodes,
  resolveUserPermissions,
} from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(160).optional(),
    email: z.string().trim().min(1).max(160).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((data) => Boolean((data.identifier ?? data.email ?? '').trim()), {
    message: 'Email or username is required.',
  });

/**
 * Authenticates users exclusively via TM-Hub Direct API (+ optional TOTP 2FA).
 * Fails closed whenever TM-Hub is unconfigured, unreachable, or returns no authorized role.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:login', 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a few minutes.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter your email or username and password.' },
      { status: 400, headers: baseHeaders }
    );
  }

  const identifier = (parsed.data.identifier ?? parsed.data.email ?? '').trim().toLowerCase();
  const password = parsed.data.password;

  const hubConfig = await resolveTmHubConfig();
  if (!hubConfig.configured) {
    logServerEvent('warn', 'auth.login.hub_unconfigured', requestId, {});
    return NextResponse.json(
      { error: 'TM-Hub authentication is not configured on this server.' },
      { status: 503, headers: baseHeaders }
    );
  }

  const knownDbRoleCodes = await getKnownDbRoleCodes();
  const hubResult = await authenticateWithTmHub({ identifier, password, knownDbRoleCodes });
  if (!hubResult.ok) {
    return NextResponse.json(
      { error: hubResult.error },
      { status: hubResult.status, headers: baseHeaders }
    );
  }

  if (hubResult.totpRequired) {
    return NextResponse.json(
      {
        ok: true,
        totpRequired: true,
        pendingTotpToken: hubResult.pendingTotpToken,
        user: hubResult.user,
      },
      { headers: baseHeaders }
    );
  }

  const user: SessionUser = {
    ...hubResult.user,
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

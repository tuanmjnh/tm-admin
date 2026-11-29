import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  attachSessionCookie,
  getFallbackAccounts,
  isAdminPasscodeConfigured,
  signSessionToken,
  verifyConfiguredAdminPasscode,
  verifyPassword,
  type SessionUser,
} from '@/server/auth/session';
import { authenticateWithTmHub, resolveTmHubConfig } from '@/server/auth/tmHub';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { getHomeRouteForRole } from '@/server/policies/permissions';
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

  // 1. Primary Authentication via TM-Hub Control Plane (whenever configured)
  const hubConfig = await resolveTmHubConfig();
  if (hubConfig.configured) {
    const hubResult = await authenticateWithTmHub({ identifier, password });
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
    const session = signSessionToken(user);
    return attachSessionCookie(
      NextResponse.json(
        {
          ok: true,
          user,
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

  // 2. Configured server ADMIN_PASSCODE overrides any local fallback hash
  if (isAdminPasscodeConfigured() && verifyConfiguredAdminPasscode(password)) {
    const user: SessionUser = {
      id: 'env-admin',
      email: identifier,
      displayName: 'Administrator',
      role: 'admin',
      linkedEntityCode: 'ADMIN-ENV',
      provider: 'passcode',
    };
    const session = signSessionToken(user);
    return attachSessionCookie(
      NextResponse.json(
        {
          ok: true,
          user,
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

  // 3. Fallback MongoDB Account collection (by email or username) when TM-Hub is not configured
  const conn = await getMongoConnection();
  if (conn) {
    try {
      const Account = getAccountModel(conn);
      const query = identifier.includes('@')
        ? { email: identifier, active: true }
        : { $or: [{ username: identifier }, { email: identifier }], active: true };

      const doc = (await Account.findOne(query).lean()) as
        | (AccountDoc & { _id: { toString: () => string } })
        | null;

      if (doc && verifyPassword(password, doc.passwordHash)) {
        await Account.updateOne({ _id: doc._id }, { $set: { lastLoginAt: new Date() } });
        const user: SessionUser = {
          id: doc._id.toString(),
          email: doc.email,
          displayName: doc.displayName,
          role: doc.role,
          linkedEntityCode: doc.linkedEntityCode ?? '',
          provider: 'local',
        };
        const session = signSessionToken(user);
        return attachSessionCookie(
          NextResponse.json(
            {
              ok: true,
              user,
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
    } catch (err) {
      logServerEvent('error', 'auth.login.failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: 'Authentication service error' },
        { status: 500, headers: baseHeaders }
      );
    }
  } else {
    // 4. Fallback server memory account store when DB is unconfigured
    const fallback = getFallbackAccounts().get(identifier);
    if (fallback && verifyPassword(password, fallback.passwordHash)) {
      const user: SessionUser = {
        id: fallback.id,
        email: fallback.email,
        displayName: fallback.displayName,
        role: fallback.role,
        linkedEntityCode: fallback.linkedEntityCode,
        provider: 'local',
      };
      const session = signSessionToken(user);
      return attachSessionCookie(
        NextResponse.json(
          {
            ok: true,
            user,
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
  }

  return NextResponse.json(
    { error: 'Invalid credentials or inactive account.' },
    { status: 401, headers: baseHeaders }
  );
}

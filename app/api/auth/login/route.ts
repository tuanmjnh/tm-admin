import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  getFallbackAccounts,
  isAdminPasscodeConfigured,
  signSessionToken,
  verifyConfiguredAdminPasscode,
  verifyPassword,
  type SessionUser,
} from '@/server/auth/session';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { getHomeRouteForRole } from '@/server/policies/permissions';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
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
      { error: 'Invalid email or password format.' },
      { status: 400, headers: baseHeaders }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const password = parsed.data.password;

  // 1. Configured server ADMIN_PASSCODE overrides any local fallback hash
  if (isAdminPasscodeConfigured() && verifyConfiguredAdminPasscode(password)) {
    const user: SessionUser = {
      id: 'env-admin',
      email,
      displayName: 'Administrator',
      role: 'admin',
      linkedEntityCode: 'ADMIN-ENV',
      provider: 'passcode',
    };
    const session = signSessionToken(user);
    return NextResponse.json(
      {
        ok: true,
        user,
        homeRoute: getHomeRouteForRole(user.role),
        token: session.token,
        expiresAt: session.expiresAt,
      },
      { headers: baseHeaders }
    );
  }

  // 2. Verify against MongoDB Account collection
  const conn = await getMongoConnection();
  if (conn) {
    try {
      const Account = getAccountModel(conn);
      const doc = (await Account.findOne({ email, active: true }).lean()) as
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
        return NextResponse.json(
          {
            ok: true,
            user,
            homeRoute: getHomeRouteForRole(user.role),
            token: session.token,
            expiresAt: session.expiresAt,
          },
          { headers: baseHeaders }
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
    // 3. Fallback server memory account store when DB is unconfigured
    const fallback = getFallbackAccounts().get(email);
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
      return NextResponse.json(
        {
          ok: true,
          user,
          homeRoute: getHomeRouteForRole(user.role),
          token: session.token,
          expiresAt: session.expiresAt,
        },
        { headers: baseHeaders }
      );
    }
  }

  logServerEvent('warn', 'auth.login.invalid_credentials', requestId, {});
  return NextResponse.json(
    { error: 'Invalid email or password.' },
    { status: 401, headers: baseHeaders }
  );
}

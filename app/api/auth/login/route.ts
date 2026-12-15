import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { ensureEnvBootstrapAccounts } from '@/server/auth/bootstrap';
import { dummyVerifyPassword, verifyPassword } from '@/server/auth/password';
import {
  attachSessionCookie,
  signSessionToken,
  type SessionUser,
} from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getUserSessionModel } from '@/server/models/UserSession';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { getHomeRouteForRole, resolveUserPermissions } from '@/server/policies/permissions';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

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
 * Standalone MongoDB email/username + scrypt password authentication.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:login', 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    const count = recordAuthMetric('login_rate_limited');
    logServerEvent('warn', 'auth.login.rate_limited', requestId, {
      retryAfterSec: rl.retryAfterSec,
      count,
    });
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a few minutes.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter your email or username and password.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const identifier = (parsed.data.identifier ?? parsed.data.email ?? '').trim().toLowerCase();
  const password = parsed.data.password;

  const conn = await getMongoConnection();
  if (!conn) {
    logServerEvent('warn', 'auth.login.db_unavailable', requestId, {});
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    await ensureEnvBootstrapAccounts(conn);

    const Account = getAccountModel(conn);
    const account = (await Account.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!account) {
      await dummyVerifyPassword(password);
      const count = recordAuthMetric('login_failed');
      logServerEvent('warn', 'auth.login.invalid_credentials', requestId, {
        reason: 'unknown_identifier',
        count,
      });
      return NextResponse.json(
        { error: 'Invalid email/username or password.', requestId },
        { status: 401, headers: baseHeaders }
      );
    }

    const validPassword = await verifyPassword(password, account.passwordHash);
    if (!validPassword) {
      const count = recordAuthMetric('login_failed');
      logServerEvent('warn', 'auth.login.invalid_credentials', requestId, {
        reason: 'password_mismatch',
        accountId: account._id.toString(),
        count,
      });
      return NextResponse.json(
        { error: 'Invalid email/username or password.', requestId },
        { status: 401, headers: baseHeaders }
      );
    }

    if (!account.active) {
      const count = recordAuthMetric('login_inactive');
      logServerEvent('warn', 'auth.login.account_inactive', requestId, {
        accountId: account._id.toString(),
        role: account.role,
        count,
      });
      return NextResponse.json(
        { error: 'This account has been deactivated. Contact your administrator.', requestId },
        { status: 403, headers: baseHeaders }
      );
    }

    await Account.updateOne({ _id: account._id }, { $set: { lastLoginAt: new Date() } }).catch(
      () => undefined
    );

    const user: SessionUser = {
      id: account._id.toString(),
      email: account.email,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      roleCodes: Array.isArray(account.roleCodes) ? account.roleCodes : [],
      linkedEntityCode: account.linkedEntityCode ?? '',
      provider: 'local',
    };

    const permissions = await resolveUserPermissions(user, conn);
    const session = signSessionToken(user);
    const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);
    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '';
    const clientIp = (forwardedFor || req.headers.get('x-real-ip') || '').slice(0, 80);
    const UserSession = getUserSessionModel(conn);
    await UserSession.create({
      jti: session.jti,
      accountId: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      userAgent,
      ip: clientIp,
      expiresAt: new Date(session.expiresAt),
    }).catch(() => undefined);

    const count = recordAuthMetric('login_success');
    logServerEvent('info', 'auth.login.succeeded', requestId, {
      accountId: user.id,
      role: user.role,
      count,
    });

    return attachSessionCookie(
      NextResponse.json(
        {
          ok: true,
          user,
          permissions,
          homeRoute: getHomeRouteForRole(user.role),
          token: session.token,
          expiresAt: session.expiresAt,
          requestId,
        },
        { headers: baseHeaders }
      ),
      session.token,
      req
    );
  } catch (err) {
    logServerEvent('error', 'auth.login.failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to complete sign-in right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

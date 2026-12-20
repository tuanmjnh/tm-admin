import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ensureEnvBootstrapAccounts,
  resetEnvBootstrapCache,
} from '@/server/auth/bootstrap';
import { finalizeAuthenticatedSession } from '@/server/auth/issueSession';
import { dummyVerifyPassword, verifyPassword } from '@/server/auth/password';
import {
  computeLockoutFailureState,
  isAccountLocked,
  isMfaRequiredForRole,
} from '@/server/auth/securityPolicy';
import { loadSecurityPolicy } from '@/server/auth/securityPolicyStore';
import { signMfaChallengeToken } from '@/server/auth/session';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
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
 * Standalone MongoDB email/username + scrypt password authentication
 * with escalating account lockout and TOTP MFA challenge enforcement.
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
    const securityPolicy = await loadSecurityPolicy(conn);

    const Account = getAccountModel(conn);
    let account = (await Account.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!account) {
      // Re-check env bootstrap accounts once in case DB was reset/switched since boot
      resetEnvBootstrapCache();
      await ensureEnvBootstrapAccounts(conn);
      account = (await Account.findOne({
        $or: [{ email: identifier }, { username: identifier }],
      }).lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;
    }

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

    const lockState = isAccountLocked(account);
    if (lockState.locked) {
      const count = recordAuthMetric('login_locked');
      logServerEvent('warn', 'auth.login.account_locked', requestId, {
        accountId: account._id.toString(),
        lockedUntil: lockState.lockedUntilIso,
        retryAfterSec: lockState.retryAfterSec,
        count,
      });
      return NextResponse.json(
        {
          error: 'Account is temporarily locked due to repeated failed attempts.',
          code: 'ACCOUNT_LOCKED',
          lockedUntil: lockState.lockedUntilIso,
          retryAfterSec: lockState.retryAfterSec,
          requestId,
        },
        {
          status: 423,
          headers: { ...baseHeaders, 'Retry-After': String(lockState.retryAfterSec) },
        }
      );
    }

    const validPassword = await verifyPassword(password, account.passwordHash);
    if (!validPassword) {
      const nextLock = computeLockoutFailureState(account, securityPolicy);
      await Account.updateOne(
        { _id: account._id },
        {
          $set: {
            failedLoginAttempts: nextLock.failedLoginAttempts,
            lockLevel: nextLock.lockLevel,
            lockedUntil: nextLock.lockedUntil,
            lastFailedLoginAt: new Date(),
          },
        }
      ).catch(() => undefined);

      if (nextLock.triggeredLock && nextLock.lockedUntil) {
        const retryAfterSec = nextLock.lockDurationMinutes * 60;
        const count = recordAuthMetric('login_locked');
        logServerEvent('warn', 'auth.login.account_locked', requestId, {
          accountId: account._id.toString(),
          lockLevel: nextLock.lockLevel,
          lockDurationMinutes: nextLock.lockDurationMinutes,
          count,
        });
        return NextResponse.json(
          {
            error: `Account locked for ${nextLock.lockDurationMinutes} minutes after repeated failed attempts.`,
            code: 'ACCOUNT_LOCKED',
            lockedUntil: nextLock.lockedUntil.toISOString(),
            retryAfterSec,
            requestId,
          },
          { status: 423, headers: { ...baseHeaders, 'Retry-After': String(retryAfterSec) } }
        );
      }

      const count = recordAuthMetric('login_failed');
      logServerEvent('warn', 'auth.login.invalid_credentials', requestId, {
        reason: 'password_mismatch',
        accountId: account._id.toString(),
        attemptsRemaining: nextLock.attemptsRemaining,
        count,
      });
      return NextResponse.json(
        {
          error: 'Invalid email/username or password.',
          attemptsRemaining: nextLock.attemptsRemaining,
          requestId,
        },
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

    const accountId = account._id.toString();

    if (account.mfa?.enabled) {
      const challenge = signMfaChallengeToken({
        accountId,
        email: account.email,
        role: account.role,
        mode: 'mfa_verify',
      });
      const count = recordAuthMetric('login_mfa_challenge');
      logServerEvent('info', 'auth.login.mfa_verify_required', requestId, {
        accountId,
        role: account.role,
        count,
      });
      return NextResponse.json(
        {
          ok: true,
          mfaRequired: true,
          requiresTotp: true,
          mfaMode: 'verify',
          challengeToken: challenge.token,
          pendingChallengeToken: challenge.token,
          expiresAt: challenge.expiresAt,
          email: account.email,
          requestId,
        },
        { headers: baseHeaders }
      );
    }

    if (isMfaRequiredForRole(account.role, securityPolicy)) {
      const challenge = signMfaChallengeToken({
        accountId,
        email: account.email,
        role: account.role,
        mode: 'mfa_setup',
      });
      const count = recordAuthMetric('login_mfa_challenge');
      logServerEvent('info', 'auth.login.mfa_setup_required', requestId, {
        accountId,
        role: account.role,
        count,
      });
      return NextResponse.json(
        {
          ok: true,
          mfaRequired: true,
          requiresTotp: false,
          mfaMode: 'setup',
          challengeToken: challenge.token,
          pendingChallengeToken: challenge.token,
          expiresAt: challenge.expiresAt,
          email: account.email,
          requestId,
        },
        { headers: baseHeaders }
      );
    }

    const { response, user } = await finalizeAuthenticatedSession({
      conn,
      account,
      req,
      requestId,
      baseHeaders,
    });

    const count = recordAuthMetric('login_success');
    logServerEvent('info', 'auth.login.succeeded', requestId, {
      accountId: user.id,
      role: user.role,
      count,
    });

    return response;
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


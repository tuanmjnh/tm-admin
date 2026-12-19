import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { finalizeAuthenticatedSession } from '@/server/auth/issueSession';
import {
  computeLockoutFailureState,
  isAccountLocked,
} from '@/server/auth/securityPolicy';
import { loadSecurityPolicy } from '@/server/auth/securityPolicyStore';
import { verifyMfaChallengeToken } from '@/server/auth/session';
import { consumeRecoveryCode, verifyTotpCode } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { decryptProviderSecret } from '@/server/providers/runtime';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const verifySchema = z
  .object({
    challengeToken: z.string().min(10).max(2048).optional(),
    pendingChallengeToken: z.string().min(10).max(2048).optional(),
    pendingTotpToken: z.string().min(10).max(2048).optional(),
    code: z.string().trim().max(16).optional(),
    recoveryCode: z.string().trim().max(32).optional(),
  })
  .refine((d) => Boolean(d.challengeToken || d.pendingChallengeToken || d.pendingTotpToken), {
    message: 'MFA challenge token is required.',
  })
  .refine((d) => Boolean(d.code?.trim() || d.recoveryCode?.trim()), {
    message: 'Authenticator code or recovery code is required.',
  });

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:mfa-verify', 12, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many MFA verification attempts. Please wait a few minutes.', requestId },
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter a valid 6-digit code or recovery code.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const rawChallengeToken =
    parsed.data.challengeToken || parsed.data.pendingChallengeToken || parsed.data.pendingTotpToken || '';
  const challenge = verifyMfaChallengeToken(rawChallengeToken, 'mfa_verify');
  if (!challenge || !Types.ObjectId.isValid(challenge.accountId)) {
    return NextResponse.json(
      { error: 'Your verification session expired. Please sign in again.', code: 'CHALLENGE_INVALID', requestId },
      { status: 401, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const securityPolicy = await loadSecurityPolicy(conn);
    const Account = getAccountModel(conn);
    const account = (await Account.findById(challenge.accountId).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;

    if (!account || !account.active || !account.mfa?.enabled || !account.mfa.secretEnc) {
      return NextResponse.json(
        { error: 'MFA verification is unavailable for this account.', requestId },
        { status: 401, headers: baseHeaders }
      );
    }

    const lockState = isAccountLocked(account);
    if (lockState.locked) {
      recordAuthMetric('login_locked');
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

    const accountExtraSet: Record<string, unknown> = { 'mfa.lastVerifiedAt': new Date() };
    let usedRecoveryCode = false;
    let recoveryCodesRemaining = account.mfa.recoveryCodeHashes?.length ?? 0;

    if (parsed.data.recoveryCode?.trim()) {
      const result = await consumeRecoveryCode(
        account.mfa.recoveryCodeHashes,
        parsed.data.recoveryCode
      );
      if (!result.valid) {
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
        recordAuthMetric('login_mfa_failed');
        if (nextLock.triggeredLock && nextLock.lockedUntil) {
          recordAuthMetric('login_locked');
          const retryAfterSec = nextLock.lockDurationMinutes * 60;
          return NextResponse.json(
            {
              error: `Account locked for ${nextLock.lockDurationMinutes} minutes after repeated failed attempts.`,
              code: 'ACCOUNT_LOCKED',
              errorCode: 'auth.account_locked',
              lockedUntil: nextLock.lockedUntil.toISOString(),
              retryAfterSec,
              requestId,
            },
            { status: 423, headers: { ...baseHeaders, 'Retry-After': String(retryAfterSec) } }
          );
        }
        return NextResponse.json(
          {
            error: 'Invalid or already used recovery code.',
            errorCode: 'auth.mfa_invalid',
            attemptsRemaining: nextLock.attemptsRemaining,
            requestId,
          },
          { status: 401, headers: baseHeaders }
        );
      }
      usedRecoveryCode = true;
      recoveryCodesRemaining = result.remainingHashes.length;
      accountExtraSet['mfa.recoveryCodeHashes'] = result.remainingHashes;
    } else {
      const secret = decryptProviderSecret(account.mfa.secretEnc);
      const totp = await verifyTotpCode(secret, parsed.data.code ?? '', {
        lastUsedStep: account.mfa.lastUsedStep,
      });
      if (!totp.valid) {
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
        recordAuthMetric('login_mfa_failed');
        if (nextLock.triggeredLock && nextLock.lockedUntil) {
          recordAuthMetric('login_locked');
          const retryAfterSec = nextLock.lockDurationMinutes * 60;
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
        return NextResponse.json(
          {
            error: totp.replayed
              ? 'This code was already used. Please wait for the next 6-digit code.'
              : 'Invalid 6-digit authenticator code.',
            attemptsRemaining: nextLock.attemptsRemaining,
            requestId,
          },
          { status: 401, headers: baseHeaders }
        );
      }
      if (typeof totp.step === 'number') {
        accountExtraSet['mfa.lastUsedStep'] = totp.step;
      }
    }

    const { response, user } = await finalizeAuthenticatedSession({
      conn,
      account,
      req,
      requestId,
      baseHeaders,
      accountExtraSet,
      extraPayload: { usedRecoveryCode, recoveryCodesRemaining },
    });

    recordAuthMetric('login_success');
    logServerEvent('info', 'auth.mfa.verified', requestId, {
      accountId: user.id,
      usedRecoveryCode,
      recoveryCodesRemaining,
    });

    return response;
  } catch (err) {
    logServerEvent('error', 'auth.mfa.verify_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to verify MFA code right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

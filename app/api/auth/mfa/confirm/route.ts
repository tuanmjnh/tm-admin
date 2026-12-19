import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { finalizeAuthenticatedSession } from '@/server/auth/issueSession';
import { verifyPassword } from '@/server/auth/password';
import { verifyMfaChallengeToken, type SessionUser } from '@/server/auth/session';
import { generateRecoveryCodes, verifyTotpCode } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { decryptProviderSecret } from '@/server/providers/runtime';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const confirmSchema = z.object({
  code: z.string().trim().min(6).max(12),
  challengeToken: z.string().min(10).max(2048).optional(),
  currentPassword: z.string().max(128).optional(),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:mfa-confirm', 12, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many MFA confirmation attempts. Please wait.', requestId },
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

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Please enter the 6-digit code from your authenticator app.', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  let targetAccountId: string | null = null;
  let viaChallenge = false;

  if (parsed.data.challengeToken) {
    const challenge = verifyMfaChallengeToken(parsed.data.challengeToken, 'mfa_setup');
    if (!challenge || !Types.ObjectId.isValid(challenge.accountId)) {
      return NextResponse.json(
        { error: 'MFA setup session expired. Please sign in again.', code: 'CHALLENGE_INVALID', requestId },
        { status: 401, headers: baseHeaders }
      );
    }
    targetAccountId = challenge.accountId;
    viaChallenge = true;
  } else {
    const auth = await requireAuthenticatedUser(req);
    if (!auth.ok) return auth.response;
    targetAccountId = auth.user.id;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const account = (await Account.findById(targetAccountId).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!account || !account.active) {
      return NextResponse.json(
        { error: 'Account not found or inactive.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }
    if (!account.mfa?.pendingSecretEnc) {
      return NextResponse.json(
        { error: 'No pending MFA setup found. Please generate a new QR code first.', requestId },
        { status: 400, headers: baseHeaders }
      );
    }

    // Replacing an already-active TOTP authenticator requires re-entering the account password.
    if (account.mfa.enabled && !viaChallenge) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          {
            error: 'Current password is required to replace your authenticator app.',
            errorCode: 'auth.invalid_credentials',
            requestId,
          },
          { status: 400, headers: baseHeaders }
        );
      }
      const validPassword = await verifyPassword(parsed.data.currentPassword, account.passwordHash);
      if (!validPassword) {
        return NextResponse.json(
          {
            error: 'Current password is incorrect.',
            errorCode: 'auth.invalid_credentials',
            requestId,
          },
          { status: 401, headers: baseHeaders }
        );
      }
    }

    const secret = decryptProviderSecret(account.mfa.pendingSecretEnc);
    const totp = await verifyTotpCode(secret, parsed.data.code);
    if (!totp.valid || typeof totp.step !== 'number') {
      recordAuthMetric('login_mfa_failed');
      return NextResponse.json(
        {
          error: 'Invalid 6-digit code. Please check your device clock and try again.',
          errorCode: 'auth.mfa_invalid',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const { plainCodes, hashes } = await generateRecoveryCodes();
    const now = new Date();
    const mfaPatch = {
      'mfa.enabled': true,
      'mfa.secretEnc': account.mfa.pendingSecretEnc,
      'mfa.recoveryCodeHashes': hashes,
      'mfa.enrolledAt': now,
      'mfa.lastVerifiedAt': now,
      'mfa.lastUsedStep': totp.step,
    };

    const actorUser: SessionUser = {
      id: account._id.toString(),
      email: account.email,
      username: account.username,
      displayName: account.displayName,
      role: account.role,
      roleCodes: Array.isArray(account.roleCodes) ? account.roleCodes : [],
      linkedEntityCode: account.linkedEntityCode ?? '',
      provider: 'local',
    };

    if (viaChallenge) {
      const { response } = await finalizeAuthenticatedSession({
        conn,
        account,
        req,
        requestId,
        baseHeaders,
        accountExtraSet: mfaPatch,
        accountExtraUnset: { 'mfa.pendingSecretEnc': 1 },
        extraPayload: {
          mfaEnrolled: true,
          recoveryCodes: plainCodes,
          recoveryCodesRemaining: hashes.length,
        },
      });
      await recordAuditLog(conn, {
        user: actorUser,
        module: 'accounts',
        action: 'mfa_enrolled',
        targetCode: actorUser.linkedEntityCode || actorUser.email,
        summary: `Enrolled TOTP MFA during required sign-in (${actorUser.email})`,
        severity: 'warning',
        requestId,
      });
      recordAuthMetric('login_success');
      return response;
    }

    await Account.updateOne(
      { _id: account._id },
      { $set: mfaPatch, $unset: { 'mfa.pendingSecretEnc': 1 } }
    );

    await recordAuditLog(conn, {
      user: actorUser,
      module: 'accounts',
      action: 'mfa_enrolled',
      targetCode: actorUser.linkedEntityCode || actorUser.email,
      summary: `Enabled TOTP MFA for ${actorUser.email}`,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        ok: true,
        mfaEnrolled: true,
        recoveryCodes: plainCodes,
        recoveryCodesRemaining: hashes.length,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.mfa.confirm_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to activate MFA right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

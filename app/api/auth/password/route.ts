import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { hashPassword, verifyPassword } from '@/server/auth/password';
import { getClearLockoutPatch } from '@/server/auth/securityPolicy';
import {
  extractBearerToken,
  revokeJtiPersistent,
  verifySessionToken,
} from '@/server/auth/session';
import { consumeRecoveryCode, verifyTotpCode } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getUserSessionModel } from '@/server/models/UserSession';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { decryptProviderSecret } from '@/server/providers/runtime';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
    revokeOtherSessions: z.boolean().optional().default(true),
    code: z.string().trim().max(16).optional(),
    recoveryCode: z.string().trim().max(32).optional(),
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: 'New password must be different from your current password.',
  });

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:change-password', 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many password change attempts. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          'New password must be at least 8 characters and differ from your current password.',
        requestId,
      },
      { status: 400, headers: baseHeaders }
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
    const Account = getAccountModel(conn);
    const account = (await Account.findById(auth.user.id).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!account || !account.active) {
      return NextResponse.json(
        { error: 'Account not found or inactive.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    const validCurrent = await verifyPassword(parsed.data.currentPassword, account.passwordHash);
    if (!validCurrent) {
      return NextResponse.json(
        {
          error: 'Current password is incorrect.',
          errorCode: 'auth.invalid_credentials',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const extraMfaSet: Record<string, unknown> = {};
    if (account.mfa?.enabled && account.mfa.secretEnc) {
      let factorValid = false;
      if (parsed.data.recoveryCode?.trim()) {
        const res = await consumeRecoveryCode(
          account.mfa.recoveryCodeHashes,
          parsed.data.recoveryCode
        );
        if (res.valid) {
          factorValid = true;
          extraMfaSet['mfa.recoveryCodeHashes'] = res.remainingHashes;
          extraMfaSet['mfa.lastVerifiedAt'] = new Date();
        }
      } else if (parsed.data.code?.trim()) {
        const secret = decryptProviderSecret(account.mfa.secretEnc);
        const totp = await verifyTotpCode(secret, parsed.data.code, {
          lastUsedStep: account.mfa.lastUsedStep,
        });
        if (totp.valid) {
          factorValid = true;
          extraMfaSet['mfa.lastVerifiedAt'] = new Date();
          if (typeof totp.step === 'number') {
            extraMfaSet['mfa.lastUsedStep'] = totp.step;
          }
        }
      }
      if (!factorValid) {
        return NextResponse.json(
          {
            error: 'Valid 6-digit authenticator code or recovery code is required to change your password.',
            errorCode: 'auth.mfa_invalid',
            requestId,
          },
          { status: 401, headers: baseHeaders }
        );
      }
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await Account.updateOne(
      { _id: account._id },
      {
        $set: {
          passwordHash,
          ...getClearLockoutPatch(),
          ...extraMfaSet,
        },
      }
    );

    let revokedOtherCount = 0;
    if (parsed.data.revokeOtherSessions) {
      const token = extractBearerToken(req);
      const currentJti = token ? verifySessionToken(token)?.jti ?? null : null;
      const UserSession = getUserSessionModel(conn);
      const now = new Date();
      const filter: Record<string, unknown> = {
        accountId: auth.user.id,
        revokedAt: null,
        expiresAt: { $gt: now },
      };
      if (currentJti) {
        filter.jti = { $ne: currentJti };
      }
      const others = (await UserSession.find(filter)
        .select('jti expiresAt')
        .lean()) as Array<{ jti: string; expiresAt: Date }>;

      const actor = auth.user.displayName || auth.user.email;
      for (const s of others) {
        await revokeJtiPersistent(s.jti, new Date(s.expiresAt), actor, 'password_changed');
        revokedOtherCount += 1;
      }
      if (others.length > 0) {
        await UserSession.updateMany(
          { jti: { $in: others.map((s) => s.jti) } },
          { $set: { revokedAt: now, revokedBy: actor } }
        );
      }
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'password_changed',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `Changed own password (${auth.user.email}); revoked ${revokedOtherCount} other session(s)`,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      { ok: true, revokedOtherSessions: revokedOtherCount, requestId },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.password.change_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to change password right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

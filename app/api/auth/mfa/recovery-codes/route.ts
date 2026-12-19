import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { verifyPassword } from '@/server/auth/password';
import { generateRecoveryCodes, verifyTotpCode } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { decryptProviderSecret } from '@/server/providers/runtime';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const regenerateSchema = z.object({
  password: z.string().min(1).max(128),
  code: z.string().trim().min(6).max(12),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:mfa-recovery-regen', 8, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please wait a few minutes.', requestId },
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

  const parsed = regenerateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Current password and 6-digit authenticator code are required.', requestId },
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
    if (!account || !account.active || !account.mfa?.enabled || !account.mfa.secretEnc) {
      return NextResponse.json(
        { error: '2FA must be enabled before regenerating recovery codes.', requestId },
        { status: 400, headers: baseHeaders }
      );
    }

    const validPassword = await verifyPassword(parsed.data.password, account.passwordHash);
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

    const secret = decryptProviderSecret(account.mfa.secretEnc);
    const totp = await verifyTotpCode(secret, parsed.data.code, {
      lastUsedStep: account.mfa.lastUsedStep,
    });
    if (!totp.valid) {
      return NextResponse.json(
        {
          error: totp.replayed
            ? 'This code was already used. Please wait for the next 6-digit code.'
            : 'Invalid 6-digit authenticator code.',
          errorCode: 'auth.mfa_invalid',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const { plainCodes, hashes } = await generateRecoveryCodes();
    const updateSet: Record<string, unknown> = {
      'mfa.recoveryCodeHashes': hashes,
      'mfa.lastVerifiedAt': new Date(),
    };
    if (typeof totp.step === 'number') {
      updateSet['mfa.lastUsedStep'] = totp.step;
    }

    await Account.updateOne({ _id: account._id }, { $set: updateSet });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'mfa_recovery_regenerated',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `Regenerated 2FA recovery codes for ${auth.user.email}`,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      {
        ok: true,
        recoveryCodes: plainCodes,
        recoveryCodesRemaining: hashes.length,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.mfa.recovery_regen_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to regenerate recovery codes right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

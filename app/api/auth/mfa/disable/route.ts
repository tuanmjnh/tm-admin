import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { verifyPassword } from '@/server/auth/password';
import { isMfaRequiredForRole } from '@/server/auth/securityPolicy';
import { loadSecurityPolicy } from '@/server/auth/securityPolicyStore';
import { consumeRecoveryCode, verifyTotpCode } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { decryptProviderSecret } from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const disableSchema = z.object({
  password: z.string().min(1).max(128),
  code: z.string().trim().max(16).optional(),
  recoveryCode: z.string().trim().max(32).optional(),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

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

  const parsed = disableSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Your current password is required to disable MFA.', requestId },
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
    const policy = await loadSecurityPolicy(conn);
    if (isMfaRequiredForRole(auth.user.role, policy)) {
      return NextResponse.json(
        {
          error: 'Tenant security policy requires MFA for your role.',
          code: 'MFA_REQUIRED_BY_POLICY',
          requestId,
        },
        { status: 409, headers: baseHeaders }
      );
    }

    const Account = getAccountModel(conn);
    const account = (await Account.findById(auth.user.id).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!account) {
      return NextResponse.json(
        { error: 'Account not found.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    const validPassword = await verifyPassword(parsed.data.password, account.passwordHash);
    if (!validPassword) {
      return NextResponse.json(
        { error: 'Current password is incorrect.', requestId },
        { status: 401, headers: baseHeaders }
      );
    }

    if (account.mfa?.enabled && account.mfa.secretEnc) {
      let factorValid = false;
      if (parsed.data.recoveryCode?.trim()) {
        factorValid = (
          await consumeRecoveryCode(account.mfa.recoveryCodeHashes, parsed.data.recoveryCode)
        ).valid;
      } else if (parsed.data.code?.trim()) {
        const secret = decryptProviderSecret(account.mfa.secretEnc);
        factorValid = (
          await verifyTotpCode(secret, parsed.data.code, {
            lastUsedStep: account.mfa.lastUsedStep,
          })
        ).valid;
      }
      if (!factorValid) {
        return NextResponse.json(
          {
            error: 'Valid authenticator code or recovery code is required.',
            errorCode: 'auth.mfa_invalid',
            requestId,
          },
          { status: 401, headers: baseHeaders }
        );
      }
    }

    await Account.updateOne(
      { _id: account._id },
      {
        $set: { 'mfa.enabled': false, 'mfa.recoveryCodeHashes': [] },
        $unset: {
          'mfa.secretEnc': 1,
          'mfa.pendingSecretEnc': 1,
          'mfa.enrolledAt': 1,
          'mfa.lastUsedStep': 1,
        },
      }
    );

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'mfa_disabled',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `Disabled TOTP MFA for ${auth.user.email}`,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json({ ok: true, enabled: false, requestId }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'auth.mfa.disable_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to disable MFA right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

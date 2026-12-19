import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { isMfaRequiredForRole } from '@/server/auth/securityPolicy';
import { loadSecurityPolicy } from '@/server/auth/securityPolicyStore';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const policy = await loadSecurityPolicy(conn);
    const Account = getAccountModel(conn);
    const account = (await Account.findById(auth.user.id)
      .select('mfa.enabled mfa.enrolledAt mfa.lastVerifiedAt mfa.recoveryCodeHashes role')
      .lean()) as (Pick<AccountDoc, 'mfa' | 'role'> & { _id: { toString: () => string } }) | null;

    if (!account) {
      return NextResponse.json({ error: 'Account not found.', requestId }, { status: 404, headers: baseHeaders });
    }

    return NextResponse.json(
      {
        ok: true,
        enabled: Boolean(account.mfa?.enabled),
        enrolledAt: account.mfa?.enrolledAt ? new Date(account.mfa.enrolledAt).toISOString() : null,
        lastVerifiedAt: account.mfa?.lastVerifiedAt
          ? new Date(account.mfa.lastVerifiedAt).toISOString()
          : null,
        recoveryCodesRemaining: account.mfa?.recoveryCodeHashes?.length ?? 0,
        requiredByPolicy: isMfaRequiredForRole(auth.user.role, policy),
        policy,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.mfa.status_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load MFA status.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

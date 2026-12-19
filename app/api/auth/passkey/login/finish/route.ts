import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { finalizeAuthenticatedSession } from '@/server/auth/issueSession';
import {
  consumePasskeyChallenge,
  resolveWebAuthnRpConfig,
} from '@/server/auth/passkey';
import { isAccountLocked } from '@/server/auth/securityPolicy';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  getPasskeyCredentialModel,
  type PasskeyCredentialDoc,
} from '@/server/models/PasskeyCredential';
import { getRequestId, logServerEvent, recordAuthMetric } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const finishSchema = z.object({
  challengeId: z.string().min(10).max(200),
  response: z.record(z.string(), z.unknown()),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:passkey-login-finish', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many passkey sign-in attempts. Please wait.', requestId },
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

  const parsed = finishSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'Invalid passkey sign-in response.',
        errorCode: 'auth.passkey_failed',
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
    const challengeDoc = await consumePasskeyChallenge(conn, {
      challengeId: parsed.data.challengeId,
      purpose: 'login',
    });
    if (!challengeDoc) {
      return NextResponse.json(
        {
          error: 'Passkey sign-in session expired. Please try again.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const assertion = parsed.data.response as unknown as AuthenticationResponseJSON;
    const credentialId = typeof assertion?.id === 'string' ? assertion.id : '';
    if (!credentialId) {
      return NextResponse.json(
        {
          error: 'Invalid passkey credential.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const PasskeyCredential = getPasskeyCredentialModel(conn);
    const credDoc = (await PasskeyCredential.findOne({ credentialId }).lean()) as
      | (PasskeyCredentialDoc & { _id: { toString: () => string } })
      | null;
    if (!credDoc) {
      return NextResponse.json(
        {
          error: 'Passkey not recognized.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const Account = getAccountModel(conn);
    const account = (await Account.findById(credDoc.accountId).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!account || !account.active) {
      return NextResponse.json(
        {
          error: 'Account not found or inactive.',
          errorCode: 'auth.invalid_credentials',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    const lockState = isAccountLocked(account);
    if (lockState.locked) {
      recordAuthMetric('login_locked');
      return NextResponse.json(
        {
          error: 'Account is temporarily locked.',
          code: 'ACCOUNT_LOCKED',
          errorCode: 'auth.account_locked',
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

    const { rpID, expectedOrigins } = resolveWebAuthnRpConfig(req);
    const verification = await verifyAuthenticationResponse({
      response: assertion,
      expectedChallenge: challengeDoc.challenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: rpID,
      credential: {
        id: credDoc.credentialId,
        publicKey: Uint8Array.from(credDoc.publicKey),
        counter: credDoc.counter,
        transports: credDoc.transports as AuthenticatorTransport[] | undefined,
      },
      requireUserVerification: false,
    });

    if (!verification.verified) {
      return NextResponse.json(
        {
          error: 'Passkey verification failed.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 401, headers: baseHeaders }
      );
    }

    await PasskeyCredential.updateOne(
      { _id: credDoc._id },
      {
        $set: {
          counter: verification.authenticationInfo.newCounter,
          lastUsedAt: new Date(),
          backedUp: verification.authenticationInfo.credentialBackedUp,
        },
      }
    );

    const { response, user } = await finalizeAuthenticatedSession({
      conn,
      account,
      req,
      requestId,
      baseHeaders,
      extraPayload: { authMethod: 'passkey' },
    });

    await recordAuditLog(conn, {
      user,
      module: 'accounts',
      action: 'passkey_login',
      targetCode: user.linkedEntityCode || user.email,
      summary: `Signed in via passkey "${credDoc.name || 'Passkey'}" (${user.email})`,
      severity: 'info',
      requestId,
    });

    recordAuthMetric('login_success');
    return response;
  } catch (err) {
    logServerEvent('error', 'auth.passkey.login_finish_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: 'Passkey sign-in failed. Please try again.',
        errorCode: 'auth.passkey_failed',
        requestId,
      },
      { status: 401, headers: baseHeaders }
    );
  }
}

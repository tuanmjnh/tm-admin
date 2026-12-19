import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { generateRegistrationOptions } from '@simplewebauthn/server';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import {
  createPasskeyChallenge,
  resolveWebAuthnRpConfig,
} from '@/server/auth/passkey';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import {
  getPasskeyCredentialModel,
  type PasskeyCredentialDoc,
} from '@/server/models/PasskeyCredential';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:passkey-reg-start', 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many passkey registration attempts. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  if (!Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json(
      { error: 'Invalid account session.', requestId },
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
    const account = (await Account.findById(auth.user.id)
      .select('email displayName active')
      .lean()) as (Pick<AccountDoc, 'email' | 'displayName' | 'active'> & {
      _id: { toString: () => string };
    }) | null;
    if (!account || !account.active) {
      return NextResponse.json(
        { error: 'Account not found or inactive.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    const PasskeyCredential = getPasskeyCredentialModel(conn);
    const existing = (await PasskeyCredential.find({
      accountId: new Types.ObjectId(auth.user.id),
    })
      .select('credentialId transports')
      .lean()) as Array<Pick<PasskeyCredentialDoc, 'credentialId' | 'transports'>>;

    const { rpID, rpName } = resolveWebAuthnRpConfig(req);

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userName: account.email,
      userDisplayName: account.displayName || account.email,
      userID: new TextEncoder().encode(auth.user.id),
      attestationType: 'none',
      timeout: 60_000,
      excludeCredentials: existing.map((cred) => ({
        id: cred.credentialId,
        transports: cred.transports as AuthenticatorTransport[] | undefined,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    const { challengeId } = await createPasskeyChallenge(conn, {
      purpose: 'register',
      challenge: options.challenge,
      accountId: auth.user.id,
    });

    return NextResponse.json(
      {
        ok: true,
        challengeId,
        options,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.passkey.register_start_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: 'Unable to start passkey registration.',
        errorCode: 'auth.passkey_failed',
        requestId,
      },
      { status: 500, headers: baseHeaders }
    );
  }
}

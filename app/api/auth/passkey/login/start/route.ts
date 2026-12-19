import { NextRequest, NextResponse } from 'next/server';
import { generateAuthenticationOptions } from '@simplewebauthn/server';
import { z } from 'zod';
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

const startSchema = z
  .object({
    email: z.string().trim().max(160).optional(),
  })
  .optional();

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:passkey-login-start', 20, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many passkey sign-in attempts. Please wait.', requestId },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let rawBody: unknown = {};
  try {
    const text = await req.text();
    rawBody = text ? JSON.parse(text) : {};
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = startSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid passkey sign-in request.', requestId },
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
    let allowCredentials: Array<{ id: string; transports?: AuthenticatorTransport[] }> = [];
    const identifier = parsed.data?.email?.trim().toLowerCase();

    // Never leak whether an account exists or has passkeys registered.
    if (identifier) {
      const Account = getAccountModel(conn);
      const account = (await Account.findOne({
        $or: [{ email: identifier }, { username: identifier }],
        active: true,
      })
        .select('_id')
        .lean()) as (Pick<AccountDoc, 'active'> & { _id: unknown }) | null;

      if (account?._id) {
        const PasskeyCredential = getPasskeyCredentialModel(conn);
        const creds = (await PasskeyCredential.find({ accountId: account._id })
          .select('credentialId transports')
          .lean()) as Array<Pick<PasskeyCredentialDoc, 'credentialId' | 'transports'>>;
        allowCredentials = creds.map((c) => ({
          id: c.credentialId,
          transports: c.transports as AuthenticatorTransport[] | undefined,
        }));
      }
    }

    const { rpID } = resolveWebAuthnRpConfig(req);
    const options = await generateAuthenticationOptions({
      rpID,
      timeout: 60_000,
      userVerification: 'preferred',
      allowCredentials: allowCredentials.length > 0 ? allowCredentials : undefined,
    });

    const { challengeId } = await createPasskeyChallenge(conn, {
      purpose: 'login',
      challenge: options.challenge,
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
    logServerEvent('error', 'auth.passkey.login_start_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: 'Unable to start passkey sign-in.',
        errorCode: 'auth.passkey_failed',
        requestId,
      },
      { status: 500, headers: baseHeaders }
    );
  }
}

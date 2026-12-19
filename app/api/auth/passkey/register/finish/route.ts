import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import {
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { z } from 'zod';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import {
  consumePasskeyChallenge,
  resolveWebAuthnRpConfig,
  sanitizePasskeyLabel,
  toPasskeySummary,
} from '@/server/auth/passkey';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getPasskeyCredentialModel,
  type PasskeyCredentialDoc,
} from '@/server/models/PasskeyCredential';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const finishSchema = z.object({
  challengeId: z.string().min(10).max(200),
  response: z.record(z.string(), z.unknown()),
  name: z.string().trim().max(80).optional(),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:passkey-reg-finish', 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many passkey registration attempts. Please wait.', requestId },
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

  const parsed = finishSchema.safeParse(body);
  if (!parsed.success || !Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json(
      {
        error: 'Invalid passkey registration response.',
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
      purpose: 'register',
      accountId: auth.user.id,
    });
    if (!challengeDoc) {
      return NextResponse.json(
        {
          error: 'Passkey registration session expired. Please try again.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 400, headers: baseHeaders }
      );
    }

    const { rpID, expectedOrigins } = resolveWebAuthnRpConfig(req);
    const verification = await verifyRegistrationResponse({
      response: parsed.data.response as unknown as RegistrationResponseJSON,
      expectedChallenge: challengeDoc.challenge,
      expectedOrigin: expectedOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
    });

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json(
        {
          error: 'Passkey verification failed.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 400, headers: baseHeaders }
      );
    }

    const { credential, credentialDeviceType, credentialBackedUp, aaguid } =
      verification.registrationInfo;

    const PasskeyCredential = getPasskeyCredentialModel(conn);
    const existing = await PasskeyCredential.findOne({ credentialId: credential.id })
      .select('_id')
      .lean();
    if (existing) {
      return NextResponse.json(
        {
          error: 'This passkey is already registered.',
          errorCode: 'auth.passkey_failed',
          requestId,
        },
        { status: 409, headers: baseHeaders }
      );
    }

    const label = sanitizePasskeyLabel(parsed.data.name);
    const created = await PasskeyCredential.create({
      accountId: new Types.ObjectId(auth.user.id),
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: Array.isArray(credential.transports) ? credential.transports : [],
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      aaguid: aaguid || '',
      name: label,
      lastUsedAt: null,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'passkey_added',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `Registered passkey "${label}" for ${auth.user.email}`,
      severity: 'info',
      requestId,
    });

    const summary = toPasskeySummary(
      created.toObject() as PasskeyCredentialDoc & { _id: { toString: () => string } }
    );

    return NextResponse.json(
      {
        ok: true,
        passkey: summary,
        requestId,
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.passkey.register_finish_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error: 'Unable to verify passkey registration.',
        errorCode: 'auth.passkey_failed',
        requestId,
      },
      { status: 400, headers: baseHeaders }
    );
  }
}

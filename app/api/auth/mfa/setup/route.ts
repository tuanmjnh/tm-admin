import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import QRCode from 'qrcode';
import { z } from 'zod';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { verifyMfaChallengeToken } from '@/server/auth/session';
import { buildOtpAuthUri, generateTotpSecret } from '@/server/auth/totp';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { encryptProviderSecret } from '@/server/providers/runtime';
import { checkRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const setupSchema = z
  .object({
    challengeToken: z.string().min(10).max(2048).optional(),
  })
  .optional();

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'auth:mfa-setup', 10, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many MFA setup requests. Please wait.', requestId },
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

  const parsed = setupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid MFA setup request', requestId },
      { status: 400, headers: baseHeaders }
    );
  }

  let targetAccountId: string | null = null;
  if (parsed.data?.challengeToken) {
    const challenge = verifyMfaChallengeToken(parsed.data.challengeToken, 'mfa_setup');
    if (!challenge || !Types.ObjectId.isValid(challenge.accountId)) {
      return NextResponse.json(
        { error: 'MFA setup session expired. Please sign in again.', code: 'CHALLENGE_INVALID', requestId },
        { status: 401, headers: baseHeaders }
      );
    }
    targetAccountId = challenge.accountId;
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

    const secret = generateTotpSecret();
    const pendingSecretEnc = encryptProviderSecret(secret);
    const otpauthUri = buildOtpAuthUri({
      secret,
      accountEmail: account.email,
      issuer: process.env.NEXT_PUBLIC_APP_NAME || 'TM-Admin',
    });
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
    });

    await Account.updateOne(
      { _id: account._id },
      { $set: { 'mfa.pendingSecretEnc': pendingSecretEnc } }
    );

    return NextResponse.json(
      {
        ok: true,
        secret,
        otpauthUri,
        qrDataUrl,
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.mfa.setup_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to initialize MFA setup right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

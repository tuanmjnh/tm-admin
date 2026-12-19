import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { toPasskeySummary } from '@/server/auth/passkey';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getPasskeyCredentialModel,
  type PasskeyCredentialDoc,
} from '@/server/models/PasskeyCredential';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  if (!Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json({ ok: true, items: [], requestId }, { headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database is not connected on this server.', requestId },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const PasskeyCredential = getPasskeyCredentialModel(conn);
    const docs = (await PasskeyCredential.find({
      accountId: new Types.ObjectId(auth.user.id),
    })
      .select('-publicKey')
      .sort({ createdAt: -1 })
      .lean()) as Array<PasskeyCredentialDoc & { _id: { toString: () => string } }>;

    return NextResponse.json(
      {
        ok: true,
        items: docs.map(toPasskeySummary),
        requestId,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.passkey.list_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load passkeys right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

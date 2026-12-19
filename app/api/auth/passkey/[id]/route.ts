import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getPasskeyCredentialModel,
  type PasskeyCredentialDoc,
} from '@/server/models/PasskeyCredential';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const trimmedId = String(id || '').trim();
  if (!trimmedId || !Types.ObjectId.isValid(auth.user.id)) {
    return NextResponse.json(
      { error: 'Invalid passkey identifier.', requestId },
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
    const PasskeyCredential = getPasskeyCredentialModel(conn);
    const ownerId = new Types.ObjectId(auth.user.id);
    const query = Types.ObjectId.isValid(trimmedId)
      ? { accountId: ownerId, $or: [{ _id: new Types.ObjectId(trimmedId) }, { credentialId: trimmedId }] }
      : { accountId: ownerId, credentialId: trimmedId };

    const deleted = (await PasskeyCredential.findOneAndDelete(query).select('-publicKey').lean()) as
      | (PasskeyCredentialDoc & { _id: { toString: () => string } })
      | null;

    if (!deleted) {
      return NextResponse.json(
        { error: 'Passkey not found.', requestId },
        { status: 404, headers: baseHeaders }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'accounts',
      action: 'passkey_removed',
      targetCode: auth.user.linkedEntityCode || auth.user.email,
      summary: `Removed passkey "${deleted.name || 'Passkey'}" for ${auth.user.email}`,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { ok: true, deletedId: deleted._id.toString(), requestId },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.passkey.delete_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete passkey right now.', requestId },
      { status: 500, headers: baseHeaders }
    );
  }
}

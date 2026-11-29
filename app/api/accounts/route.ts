import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { requirePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function toAccountDto(doc: AccountDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    email: doc.email,
    username: doc.username ?? '',
    displayName: doc.displayName,
    role: doc.role,
    linkedEntityCode: doc.linkedEntityCode ?? '',
    active: Boolean(doc.active),
    lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requirePermission(req, 'settings', 'view');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, hubManaged: true, items: [] }, { headers: baseHeaders });
  }

  try {
    const Account = getAccountModel(conn);
    const docs = (await Account.find({})
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .lean()) as unknown as Array<AccountDoc & { _id: { toString: () => string } }>;

    return NextResponse.json(
      { connected: true, hubManaged: true, items: docs.map(toAccountDto) },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'accounts.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load accounts' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * Local password account creation is retired.
 * User identities, credentials, and 2FA are provisioned centrally via TM-Hub.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requirePermission(req, 'settings', 'edit');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  return NextResponse.json(
    {
      error:
        'Local account creation is disabled. Please provision users and passwords centrally in TM-Hub.',
      hubManaged: true,
    },
    { status: 410, headers: baseHeaders }
  );
}

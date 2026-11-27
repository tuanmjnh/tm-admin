import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { invalidateWorkspaceAuthCache, requirePermission } from '@/server/auth/guard';
import { getFallbackAccounts, hashPassword } from '@/server/auth/session';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createAccountSchema = z.object({
  email: z.string().trim().email().max(160),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/)
    .optional()
    .or(z.literal('')),
  displayName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  role: z.enum(['admin', 'staff', 'customer', 'supplier']),
  linkedEntityCode: z.string().trim().max(40).optional().default(''),
  active: z.boolean().optional().default(true),
});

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

  const auth = requirePermission(req, 'settings', 'view');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    const items = Array.from(getFallbackAccounts().values()).map((acc) => ({
      id: acc.id,
      email: acc.email,
      displayName: acc.displayName,
      role: acc.role,
      linkedEntityCode: acc.linkedEntityCode,
      active: true,
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    }));
    return NextResponse.json({ connected: false, items }, { headers: baseHeaders });
  }

  try {
    const Account = getAccountModel(conn);
    const docs = (await Account.find({})
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .lean()) as unknown as Array<AccountDoc & { _id: { toString: () => string } }>;

    return NextResponse.json(
      { connected: true, items: docs.map(toAccountDto) },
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

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:accounts-write', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many account requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = requirePermission(req, 'settings', 'edit');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid account details (valid email, name, role, and 8+ character password required).' },
      { status: 400, headers: baseHeaders }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const normalizedUsername = parsed.data.username?.trim().toLowerCase() || '';
  const passwordHash = hashPassword(parsed.data.password);

  const conn = await getMongoConnection();
  if (!conn) {
    const store = getFallbackAccounts();
    if (store.has(normalizedEmail)) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409, headers: baseHeaders }
      );
    }
    const id = `local-${Date.now()}`;
    store.set(normalizedEmail, {
      id,
      email: normalizedEmail,
      displayName: parsed.data.displayName,
      passwordHash,
      role: parsed.data.role,
      linkedEntityCode: parsed.data.linkedEntityCode.toUpperCase(),
    });
    if (parsed.data.role === 'admin') invalidateWorkspaceAuthCache();
    return NextResponse.json(
      {
        connected: false,
        item: {
          id,
          email: normalizedEmail,
          displayName: parsed.data.displayName,
          role: parsed.data.role,
          linkedEntityCode: parsed.data.linkedEntityCode.toUpperCase(),
          active: true,
          lastLoginAt: null,
          createdAt: new Date().toISOString(),
        },
      },
      { status: 201, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const exists = await Account.exists({ email: normalizedEmail });
    if (exists) {
      return NextResponse.json(
        { error: 'An account with this email already exists.' },
        { status: 409, headers: baseHeaders }
      );
    }

    const created = await Account.create({
      email: normalizedEmail,
      ...(normalizedUsername ? { username: normalizedUsername } : {}),
      displayName: parsed.data.displayName,
      passwordHash,
      role: parsed.data.role,
      linkedEntityCode: parsed.data.linkedEntityCode.toUpperCase(),
      active: parsed.data.active,
    });
    if (created.role === 'admin') invalidateWorkspaceAuthCache();

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: 'create_account',
        targetCode: created.linkedEntityCode || created.email,
        summary: `Created ${created.role} account for ${created.email}`,
        severity: created.role === 'admin' ? 'critical' : 'warning',
      });
    } catch {
      // Non-blocking audit log write
    }

    return NextResponse.json(
      {
        connected: true,
        item: toAccountDto(created.toObject() as AccountDoc & { _id: { toString: () => string } }),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'accounts.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create account' },
      { status: 500, headers: baseHeaders }
    );
  }
}

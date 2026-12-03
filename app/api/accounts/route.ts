import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword } from '@/server/auth/password';
import { invalidateWorkspaceAuthCache, requirePermission } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getAuditLogModel } from '@/server/models/AuditLog';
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
  role: z.enum(['root', 'admin', 'staff', 'customer', 'supplier']).default('staff'),
  roleCodes: z
    .array(z.string().trim().toLowerCase().min(1).max(40))
    .max(10)
    .optional()
    .default([]),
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
    roleCodes: Array.isArray(doc.roleCodes) ? doc.roleCodes : [],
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
    return NextResponse.json(
      { connected: false, standalone: true, items: [] },
      { headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const docs = (await Account.find({})
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .lean()) as unknown as Array<AccountDoc & { _id: { toString: () => string } }>;

    return NextResponse.json(
      { connected: true, standalone: true, items: docs.map(toAccountDto) },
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
 * Creates a standalone MongoDB user account (admin-only RBAC).
 */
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

  const auth = await requirePermission(req, 'settings', 'edit');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid account fields. Password must be at least 8 characters.' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (parsed.data.role === 'root' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Forbidden: only root accounts can create another root account.' },
      { status: 403, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Account = getAccountModel(conn);
    const email = parsed.data.email.toLowerCase();
    const username = parsed.data.username ? parsed.data.username.toLowerCase() : undefined;
    const passwordHash = await hashPassword(parsed.data.password);

    const created = await Account.create({
      email,
      ...(username ? { username } : {}),
      displayName: parsed.data.displayName,
      passwordHash,
      role: parsed.data.role,
      roleCodes: Array.from(new Set(parsed.data.roleCodes)),
      linkedEntityCode: parsed.data.linkedEntityCode.toUpperCase(),
      active: parsed.data.active,
    });

    invalidateWorkspaceAuthCache();

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: 'create_account',
        targetCode: created.linkedEntityCode || created.email,
        summary: `Created standalone account ${created.email} (${created.role})`,
        severity: created.role === 'root' || created.role === 'admin' ? 'critical' : 'warning',
      });
    } catch {
      // Non-blocking audit log write
    }

    const dto = toAccountDto(
      created.toObject() as unknown as AccountDoc & { _id: { toString: () => string } }
    );

    return NextResponse.json(
      { connected: true, standalone: true, item: dto },
      { status: 201, headers: baseHeaders }
    );
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return NextResponse.json(
        { error: 'An account with this email or username already exists.' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'accounts.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create account' },
      { status: 500, headers: baseHeaders }
    );
  }
}

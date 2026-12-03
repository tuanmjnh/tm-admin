import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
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

const updateAccountSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/)
    .optional()
    .or(z.literal('')),
  displayName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(['root', 'admin', 'staff', 'customer', 'supplier']).optional(),
  roleCodes: z
    .array(z.string().trim().toLowerCase().min(1).max(40))
    .max(10)
    .optional(),
  linkedEntityCode: z.string().trim().max(40).optional(),
  active: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional().or(z.literal('')),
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid account identifier' },
      { status: 400, headers: baseHeaders }
    );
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

  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid account update fields. New password must be at least 8 characters.' },
      { status: 400, headers: baseHeaders }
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
    const existing = (await Account.findById(id).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!existing) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404, headers: baseHeaders });
    }

    const nextRole = parsed.data.role ?? existing.role;
    const nextActive = parsed.data.active ?? existing.active;

    if ((existing.role === 'root' || nextRole === 'root') && auth.user.role !== 'root') {
      return NextResponse.json(
        { error: 'Forbidden: only root accounts can modify or assign the root role.' },
        { status: 403, headers: baseHeaders }
      );
    }

    if (auth.user.id === id && nextActive === false) {
      return NextResponse.json(
        { error: 'You cannot deactivate your currently signed-in account.' },
        { status: 409, headers: baseHeaders }
      );
    }

    if (existing.role === 'root' && existing.active && (nextRole !== 'root' || !nextActive)) {
      const otherActiveRoots = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: 'root',
        active: true,
      });
      if (otherActiveRoots === 0) {
        return NextResponse.json(
          { error: 'Cannot demote or disable the last active root account.' },
          { status: 409, headers: baseHeaders }
        );
      }
    }

    if (existing.role === 'admin' && existing.active && (nextRole !== 'admin' && nextRole !== 'root' || !nextActive)) {
      const otherActiveAdmins = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: { $in: ['root', 'admin'] },
        active: true,
      });
      if (otherActiveAdmins === 0) {
        return NextResponse.json(
          { error: 'Cannot demote or disable the last active administrator account.' },
          { status: 409, headers: baseHeaders }
        );
      }
    }

    const updateSet: Record<string, unknown> = {};
    const updateUnset: Record<string, unknown> = {};

    if (parsed.data.username !== undefined) {
      if (parsed.data.username === '') {
        updateUnset.username = 1;
      } else {
        updateSet.username = parsed.data.username.toLowerCase();
      }
    }
    if (parsed.data.displayName !== undefined) updateSet.displayName = parsed.data.displayName;
    if (parsed.data.role !== undefined) updateSet.role = parsed.data.role;
    if (parsed.data.roleCodes !== undefined) {
      updateSet.roleCodes = Array.from(new Set(parsed.data.roleCodes));
    }
    if (parsed.data.linkedEntityCode !== undefined) {
      updateSet.linkedEntityCode = parsed.data.linkedEntityCode.toUpperCase();
    }
    if (parsed.data.active !== undefined) updateSet.active = parsed.data.active;

    let passwordUpdated = false;
    if (parsed.data.newPassword && parsed.data.newPassword.length >= 8) {
      updateSet.passwordHash = await hashPassword(parsed.data.newPassword);
      passwordUpdated = true;
    }

    const updateQuery: Record<string, unknown> = {};
    if (Object.keys(updateSet).length > 0) updateQuery.$set = updateSet;
    if (Object.keys(updateUnset).length > 0) updateQuery.$unset = updateUnset;

    const updated = (await Account.findByIdAndUpdate(id, updateQuery, { new: true })
      .select('-passwordHash')
      .lean()) as (AccountDoc & { _id: { toString: () => string } }) | null;

    if (!updated) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404, headers: baseHeaders });
    }
    invalidateWorkspaceAuthCache();

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: passwordUpdated ? 'update_account_password' : 'update_account',
        targetCode: updated.linkedEntityCode || updated.email,
        summary: `Updated account ${updated.email} (${updated.role}, active=${updated.active}${passwordUpdated ? ', password reset' : ''})`,
        severity:
          updated.role === 'root' || updated.role === 'admin' || passwordUpdated
            ? 'critical'
            : 'warning',
      });
    } catch {
      // Non-blocking audit log write
    }

    return NextResponse.json(
      { connected: true, item: toAccountDto(updated) },
      { headers: baseHeaders }
    );
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 11000) {
      return NextResponse.json(
        { error: 'Username is already in use by another account.' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'accounts.patch_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update account' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:accounts-write', 30, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many account requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requirePermission(req, 'settings', 'delete');
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    auth.response.headers.set('Cache-Control', 'no-store');
    return auth.response;
  }

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid account identifier' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (auth.user.id === id) {
    return NextResponse.json(
      { error: 'You cannot delete your currently signed-in account.' },
      { status: 409, headers: baseHeaders }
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
    const existing = (await Account.findById(id).lean()) as
      | (AccountDoc & { _id: { toString: () => string } })
      | null;
    if (!existing) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404, headers: baseHeaders });
    }

    if (existing.role === 'root' && existing.active) {
      const otherActiveRoots = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: 'root',
        active: true,
      });
      if (otherActiveRoots === 0) {
        return NextResponse.json(
          { error: 'Cannot delete the last active root account.' },
          { status: 409, headers: baseHeaders }
        );
      }
    }

    if (existing.role === 'admin' && existing.active) {
      const otherActiveAdmins = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: { $in: ['root', 'admin'] },
        active: true,
      });
      if (otherActiveAdmins === 0) {
        return NextResponse.json(
          { error: 'Cannot delete the last active administrator account.' },
          { status: 409, headers: baseHeaders }
        );
      }
    }

    await Account.deleteOne({ _id: existing._id });
    invalidateWorkspaceAuthCache();

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: 'delete_account',
        targetCode: existing.linkedEntityCode || existing.email,
        summary: `Deleted standalone account ${existing.email} (${existing.role})`,
        severity: 'critical',
      });
    } catch {
      // Non-blocking audit log write
    }

    return NextResponse.json({ ok: true, id }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'accounts.delete_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete account' },
      { status: 500, headers: baseHeaders }
    );
  }
}

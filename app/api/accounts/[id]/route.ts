import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAccountModel, type AccountDoc } from '@/server/models/Account';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { invalidateWorkspaceAuthCache, requirePermission } from '@/server/auth/guard';
import { hashPassword } from '@/server/auth/session';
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
  role: z.enum(['admin', 'staff', 'customer', 'supplier']).optional(),
  linkedEntityCode: z.string().trim().max(40).optional(),
  active: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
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

  const auth = requirePermission(req, 'settings', 'edit');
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
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid account update fields' },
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

    // Prevent locking out the last active administrator
    const isLosingAdmin =
      existing.role === 'admin' &&
      existing.active &&
      ((parsed.data.role && parsed.data.role !== 'admin') || parsed.data.active === false);

    if (isLosingAdmin) {
      const otherAdmins = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: 'admin',
        active: true,
      });
      if (otherAdmins === 0) {
        return NextResponse.json(
          { error: 'Cannot disable or demote the last active administrator.' },
          { status: 409, headers: baseHeaders }
        );
      }
    }

    const updateFields: Record<string, unknown> = {};
    if (parsed.data.displayName !== undefined) updateFields.displayName = parsed.data.displayName;
    if (parsed.data.role !== undefined) updateFields.role = parsed.data.role;
    if (parsed.data.linkedEntityCode !== undefined) {
      updateFields.linkedEntityCode = parsed.data.linkedEntityCode.toUpperCase();
    }
    if (parsed.data.active !== undefined) updateFields.active = parsed.data.active;
    if (parsed.data.newPassword) {
      updateFields.passwordHash = hashPassword(parsed.data.newPassword);
    }

    const updated = (await Account.findByIdAndUpdate(
      id,
      { $set: updateFields },
      { new: true }
    )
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
        action: parsed.data.newPassword ? 'reset_account_password' : 'update_account',
        targetCode: updated.linkedEntityCode || updated.email,
        summary: `Updated account ${updated.email} (${updated.role}, active=${updated.active})`,
        severity: updated.role === 'admin' || Boolean(parsed.data.newPassword) ? 'critical' : 'warning',
      });
    } catch {
      // Non-blocking audit log write
    }

    return NextResponse.json(
      { connected: true, item: toAccountDto(updated) },
      { headers: baseHeaders }
    );
  } catch (err) {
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

  const auth = requirePermission(req, 'settings', 'delete');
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

    if (existing.role === 'admin' && existing.active) {
      const otherAdmins = await Account.countDocuments({
        _id: { $ne: existing._id },
        role: 'admin',
        active: true,
      });
      if (otherAdmins === 0) {
        return NextResponse.json(
          { error: 'Cannot delete the last active administrator.' },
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
        summary: `Deleted account ${existing.email} (${existing.role})`,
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

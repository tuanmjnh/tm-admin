import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import {
  getRoleModel,
  loadSystemRouteLookup,
  serializeRole,
  type RoleDoc,
} from '@/server/models/Role';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { invalidateRbacCache } from '@/server/policies/permissions';
import { updateRoleSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'staff', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid role identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateRoleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Role = getRoleModel(conn);
    const existing = await Role.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Role not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (existing.code.toLowerCase() === 'root' && auth.user.role !== 'root') {
      return NextResponse.json(
        { error: 'Forbidden: only root accounts can modify the root role' },
        { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (existing.isSystem) {
      if (parsed.data.isSystem === false) {
        return NextResponse.json(
          { error: 'Cannot downgrade a system role' },
          { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }
      if (parsed.data.code && parsed.data.code.toLowerCase() !== existing.code.toLowerCase()) {
        return NextResponse.json(
          { error: 'Cannot rename the code of a system role' },
          { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }
    }

    const updatePayload = { ...parsed.data };
    if (existing.code.toLowerCase() !== 'root' && updatePayload.permissions) {
      updatePayload.permissions = Object.fromEntries(
        Object.entries(updatePayload.permissions).map(([mod, actions]) => [
          mod,
          actions.filter((act) => act !== 'delete'),
        ])
      );
    }

    const updated = await Role.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Role not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    invalidateRbacCache();

    await getAuditLogModel(conn)
      .create({
        module: 'settings',
        action: 'role_updated',
        summary: `Cập nhật phân quyền vai trò ${updated.name} (${updated.code})`,
        actor: auth.user?.displayName || 'Hệ thống',
        targetCode: updated.code,
        severity: 'info',
      })
      .catch(() => {});

    const routeLookup = await loadSystemRouteLookup(conn);
    return NextResponse.json(
      {
        connected: true,
        item: serializeRole(
          updated as unknown as RoleDoc & { _id: { toString: () => string } },
          routeLookup
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Role code already exists' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'roles.update_failed', requestId, {
      roleId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update role' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'staff', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid role identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Role = getRoleModel(conn);
    const existing = await Role.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Role not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (existing.isSystem) {
      return NextResponse.json(
        { error: 'Cannot delete system role' },
        { status: 403, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    if (permanent) {
      await Role.findByIdAndDelete(id);
    } else {
      await Role.findByIdAndUpdate(id, {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: auth.user?.displayName || auth.user?.email || '',
        },
      });
    }
    invalidateRbacCache();
    await getAuditLogModel(conn)
      .create({
        module: 'settings',
        action: permanent ? 'role_deleted' : 'role_trashed',
        summary: `${permanent ? 'Xóa vĩnh viễn' : 'Chuyển thùng rác'} vai trò tùy chỉnh ${existing.name} (${existing.code})`,
        actor: auth.user?.displayName || 'Hệ thống',
        targetCode: existing.code,
        severity: 'warning',
      })
      .catch(() => {});

    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'roles.delete_failed', requestId, {
      roleId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete role' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

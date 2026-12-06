import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getStaffModel, type StaffDoc } from '@/server/models/Staff';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateStaffSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeStaff(doc: StaffDoc & { _id: { toString: () => string } }) {
  const allowances = Array.isArray(doc.allowances) ? doc.allowances : [];
  const computedAllowance =
    allowances.length > 0
      ? allowances.reduce((sum, item) => sum + (Number(item.amount) || 0), 0)
      : (doc.allowance ?? 0);
  return {
    id: doc._id.toString(),
    staffCode: doc.staffCode,
    fullName: doc.fullName,
    department: doc.department,
    position: doc.position,
    phone: doc.phone ?? '',
    email: doc.email ?? '',
    hubUserId: doc.hubUserId ?? '',
    workStatus: doc.workStatus ?? 'official',
    jobDescription: doc.jobDescription ?? '',
    baseSalary: doc.baseSalary ?? 0,
    allowance: computedAllowance,
    allowances,
    workDays: doc.workDays ?? 26,
    status: doc.status,
    joinedAt: doc.joinedAt ?? '',
    note: doc.note ?? '',
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'staff', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid staff ID' },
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

  const parsed = updateStaffSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid staff payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Staff = getStaffModel(conn);
    const patchPayload: Record<string, unknown> = { ...parsed.data };
    if (Array.isArray(parsed.data.allowances)) {
      patchPayload.allowance = parsed.data.allowances.reduce((sum, item) => sum + item.amount, 0);
    }
    const updated = await Staff.findByIdAndUpdate(
      id,
      { $set: patchPayload },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Staff record not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'staff',
      action: 'Cập nhật nhân sự',
      summary: `${updated.staffCode ?? id} · ${updated.fullName}`,
      targetCode: updated.staffCode ?? id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeStaff(updated as unknown as StaffDoc & { _id: { toString: () => string } }),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'staff.update_failed', requestId, {
      staffId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update staff record' },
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
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid staff ID' },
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
    const Staff = getStaffModel(conn);
    const deleted = await Staff.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Staff record not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'staff',
      action: 'Xóa nhân sự',
      summary: `${deleted.staffCode ?? id} · ${deleted.fullName ?? id}`,
      targetCode: deleted.staffCode ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deleted: true },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'staff.delete_failed', requestId, {
      staffId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete staff record' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

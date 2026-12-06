import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel, type CustomerDoc } from '@/server/models/Customer';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateCustomerSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeCustomer(doc: CustomerDoc & { _id: { toString: () => string } }) {
  const raw = doc as unknown as Record<string, unknown>;
  const addresses = Array.isArray(raw.addresses)
    ? (raw.addresses as Array<Record<string, unknown>>)
    : [];
  const primaryAddr = addresses.find((a) => a && a.isDefault === true) ?? addresses[0];
  const metrics =
    raw.metrics && typeof raw.metrics === 'object'
      ? (raw.metrics as Record<string, unknown>)
      : {};
  const customerCode = String(
    raw.customerCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase()
  );
  const name =
    (typeof raw.name === 'string' && raw.name.trim()) ||
    (typeof primaryAddr?.recipientName === 'string' && primaryAddr.recipientName.trim()) ||
    (typeof primaryAddr?.fullName === 'string' && primaryAddr.fullName.trim()) ||
    customerCode;

  return {
    id: doc._id.toString(),
    customerCode,
    name,
    phone: String(raw.phone ?? primaryAddr?.phone ?? ''),
    email: String(raw.email ?? ''),
    segment: doc.segment ?? 'retail',
    segmentCode: typeof raw.segmentCode === 'string' ? raw.segmentCode.trim().toUpperCase() : '',
    hubUserId: typeof raw.hubUserId === 'string' ? raw.hubUserId.trim() : '',
    loyaltyPoints: Math.max(0, Number(raw.loyaltyPoints ?? metrics.loyaltyPoints ?? 0) || 0),
    address:
      (typeof raw.address === 'string' && raw.address.trim()) ||
      (primaryAddr
        ? [primaryAddr.street, primaryAddr.ward, primaryAddr.district, primaryAddr.city ?? primaryAddr.province]
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .join(', ')
        : ''),
    totalOrders: Number(raw.totalOrders ?? metrics.totalOrders ?? 0) || 0,
    totalSpent: Number(raw.totalSpent ?? metrics.totalSpent ?? 0) || 0,
    note: String(raw.note ?? ''),
    active:
      typeof raw.active === 'boolean'
        ? raw.active
        : typeof raw.isActive === 'boolean'
          ? raw.isActive
          : true,
    createdAt: formatDate(doc.createdAt),
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'customers', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid customer ID' },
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

  const parsed = updateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid customer payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Customer = getCustomerModel(conn);
    const updated = await Customer.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật khách hàng',
      summary: `${updated.customerCode ?? id} · ${updated.name}`,
      targetCode: updated.customerCode ?? id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeCustomer(
          updated as unknown as CustomerDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'customers.update_failed', requestId, {
      customerId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update customer' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'customers', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid customer ID' },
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
    const Customer = getCustomerModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Customer.findByIdAndDelete(id).lean()
      : await Customer.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Customer not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: permanent ? 'Xóa vĩnh viễn khách hàng' : 'Chuyển khách hàng vào thùng rác',
      summary: `${deleted.customerCode ?? id} · ${deleted.name ?? id}`,
      targetCode: deleted.customerCode ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'customers.delete_failed', requestId, {
      customerId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete customer' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

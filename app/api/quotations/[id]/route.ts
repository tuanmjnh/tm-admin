import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getQuotationModel } from '@/server/models/Quotation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { updateQuotation } from '@/server/services/quotationService';
import { updateQuotationSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid quotation ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateQuotationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid quotation payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const item = await updateQuotation(conn, { id, data: parsed.data });
    return NextResponse.json({ connected: true, item }, { headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'quotations.update_failed',
      fallbackMessage: 'Unable to update quotation',
      headers: baseHeaders,
      extraMeta: { quotationId: id },
    });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid quotation ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Quotation = getQuotationModel(conn);
    const existing = await Quotation.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
    }
    if (existing.status === 'converted') {
      return NextResponse.json(
        { error: 'Converted quotations cannot be deleted' },
        { status: 409, headers: baseHeaders }
      );
    }

    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    if (permanent) {
      await Quotation.findByIdAndDelete(id);
    } else {
      await Quotation.findByIdAndUpdate(id, {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: auth.user.displayName || auth.user.email || '',
        },
      });
    }

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: permanent ? 'quotation_deleted' : 'quotation_trashed',
        summary: `${permanent ? 'Xóa vĩnh viễn' : 'Chuyển thùng rác'} báo giá ${existing.code} (${existing.customerName})`,
        actor: auth.user.displayName || auth.user.email || 'Admin',
        targetCode: existing.code,
        severity: 'warning',
      })
      .catch(() => {});

    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'quotations.delete_failed', requestId, {
      quotationId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete quotation' },
      { status: 500, headers: baseHeaders }
    );
  }
}

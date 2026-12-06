import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getShippingCarrierModel,
  mergeCarrierCredentials,
  serializeShippingCarrier,
  type ShippingCarrierDoc,
} from '@/server/models/ShippingCarrier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateShippingCarrierSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid carrier ID' }, { status: 400, headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updateShippingCarrierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shipping carrier update payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    const existing = await Carrier.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Shipping carrier not found' }, { status: 404, headers });
    }

    if (parsed.data.isDefault) {
      await Carrier.updateMany({ _id: { $ne: id }, isDefault: true }, { $set: { isDefault: false } });
    }

    const updateSet: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updateSet.title = parsed.data.title;
    if (parsed.data.logo !== undefined) updateSet.logo = parsed.data.logo;
    if (parsed.data.environment !== undefined) updateSet.environment = parsed.data.environment;
    if (parsed.data.isActive !== undefined) updateSet.isActive = parsed.data.isActive;
    if (parsed.data.isDefault !== undefined) updateSet.isDefault = parsed.data.isDefault;
    if (parsed.data.rateCard !== undefined) {
      updateSet.rateCard = { ...(existing.rateCard ?? {}), ...parsed.data.rateCard };
    }
    if (parsed.data.settings !== undefined) {
      updateSet.settings = { ...(existing.settings ?? {}), ...parsed.data.settings };
    }

    if (parsed.data.credentials !== undefined) {
      const mergedCreds = mergeCarrierCredentials(existing.credentials, parsed.data.credentials);
      updateSet.credentials = mergedCreds;
      const hasAny = Boolean(
        mergedCreds.username ||
          mergedCreds.appId ||
          mergedCreds.customerCode ||
          mergedCreds.accessTokenEncrypted ||
          mergedCreds.webhookSecretEncrypted ||
          mergedCreds.appSecretEncrypted ||
          mergedCreds.passwordEncrypted
      );
      updateSet.isConnected = parsed.data.isConnected ?? hasAny;
    } else if (parsed.data.isConnected !== undefined) {
      updateSet.isConnected = parsed.data.isConnected;
    }

    const updated = await Carrier.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Shipping carrier not found' }, { status: 404, headers });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật hãng vận chuyển',
      summary: `${updated.code} · ${updated.title}`,
      targetCode: updated.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeShippingCarrier(
          updated as unknown as ShippingCarrierDoc & { _id: { toString: () => string } }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.carriers.update_failed', requestId, {
      carrierId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update shipping carrier' }, { status: 500, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid carrier ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    const deleted = await Carrier.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Shipping carrier not found' }, { status: 404, headers });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Xóa hãng vận chuyển',
      summary: `${deleted.code ?? id} · ${deleted.title ?? id}`,
      targetCode: deleted.code ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'shipping.carriers.delete_failed', requestId, {
      carrierId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete shipping carrier' }, { status: 500, headers });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel } from '@/server/models/Order';
import { getShippingCarrierModel } from '@/server/models/ShippingCarrier';
import { getShipmentModel, serializeShipment, type ShipmentDoc } from '@/server/models/Shipment';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateShipmentSchema } from '@/server/validation/schemas';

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
    return NextResponse.json({ error: 'Invalid shipment ID' }, { status: 400, headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updateShipmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shipment update payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Shipment = getShipmentModel(conn);
    const existing = await Shipment.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404, headers });
    }

    const updateOps: Record<string, unknown> = {};
    const setFields: Record<string, unknown> = {};
    if (parsed.data.status !== undefined) setFields.status = parsed.data.status;
    if (parsed.data.trackingNumber !== undefined) setFields.trackingNumber = parsed.data.trackingNumber;
    if (parsed.data.shippingFee !== undefined) setFields.shippingFee = parsed.data.shippingFee;
    if (parsed.data.codAmount !== undefined) setFields.codAmount = parsed.data.codAmount;
    if (parsed.data.note !== undefined) setFields.note = parsed.data.note;
    if (parsed.data.items !== undefined) {
      setFields.items = parsed.data.items.map((line) => ({
        productId: line.productId ?? '',
        sku: line.sku ?? '',
        variantSku: (line.variantSku ?? '').trim().toUpperCase(),
        productName: line.productName,
        quantity: line.quantity,
      }));
    }
    if (Object.keys(setFields).length > 0) updateOps.$set = setFields;

    if (parsed.data.status && (parsed.data.status !== existing.status || parsed.data.description || parsed.data.location)) {
      updateOps.$push = {
        trackingLogs: {
          timestamp: new Date(),
          status: parsed.data.status,
          rawStatus: parsed.data.status,
          location: parsed.data.location || '',
          description: parsed.data.description || `Cập nhật trạng thái: ${parsed.data.status}`,
          source: 'manual',
        },
      };
    }

    const updated = await Shipment.findByIdAndUpdate(id, updateOps, {
      new: true,
      runValidators: true,
    }).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404, headers });
    }

    // Auto-complete linked Order on delivered if carrier setting allows AND no other active parcel is still pending
    if (parsed.data.status === 'delivered' && updated.orderId && Types.ObjectId.isValid(updated.orderId)) {
      const Carrier = getShippingCarrierModel(conn);
      const carrier = await Carrier.findOne({ code: updated.carrierCode }).lean();
      if (carrier?.settings?.autoCompleteOrderOnDelivered !== false) {
        const siblingOpenCount = await Shipment.countDocuments({
          orderId: updated.orderId,
          _id: { $ne: updated._id },
          status: { $nin: ['delivered', 'cancelled', 'returned'] },
        });
        if (siblingOpenCount === 0) {
          const Order = getOrderModel(conn);
          await Order.findOneAndUpdate(
            { _id: updated.orderId, status: { $ne: 'cancelled' } },
            { $set: { status: 'completed' } }
          );
        }
      }
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật vận đơn',
      summary: `${updated.code} · ${updated.status}`,
      targetCode: updated.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeShipment(
          updated as unknown as ShipmentDoc & { _id: { toString: () => string } }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.shipments.update_failed', requestId, {
      shipmentId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update shipment' }, { status: 500, headers });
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
    return NextResponse.json({ error: 'Invalid shipment ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Shipment = getShipmentModel(conn);
    const deleted = await Shipment.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404, headers });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Xóa vận đơn',
      summary: `${deleted.code ?? id}`,
      targetCode: deleted.code ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'shipping.shipments.delete_failed', requestId, {
      shipmentId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete shipment' }, { status: 500, headers });
  }
}

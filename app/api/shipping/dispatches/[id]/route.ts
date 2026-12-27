import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getStaffModel } from '@/server/models/Staff';
import { getDeliveryTripModel } from '@/server/models/DeliveryTrip';
import {
  getDeliveryDispatchModel,
  serializeDeliveryDispatch,
  type DeliveryDispatchDoc,
  type DeliveryDispatchStatus,
} from '@/server/models/DeliveryDispatch';
import {
  buildAllocationLineKey,
  computeOrderAllocationSummary,
  validateDispatchItemAllocation,
} from '@/server/shipping/dispatchAllocation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateDeliveryDispatchSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid dispatch id' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Dispatch = getDeliveryDispatchModel(conn);
    const doc = await Dispatch.findById(id).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Delivery dispatch not found' }, { status: 404, headers });
    }
    return NextResponse.json(
      {
        connected: true,
        item: serializeDeliveryDispatch(
          doc as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.dispatches.get_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load delivery dispatch' },
      { status: 500, headers }
    );
  }
}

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
    return NextResponse.json({ error: 'Invalid dispatch id' }, { status: 400, headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updateDeliveryDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid dispatch update payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Dispatch = getDeliveryDispatchModel(conn);
    const Order = getOrderModel(conn);
    const Trip = getDeliveryTripModel(conn);
    const Staff = getStaffModel(conn);

    const existing = await Dispatch.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Delivery dispatch not found' }, { status: 404, headers });
    }

    const data = parsed.data;
    const nextStatus: DeliveryDispatchStatus = data.status ?? existing.status;

    // Re-validate over-allocation if items updated or dispatch reactivated from cancelled
    const itemsChanged = data.items !== undefined;
    const reactivated = existing.status === 'cancelled' && nextStatus !== 'cancelled';
    if ((itemsChanged || reactivated) && existing.orderId && Types.ObjectId.isValid(existing.orderId)) {
      const orderDoc = (await Order.findById(existing.orderId).lean()) as OrderDoc | null;
      if (orderDoc) {
        const otherDispatches = await Dispatch.find({
          orderId: existing.orderId,
          isDeleted: { $ne: true },
        })
          .select({ status: 1, items: 1 })
          .lean();
        const allocCheck = validateDispatchItemAllocation(
          orderDoc.items ?? [],
          data.items ?? existing.items,
          otherDispatches as unknown as Array<
            DeliveryDispatchDoc & { _id: { toString: () => string } }
          >,
          id
        );
        if (!allocCheck.ok) {
          return NextResponse.json(
            {
              error: allocCheck.error,
              code: 'OVER_ALLOCATED',
              overAllocated: allocCheck.overAllocated,
            },
            { status: 409, headers }
          );
        }
      }
    }

    const $set: Record<string, unknown> = {};
    if (data.packageCode !== undefined) $set.packageCode = data.packageCode;
    if (data.investorName !== undefined) $set.investorName = data.investorName;
    if (data.stopOrder !== undefined) $set.stopOrder = data.stopOrder;
    if (data.area !== undefined) $set.area = data.area;
    if (data.destinationName !== undefined) $set.destinationName = data.destinationName;
    if (data.deliveryAddress !== undefined) $set.deliveryAddress = data.deliveryAddress;
    if (data.recipientName !== undefined) $set.recipientName = data.recipientName;
    if (data.recipientPhone !== undefined) $set.recipientPhone = data.recipientPhone;
    if (data.installationNote !== undefined) $set.installationNote = data.installationNote;
    if (data.scheduledDate !== undefined) $set.scheduledDate = data.scheduledDate;
    if (data.timeSlot !== undefined) $set.timeSlot = data.timeSlot;
    if (data.driverStaffId !== undefined) $set.driverStaffId = data.driverStaffId;
    if (data.driverName !== undefined) $set.driverName = data.driverName;
    if (data.driverPhone !== undefined) $set.driverPhone = data.driverPhone;
    if (data.installerNames !== undefined) $set.installerNames = data.installerNames;
    if (data.vehicleLabel !== undefined) $set.vehicleLabel = data.vehicleLabel;
    if (data.deliveryMode !== undefined) $set.deliveryMode = data.deliveryMode;
    if (data.carrierCode !== undefined) $set.carrierCode = data.carrierCode;
    if (data.carrierName !== undefined) $set.carrierName = data.carrierName;
    if (data.trackingNumber !== undefined) $set.trackingNumber = data.trackingNumber;
    if (data.shippingFee !== undefined) $set.shippingFee = Math.max(0, Math.round(data.shippingFee));
    if (data.feePayer !== undefined) $set.feePayer = data.feePayer;
    if (data.feeNote !== undefined) $set.feeNote = data.feeNote;
    if (data.proofImages !== undefined) $set.proofImages = data.proofImages.filter(Boolean);
    if (data.note !== undefined) $set.note = data.note;

    // Handle trip link / unlink
    if (data.tripId !== undefined) {
      if (data.tripId === '') {
        $set.tripId = '';
        $set.tripCode = '';
      } else {
        if (!Types.ObjectId.isValid(data.tripId)) {
          return NextResponse.json({ error: 'Invalid tripId' }, { status: 400, headers });
        }
        const tripDoc = await Trip.findById(data.tripId).lean();
        if (!tripDoc) {
          return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
        }
        $set.tripId = data.tripId;
        $set.tripCode = tripDoc.tripCode;
        if (data.scheduledDate === undefined && !existing.scheduledDate && tripDoc.scheduledDate) {
          $set.scheduledDate = tripDoc.scheduledDate;
        }
        if (data.driverStaffId === undefined && !existing.driverStaffId && tripDoc.driverStaffId) {
          $set.driverStaffId = tripDoc.driverStaffId;
          $set.driverName = tripDoc.driverName;
          $set.driverPhone = tripDoc.driverPhone;
        }
        if (data.vehicleLabel === undefined && !existing.vehicleLabel && tripDoc.vehicleLabel) {
          $set.vehicleLabel = tripDoc.vehicleLabel;
        }
      }
    }

    // Resolve staff name/phone if driverStaffId changed without explicit name
    if (
      data.driverStaffId &&
      Types.ObjectId.isValid(data.driverStaffId) &&
      data.driverName === undefined
    ) {
      const staffDoc = await Staff.findById(data.driverStaffId)
        .select({ fullName: 1, phone: 1 })
        .lean();
      if (staffDoc) {
        $set.driverName = staffDoc.fullName ?? '';
        if (data.driverPhone === undefined) $set.driverPhone = staffDoc.phone ?? '';
      }
    }

    // Items + deliveredQuantity preservation and partial/full delivery handling
    const prevDeliveredByKey = new Map<string, number>();
    for (const prevLine of existing.items ?? []) {
      const k = buildAllocationLineKey(prevLine);
      prevDeliveredByKey.set(k, Math.max(prevDeliveredByKey.get(k) ?? 0, Number(prevLine.deliveredQuantity ?? 0)));
    }

    const baseItems = (data.items ?? existing.items).map((line) => {
      const qty = Math.max(1, Number(line.quantity ?? 1));
      const key = buildAllocationLineKey(line);
      const hasExplicitPositive = typeof line.deliveredQuantity === 'number' && line.deliveredQuantity > 0;
      const preserved = hasExplicitPositive
        ? Math.min(line.deliveredQuantity!, qty)
        : Math.min(prevDeliveredByKey.get(key) ?? 0, qty);
      return {
        productId: line.productId ?? '',
        sku: line.sku ?? '',
        variantSku: (line.variantSku ?? '').trim().toUpperCase(),
        productName: line.productName,
        spec: line.spec ?? '',
        uom: line.uom ?? '',
        quantity: qty,
        deliveredQuantity:
          data.items !== undefined && typeof line.deliveredQuantity === 'number' && (data.status === 'delivered' || data.status === 'accepted')
            ? Math.min(Math.max(0, line.deliveredQuantity), qty)
            : preserved,
      };
    });

    if (data.status === 'delivered' || data.status === 'accepted') {
      $set.status = data.status;
      $set.deliveredAt = existing.deliveredAt ?? new Date();
      // If caller sent explicit per-line items with deliveredQuantity, keep exact values;
      // otherwise default any 0 line to full quantity (legacy 1-click complete behavior).
      const hasExplicitPartialPayload =
        data.items !== undefined && data.items.some((l) => typeof l.deliveredQuantity === 'number' && l.deliveredQuantity > 0);
      $set.items = baseItems.map((line) => ({
        ...line,
        deliveredQuantity: hasExplicitPartialPayload
          ? Math.min(Math.max(0, line.deliveredQuantity), line.quantity)
          : line.deliveredQuantity > 0
            ? Math.min(line.deliveredQuantity, line.quantity)
            : line.quantity,
      }));
    } else {
      if (data.status !== undefined) $set.status = data.status;
      if (data.items !== undefined) $set.items = baseItems;
    }

    const updateDoc: Record<string, unknown> = { $set };
    if (data.status !== undefined || data.logDescription) {
      const actor = auth.user.displayName || auth.user.email || 'Admin';
      updateDoc.$push = {
        activityLogs: {
          timestamp: new Date(),
          status: nextStatus,
          actor,
          location: data.logLocation || data.area || existing.area || existing.destinationName,
          description:
            data.logDescription ||
            `Cập nhật trạng thái phiếu ${existing.dispatchCode} → ${nextStatus}`,
        },
      };
    }

    const updated = await Dispatch.findByIdAndUpdate(id, updateDoc, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ error: 'Delivery dispatch not found' }, { status: 404, headers });
    }

    // Auto-complete linked Order when all ordered quantities are delivered/accepted across active stops
    let orderAutoCompleted = false;
    if (
      (nextStatus === 'delivered' || nextStatus === 'accepted') &&
      updated.orderId &&
      Types.ObjectId.isValid(updated.orderId)
    ) {
      const orderDoc = (await Order.findById(updated.orderId).select({ status: 1, items: 1 }).lean()) as
        | (Pick<OrderDoc, 'status' | 'items'>)
        | null;
      if (orderDoc && orderDoc.status !== 'cancelled' && orderDoc.status !== 'completed') {
        const allOrderStops = await Dispatch.find({
          orderId: updated.orderId,
          isDeleted: { $ne: true },
        })
          .select({ status: 1, items: 1 })
          .lean();
        const allocSummary = computeOrderAllocationSummary(
          orderDoc.items ?? [],
          allOrderStops as unknown as Array<DeliveryDispatchDoc & { _id: { toString: () => string } }>
        );
        const totalOrdered = allocSummary.reduce((s, a) => s + a.orderedQty, 0);
        const totalDelivered = allocSummary.reduce((s, a) => s + a.deliveredQty, 0);
        const hasPendingStop = allOrderStops.some(
          (st) => st.status !== 'cancelled' && st.status !== 'delivered' && st.status !== 'accepted'
        );
        if (totalOrdered > 0 && totalDelivered >= totalOrdered && !hasPendingStop) {
          await Order.findOneAndUpdate(
            { _id: updated.orderId, status: { $nin: ['cancelled', 'completed'] } },
            { $set: { status: 'completed' } }
          );
          orderAutoCompleted = true;
        }
      }
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật phiếu phân giao nội bộ',
      summary: `${updated.dispatchCode} · ${updated.destinationName} (${updated.status})${
        orderAutoCompleted ? ' · Tự động hoàn tất đơn' : ''
      }`,
      targetCode: updated.dispatchCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        orderAutoCompleted,
        item: serializeDeliveryDispatch(
          updated as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.dispatches.update_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update delivery dispatch' },
      { status: 500, headers }
    );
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
    return NextResponse.json({ error: 'Invalid dispatch id' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Dispatch = getDeliveryDispatchModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Dispatch.findByIdAndDelete(id).lean()
      : await Dispatch.findOneAndUpdate(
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
      return NextResponse.json({ error: 'Delivery dispatch not found' }, { status: 404, headers });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: permanent ? 'Xóa vĩnh viễn phiếu phân giao nội bộ' : 'Chuyển phiếu phân giao vào thùng rác',
      summary: `${deleted.dispatchCode} · ${deleted.destinationName}`,
      targetCode: deleted.dispatchCode,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent, id },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.dispatches.delete_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete delivery dispatch' },
      { status: 500, headers }
    );
  }
}

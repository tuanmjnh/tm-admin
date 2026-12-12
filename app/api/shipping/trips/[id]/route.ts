import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getStaffModel } from '@/server/models/Staff';
import {
  getDeliveryTripModel,
  serializeDeliveryTrip,
  type DeliveryTripDoc,
} from '@/server/models/DeliveryTrip';
import {
  getDeliveryDispatchModel,
  serializeDeliveryDispatch,
  type DeliveryDispatchDoc,
} from '@/server/models/DeliveryDispatch';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateDeliveryTripSchema } from '@/server/validation/schemas';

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
    return NextResponse.json({ error: 'Invalid trip id' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Trip = getDeliveryTripModel(conn);
    const Dispatch = getDeliveryDispatchModel(conn);
    const [tripDoc, stopDocs] = await Promise.all([
      Trip.findById(id).lean(),
      Dispatch.find({ tripId: id }).sort({ stopOrder: 1, createdAt: 1 }).lean(),
    ]);

    if (!tripDoc) {
      return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
    }

    const activeStops = stopDocs.filter((s) => s.status !== 'cancelled');
    const summary = {
      totalStops: activeStops.length,
      completedStops: activeStops.filter(
        (s) => s.status === 'delivered' || s.status === 'accepted'
      ).length,
      totalUnits: activeStops.reduce(
        (sum, s) => sum + (s.items ?? []).reduce((ls, l) => ls + Number(l.quantity ?? 0), 0),
        0
      ),
    };

    return NextResponse.json(
      {
        connected: true,
        item: serializeDeliveryTrip(
          tripDoc as unknown as DeliveryTripDoc & { _id: { toString: () => string } },
          summary
        ),
        stops: stopDocs.map((s) =>
          serializeDeliveryDispatch(
            s as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
          )
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.trips.get_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load delivery trip' }, { status: 500, headers });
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
    return NextResponse.json({ error: 'Invalid trip id' }, { status: 400, headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updateDeliveryTripSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid delivery trip update payload', details: parsed.error.flatten().fieldErrors },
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
    const Trip = getDeliveryTripModel(conn);
    const Dispatch = getDeliveryDispatchModel(conn);
    const Staff = getStaffModel(conn);

    const existing = await Trip.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
    }

    const data = parsed.data;
    const $set: Record<string, unknown> = {};
    if (data.title !== undefined) $set.title = data.title;
    if (data.scheduledDate !== undefined) $set.scheduledDate = data.scheduledDate;
    if (data.timeSlot !== undefined) $set.timeSlot = data.timeSlot;
    if (data.area !== undefined) $set.area = data.area;
    if (data.driverStaffId !== undefined) $set.driverStaffId = data.driverStaffId;
    if (data.driverName !== undefined) $set.driverName = data.driverName;
    if (data.driverPhone !== undefined) $set.driverPhone = data.driverPhone;
    if (data.installerStaffIds !== undefined) {
      $set.installerStaffIds = data.installerStaffIds.filter((sid) => Types.ObjectId.isValid(sid));
    }
    if (data.installerNames !== undefined) $set.installerNames = data.installerNames;
    if (data.vehicleLabel !== undefined) $set.vehicleLabel = data.vehicleLabel;
    if (data.status !== undefined) $set.status = data.status;
    if (data.note !== undefined) $set.note = data.note;

    if (
      data.driverStaffId &&
      Types.ObjectId.isValid(data.driverStaffId) &&
      data.driverName === undefined
    ) {
      const driverDoc = await Staff.findById(data.driverStaffId)
        .select({ fullName: 1, phone: 1 })
        .lean();
      if (driverDoc) {
        $set.driverName = driverDoc.fullName ?? '';
        if (data.driverPhone === undefined) $set.driverPhone = driverDoc.phone ?? '';
      }
    }

    const updated = await Trip.findByIdAndUpdate(id, { $set }, { new: true }).lean();
    if (!updated) {
      return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
    }

    // Re-sync attached dispatchIds if provided
    if (data.dispatchIds !== undefined) {
      const validIds = data.dispatchIds.filter((did) => Types.ObjectId.isValid(did));
      // Detach stops no longer in list
      await Dispatch.updateMany(
        { tripId: id, _id: { $nin: validIds } },
        { $set: { tripId: '', tripCode: '', stopOrder: 0 } }
      );
      for (let i = 0; i < validIds.length; i += 1) {
        await Dispatch.updateOne(
          { _id: validIds[i] },
          {
            $set: {
              tripId: id,
              tripCode: updated.tripCode,
              stopOrder: i + 1,
              scheduledDate: updated.scheduledDate,
              timeSlot: updated.timeSlot,
              driverStaffId: updated.driverStaffId,
              driverName: updated.driverName,
              driverPhone: updated.driverPhone,
              installerNames: updated.installerNames,
              vehicleLabel: updated.vehicleLabel,
            },
          }
        );
        await Dispatch.updateOne(
          { _id: validIds[i], status: { $in: ['unscheduled', 'rescheduled'] } },
          { $set: { status: 'scheduled' } }
        );
      }
    } else if (data.syncStopsToTrip) {
      // Sync updated schedule/crew/vehicle to already attached non-final stops
      await Dispatch.updateMany(
        { tripId: id, status: { $nin: ['delivered', 'accepted', 'cancelled'] } },
        {
          $set: {
            scheduledDate: updated.scheduledDate,
            timeSlot: updated.timeSlot,
            driverStaffId: updated.driverStaffId,
            driverName: updated.driverName,
            driverPhone: updated.driverPhone,
            installerNames: updated.installerNames,
            vehicleLabel: updated.vehicleLabel,
          },
        }
      );
    }

    // Move scheduled stops to in_transit when trip starts
    if (data.status === 'in_progress' || data.status === 'dispatched') {
      const actor = auth.user.displayName || auth.user.email || 'Admin';
      const targetStopStatus = data.status === 'in_progress' ? 'in_transit' : 'scheduled';
      await Dispatch.updateMany(
        {
          tripId: id,
          status: { $in: data.status === 'in_progress' ? ['unscheduled', 'scheduled'] : ['unscheduled'] },
        },
        {
          $set: { status: targetStopStatus },
          $push: {
            activityLogs: {
              timestamp: new Date(),
              status: targetStopStatus,
              actor,
              location: updated.area || updated.title,
              description: `Chuyến ${updated.tripCode} chuyển trạng thái ${data.status}`,
            },
          },
        }
      );
    }

    const attachedStops = await Dispatch.find({ tripId: id })
      .select({ status: 1, items: 1 })
      .lean();
    const activeStops = attachedStops.filter((s) => s.status !== 'cancelled');
    const summary = {
      totalStops: activeStops.length,
      completedStops: activeStops.filter(
        (s) => s.status === 'delivered' || s.status === 'accepted'
      ).length,
      totalUnits: activeStops.reduce(
        (sum, s) => sum + (s.items ?? []).reduce((ls, l) => ls + Number(l.quantity ?? 0), 0),
        0
      ),
    };

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật chuyến giao hàng nội bộ',
      summary: `${updated.tripCode} · ${updated.title} (${updated.status})`,
      targetCode: updated.tripCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeDeliveryTrip(
          updated as unknown as DeliveryTripDoc & { _id: { toString: () => string } },
          summary
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.trips.update_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update delivery trip' }, { status: 500, headers });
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
    return NextResponse.json({ error: 'Invalid trip id' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Trip = getDeliveryTripModel(conn);
    const Dispatch = getDeliveryDispatchModel(conn);

    const deleted = await Trip.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
    }

    // Detach stops cleanly without deleting them
    await Dispatch.updateMany(
      { tripId: id },
      { $set: { tripId: '', tripCode: '', stopOrder: 0 } }
    );

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Xóa chuyến giao hàng nội bộ',
      summary: `${deleted.tripCode} · ${deleted.title}`,
      targetCode: deleted.tripCode,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json({ connected: true, deleted: true, id }, { headers });
  } catch (err) {
    logServerEvent('error', 'shipping.trips.delete_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete delivery trip' }, { status: 500, headers });
  }
}

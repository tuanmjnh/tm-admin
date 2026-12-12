import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getStaffModel } from '@/server/models/Staff';
import {
  getDeliveryTripModel,
  serializeDeliveryTrip,
  type DeliveryTripDoc,
  type DeliveryTripStopSummary,
} from '@/server/models/DeliveryTrip';
import { getDeliveryDispatchModel } from '@/server/models/DeliveryDispatch';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { applySearchFilter, pickAllowedParam, pickTrimmedParam } from '@/server/api/listQuery';
import { createDeliveryTripSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_TRIP_STATUSES = new Set<string>([
  'planned',
  'dispatched',
  'in_progress',
  'completed',
  'cancelled',
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers });
  }

  try {
    const { searchParams } = new URL(req.url);
    const filter: Record<string, unknown> = {};

    const statusParam = pickAllowedParam(searchParams, 'status', ALLOWED_TRIP_STATUSES);
    if (statusParam) filter.status = statusParam;

    const dateParam = pickTrimmedParam(searchParams, 'date', 20);
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      filter.scheduledDate = dateParam;
    }

    const driverParam = pickTrimmedParam(searchParams, 'driverStaffId', 64);
    if (driverParam) filter.driverStaffId = driverParam;

    const q = pickTrimmedParam(searchParams, 'q', 120);
    if (q) {
      applySearchFilter(filter, q, ['tripCode', 'title', 'area', 'driverName', 'vehicleLabel']);
    }

    const Trip = getDeliveryTripModel(conn);
    const Dispatch = getDeliveryDispatchModel(conn);

    const docs = await Trip.find(filter).sort({ scheduledDate: -1, createdAt: -1 }).limit(200).lean();
    const tripIds = docs.map((d) => String(d._id));

    const summaryByTripId = new Map<string, DeliveryTripStopSummary>();
    if (tripIds.length > 0) {
      const attachedStops = await Dispatch.find({ tripId: { $in: tripIds } })
        .select({ tripId: 1, status: 1, items: 1 })
        .lean();
      for (const stop of attachedStops) {
        const tid = String(stop.tripId ?? '');
        if (!tid) continue;
        const cur = summaryByTripId.get(tid) ?? { totalStops: 0, completedStops: 0, totalUnits: 0 };
        if (stop.status !== 'cancelled') {
          cur.totalStops += 1;
          if (stop.status === 'delivered' || stop.status === 'accepted') {
            cur.completedStops += 1;
          }
          for (const line of stop.items ?? []) {
            cur.totalUnits += Number(line.quantity ?? 0);
          }
        }
        summaryByTripId.set(tid, cur);
      }
    }

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeDeliveryTrip(
            d as unknown as DeliveryTripDoc & { _id: { toString: () => string } },
            summaryByTripId.get(String(d._id))
          )
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.trips.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load delivery trips' }, { status: 500, headers });
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = createDeliveryTripSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid delivery trip payload', details: parsed.error.flatten().fieldErrors },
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

    const data = parsed.data;
    let driverName = data.driverName;
    let driverPhone = data.driverPhone;

    if (data.driverStaffId && Types.ObjectId.isValid(data.driverStaffId) && (!driverName || !driverPhone)) {
      const driverDoc = await Staff.findById(data.driverStaffId)
        .select({ fullName: 1, phone: 1 })
        .lean();
      if (driverDoc) {
        if (!driverName) driverName = driverDoc.fullName ?? '';
        if (!driverPhone) driverPhone = driverDoc.phone ?? '';
      }
    }

    let installerNames = [...data.installerNames];
    const validInstallerIds = data.installerStaffIds.filter((sid) => Types.ObjectId.isValid(sid));
    if (validInstallerIds.length > 0 && installerNames.length === 0) {
      const staffDocs = await Staff.find({ _id: { $in: validInstallerIds } })
        .select({ fullName: 1 })
        .lean();
      installerNames = staffDocs.map((s) => s.fullName).filter(Boolean);
    }

    const now = new Date();
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const tripCode = `CH-${String(now.getFullYear()).slice(-2)}${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${suffix}`;

    const created = await Trip.create({
      tripCode,
      title: data.title,
      scheduledDate: data.scheduledDate,
      timeSlot: data.timeSlot,
      area: data.area,
      driverStaffId: data.driverStaffId,
      driverName,
      driverPhone,
      installerStaffIds: validInstallerIds,
      installerNames,
      vehicleLabel: data.vehicleLabel,
      status: data.status,
      note: data.note,
    });

    const tripId = String(created._id);
    const validDispatchIds = data.dispatchIds.filter((did) => Types.ObjectId.isValid(did));
    let attachedCount = 0;

    if (validDispatchIds.length > 0) {
      const actor = auth.user.displayName || auth.user.email || 'Admin';
      for (let i = 0; i < validDispatchIds.length; i += 1) {
        const stopId = validDispatchIds[i];
        const res = await Dispatch.findByIdAndUpdate(
          stopId,
          {
            $set: {
              tripId,
              tripCode,
              stopOrder: i + 1,
              scheduledDate: data.scheduledDate,
              timeSlot: data.timeSlot,
              driverStaffId: data.driverStaffId,
              driverName,
              driverPhone,
              installerNames,
              vehicleLabel: data.vehicleLabel,
            },
            $push: {
              activityLogs: {
                timestamp: now,
                status: 'scheduled',
                actor,
                location: data.area || data.title,
                description: `Xếp vào chuyến ${tripCode} (${data.scheduledDate})`,
              },
            },
          },
          { new: true }
        ).lean();

        if (res) {
          attachedCount += 1;
          if (res.status === 'unscheduled' || res.status === 'rescheduled') {
            await Dispatch.updateOne({ _id: stopId }, { $set: { status: 'scheduled' } });
          }
        }
      }
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo chuyến giao hàng nội bộ',
      summary: `${tripCode} · ${data.title} (${data.scheduledDate}, ${attachedCount} điểm giao)`,
      targetCode: tripCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeDeliveryTrip(
          created.toObject() as unknown as DeliveryTripDoc & { _id: { toString: () => string } },
          { totalStops: attachedCount, completedStops: 0, totalUnits: 0 }
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.trips.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create delivery trip' },
      { status: 500, headers }
    );
  }
}

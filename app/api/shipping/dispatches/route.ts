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
  computeOrderAllocationSummary,
  validateDispatchItemAllocation,
} from '@/server/shipping/dispatchAllocation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createDeliveryDispatchSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = new Set<string>([
  'unscheduled',
  'scheduled',
  'in_transit',
  'delivered',
  'rescheduled',
  'accepted',
  'cancelled',
]);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'shipping', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], total: 0, page: 1, limit: 200, totalPages: 0, hasMore: false },
      { status: 200, headers }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const query = parseListQuery(searchParams, {
      defaultLimit: 200,
      maxLimit: 500,
      defaultSort: { scheduledDate: 1, stopOrder: 1, createdAt: -1 },
      sortMap: {
        createdAt: 'createdAt',
        scheduledDate: 'scheduledDate',
        stopOrder: 'stopOrder',
        status: 'status',
      },
    });

    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const statusParam = pickAllowedParam(searchParams, 'status', ALLOWED_STATUSES);
    if (statusParam) filter.status = statusParam;

    const tripIdParam = pickTrimmedParam(searchParams, 'tripId', 64);
    if (tripIdParam === 'unassigned') {
      filter.tripId = '';
    } else if (tripIdParam) {
      filter.tripId = tripIdParam;
    }

    const orderIdParam = pickTrimmedParam(searchParams, 'orderId', 64);
    if (orderIdParam) filter.orderId = orderIdParam;

    const dateParam = pickTrimmedParam(searchParams, 'date', 20);
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      filter.scheduledDate = dateParam;
    }

    const areaParam = pickTrimmedParam(searchParams, 'area', 120);
    if (areaParam) filter.area = areaParam;

    const driverParam = pickTrimmedParam(searchParams, 'driverStaffId', 64);
    if (driverParam) filter.driverStaffId = driverParam;

    applySearchFilter(filter, query.q, [
      'dispatchCode',
      'orderCode',
      'packageCode',
      'investorName',
      'area',
      'destinationName',
      'deliveryAddress',
      'recipientName',
      'recipientPhone',
      'driverName',
      'tripCode',
      'carrierName',
      'trackingNumber',
      'feeNote',
    ]);

    const Dispatch = getDeliveryDispatchModel(conn);
    const [docs, total] = await Promise.all([
      Dispatch.find(filter).sort(query.sort).skip(query.skip).limit(query.limit).lean(),
      Dispatch.countDocuments(filter),
    ]);

    let orderAllocation: ReturnType<typeof computeOrderAllocationSummary> | undefined;
    if (orderIdParam && Types.ObjectId.isValid(orderIdParam)) {
      const Order = getOrderModel(conn);
      const [orderDoc, allOrderDispatches] = await Promise.all([
        Order.findById(orderIdParam).select({ items: 1 }).lean(),
        Dispatch.find({ orderId: orderIdParam, isDeleted: { $ne: true } })
          .select({ status: 1, items: 1 })
          .lean(),
      ]);
      if (orderDoc) {
        orderAllocation = computeOrderAllocationSummary(
          (orderDoc as unknown as OrderDoc).items ?? [],
          allOrderDispatches as unknown as Array<DeliveryDispatchDoc & { _id: { toString: () => string } }>
        );
      }
    }

    const pagination = buildPaginationMeta(total, query.page, query.limit);

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeDeliveryDispatch(
            d as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
          )
        ),
        ...(orderAllocation ? { orderAllocation } : {}),
        ...pagination,
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.dispatches.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load delivery dispatches' },
      { status: 500, headers }
    );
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

  const parsed = createDeliveryDispatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid delivery dispatch payload', details: parsed.error.flatten().fieldErrors },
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

    const data = parsed.data;
    let resolvedOrderCode = data.orderCode.toUpperCase();
    let resolvedInvestorName = data.investorName;

    // 1. Validate linked Order & enforce over-allocation guard
    if (data.orderId) {
      if (!Types.ObjectId.isValid(data.orderId)) {
        return NextResponse.json({ error: 'Invalid orderId' }, { status: 400, headers });
      }
      const orderDoc = (await Order.findById(data.orderId).lean()) as OrderDoc | null;
      if (!orderDoc) {
        return NextResponse.json({ error: 'Linked order not found' }, { status: 404, headers });
      }
      if (!resolvedOrderCode) resolvedOrderCode = orderDoc.orderCode;
      if (!resolvedInvestorName) resolvedInvestorName = orderDoc.customerName;

      const existingDispatches = await Dispatch.find({
        orderId: data.orderId,
        isDeleted: { $ne: true },
      })
        .select({ status: 1, items: 1 })
        .lean();
      const allocCheck = validateDispatchItemAllocation(
        orderDoc.items ?? [],
        data.items,
        existingDispatches as unknown as Array<DeliveryDispatchDoc & { _id: { toString: () => string } }>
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

    // 2. Resolve optional DeliveryTrip defaults
    let tripCode = '';
    let scheduledDate = data.scheduledDate;
    let timeSlot = data.timeSlot;
    let driverStaffId = data.driverStaffId;
    let driverName = data.driverName;
    let driverPhone = data.driverPhone;
    let installerNames = data.installerNames;
    let vehicleLabel = data.vehicleLabel;
    let area = data.area;

    if (data.tripId) {
      if (!Types.ObjectId.isValid(data.tripId)) {
        return NextResponse.json({ error: 'Invalid tripId' }, { status: 400, headers });
      }
      const tripDoc = await Trip.findById(data.tripId).lean();
      if (!tripDoc) {
        return NextResponse.json({ error: 'Delivery trip not found' }, { status: 404, headers });
      }
      tripCode = tripDoc.tripCode;
      if (!scheduledDate) scheduledDate = tripDoc.scheduledDate;
      if (timeSlot === 'all_day' && tripDoc.timeSlot) timeSlot = tripDoc.timeSlot;
      if (!driverStaffId && tripDoc.driverStaffId) driverStaffId = tripDoc.driverStaffId;
      if (!driverName && tripDoc.driverName) driverName = tripDoc.driverName;
      if (!driverPhone && tripDoc.driverPhone) driverPhone = tripDoc.driverPhone;
      if (installerNames.length === 0 && tripDoc.installerNames?.length) {
        installerNames = tripDoc.installerNames;
      }
      if (!vehicleLabel && tripDoc.vehicleLabel) vehicleLabel = tripDoc.vehicleLabel;
      if (!area && tripDoc.area) area = tripDoc.area;
    }

    // 3. Resolve driver from Staff if driverStaffId supplied without name/phone
    if (driverStaffId && Types.ObjectId.isValid(driverStaffId) && (!driverName || !driverPhone)) {
      const staffDoc = await Staff.findById(driverStaffId).select({ fullName: 1, phone: 1 }).lean();
      if (staffDoc) {
        if (!driverName) driverName = staffDoc.fullName ?? '';
        if (!driverPhone) driverPhone = staffDoc.phone ?? '';
      }
    }

    const now = new Date();
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const dispatchCode = `PG-${String(now.getFullYear()).slice(-2)}${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${suffix}`;

    const initialStatus: DeliveryDispatchStatus =
      data.status ?? (scheduledDate || data.tripId ? 'scheduled' : 'unscheduled');

    const actor = auth.user.displayName || auth.user.email || 'Admin';
    const created = await Dispatch.create({
      dispatchCode,
      orderId: data.orderId,
      orderCode: resolvedOrderCode,
      packageCode: data.packageCode,
      investorName: resolvedInvestorName,
      tripId: data.tripId,
      tripCode,
      stopOrder: data.stopOrder,
      area,
      destinationName: data.destinationName,
      deliveryAddress: data.deliveryAddress,
      recipientName: data.recipientName,
      recipientPhone: data.recipientPhone,
      installationNote: data.installationNote,
      items: data.items,
      scheduledDate,
      timeSlot,
      deliveredAt:
        initialStatus === 'delivered' || initialStatus === 'accepted' ? now : null,
      driverStaffId,
      driverName,
      driverPhone,
      installerNames,
      vehicleLabel,
      deliveryMode: data.deliveryMode,
      carrierCode: data.deliveryMode === 'carrier' ? data.carrierCode || 'ghn' : 'internal',
      carrierName: data.carrierName,
      trackingNumber: data.trackingNumber,
      shippingFee: Math.max(0, Math.round(data.shippingFee ?? 0)),
      feePayer: data.feePayer,
      feeNote: data.feeNote,
      status: initialStatus,
      proofImages: data.proofImages.filter(Boolean),
      note: data.note,
      activityLogs: [
        {
          timestamp: now,
          status: initialStatus,
          actor,
          location: area || data.destinationName,
          description:
            data.note ||
            `Tạo phiếu phân giao ${dispatchCode} đến ${data.destinationName}${
              tripCode ? ` (${tripCode})` : ''
            }`,
        },
      ],
    });

    // Move linked Order from pending/confirmed -> shipping when dispatch is created
    if (data.orderId && Types.ObjectId.isValid(data.orderId) && initialStatus !== 'cancelled') {
      await Order.findOneAndUpdate(
        { _id: data.orderId, status: { $in: ['pending', 'confirmed'] } },
        { $set: { status: 'shipping' } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo phiếu phân giao nội bộ',
      summary: `${dispatchCode} · ${data.destinationName}${
        resolvedOrderCode ? ` (${resolvedOrderCode})` : ''
      }`,
      targetCode: dispatchCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeDeliveryDispatch(
          created.toObject() as unknown as DeliveryDispatchDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.dispatches.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create delivery dispatch' },
      { status: 500, headers }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel } from '@/server/models/Order';
import { getShippingCarrierModel } from '@/server/models/ShippingCarrier';
import { getShipmentModel, serializeShipment, type ShipmentDoc } from '@/server/models/Shipment';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createShipmentSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    const Shipment = getShipmentModel(conn);
    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get('status')?.trim();
    const carrierFilter = searchParams.get('carrierCode')?.trim().toLowerCase();

    const query: Record<string, unknown> = {};
    if (statusFilter && statusFilter !== 'all') query.status = statusFilter;
    if (carrierFilter && carrierFilter !== 'all') query.carrierCode = carrierFilter;

    const docs = await Shipment.find(query).sort({ createdAt: -1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeShipment(d as unknown as ShipmentDoc & { _id: { toString: () => string } })
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.shipments.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load shipments' }, { status: 500, headers });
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

  const parsed = createShipmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid shipment payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Shipment = getShipmentModel(conn);
    const Carrier = getShippingCarrierModel(conn);
    const Order = getOrderModel(conn);

    const carrierDoc = await Carrier.findOne({ code: parsed.data.carrierCode }).lean();
    const carrierName = parsed.data.carrierName || carrierDoc?.title || parsed.data.carrierCode.toUpperCase();

    const now = new Date();
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const code = `VD-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${suffix}`;
    const trackingNumber =
      parsed.data.trackingNumber || `${parsed.data.carrierCode.toUpperCase()}-${Date.now().toString().slice(-8)}`;

    const created = await Shipment.create({
      code,
      orderId: parsed.data.orderId,
      orderCode: parsed.data.orderCode.toUpperCase(),
      carrierCode: parsed.data.carrierCode,
      carrierName,
      trackingNumber,
      status: parsed.data.status,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      shippingAddress: parsed.data.shippingAddress,
      weight: parsed.data.weight,
      codAmount: parsed.data.codAmount,
      shippingFee: parsed.data.shippingFee,
      payer: parsed.data.payer,
      note: parsed.data.note,
      items: (parsed.data.items ?? []).map((line) => ({
        productId: line.productId ?? '',
        sku: line.sku ?? '',
        variantSku: (line.variantSku ?? '').trim().toUpperCase(),
        productName: line.productName,
        quantity: line.quantity,
      })),
      trackingLogs: [
        {
          timestamp: now,
          status: parsed.data.status,
          rawStatus: parsed.data.status,
          location: 'Kho xuất hàng',
          description: parsed.data.note || `Khởi tạo vận đơn ${code} qua ${carrierName}`,
          source: 'manual',
        },
      ],
    });

    // Sync linked Order status -> shipping if still pending/confirmed
    if (parsed.data.orderId && Types.ObjectId.isValid(parsed.data.orderId)) {
      await Order.findOneAndUpdate(
        { _id: parsed.data.orderId, status: { $in: ['pending', 'confirmed'] } },
        { $set: { status: 'shipping' } }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo vận đơn',
      summary: `${code} · ${created.orderCode} (${carrierName})`,
      targetCode: code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeShipment(
          created.toObject() as unknown as ShipmentDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.shipments.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to create shipment' }, { status: 500, headers });
  }
}

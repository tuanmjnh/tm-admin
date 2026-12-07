import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getOrderModel } from '@/server/models/Order';
import {
  getCarrierWebhookSecret,
  getShippingCarrierModel,
} from '@/server/models/ShippingCarrier';
import {
  getShipmentModel,
  serializeShipment,
  type ShipmentDoc,
  type ShipmentStatus,
} from '@/server/models/Shipment';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { enforceRateLimitAsync } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REPLAY_WINDOW_SEC = 300; // ±5 minutes

const STATUS_MAP: Record<string, ShipmentStatus> = {
  draft: 'draft',
  ready_to_pick: 'ready_to_pick',
  picking: 'picking',
  picked: 'picked',
  delivering: 'delivering',
  in_transit: 'delivering',
  out_for_delivery: 'delivering',
  delivered: 'delivered',
  completed: 'delivered',
  delivery_failed: 'delivery_failed',
  delivery_fail: 'delivery_failed',
  failed: 'delivery_failed',
  returning: 'returning',
  returned: 'returned',
  cancelled: 'cancelled',
  canceled: 'cancelled',
};

function safeEqualHex(providedHex: string, expectedHex: string): boolean {
  const cleanA = providedHex.replace(/^sha256=/i, '').trim().toLowerCase();
  const cleanB = expectedHex.trim().toLowerCase();
  if (cleanA.length !== cleanB.length || cleanA.length === 0) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
  } catch {
    return false;
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ carrierCode: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const limited = await enforceRateLimitAsync(req, 'webhook:shipping', 120, 60_000, requestId);
  if (limited) return limited;

  const { carrierCode: rawCarrierCode } = await context.params;
  const carrierCode = rawCarrierCode.trim().toLowerCase();

  if (!/^[a-z0-9_-]{2,40}$/.test(carrierCode)) {
    return NextResponse.json({ error: 'Invalid carrier code' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ error: 'Database unavailable' }, { status: 503, headers });
  }

  const rawBody = await req.text();
  if (!rawBody || rawBody.length > 262_144) {
    return NextResponse.json({ error: 'Invalid webhook body' }, { status: 400, headers });
  }

  try {
    const Carrier = getShippingCarrierModel(conn);
    const carrier = await Carrier.findOne({ code: carrierCode, isActive: true }).lean();
    if (!carrier) {
      return NextResponse.json({ error: 'Carrier not configured or inactive' }, { status: 404, headers });
    }

    const webhookSecret = getCarrierWebhookSecret(carrier);
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'Webhook secret not configured for carrier' },
        { status: 401, headers }
      );
    }

    const signatureHeader =
      req.headers.get('x-shipping-signature') ||
      req.headers.get('x-webhook-signature') ||
      req.headers.get('x-hub-signature-256') ||
      '';
    if (!signatureHeader) {
      return NextResponse.json({ error: 'Missing webhook signature' }, { status: 401, headers });
    }

    const timestampHeader = req.headers.get('x-shipping-timestamp')?.trim() || '';
    if (timestampHeader) {
      const parsedTs = Number(timestampHeader);
      if (!Number.isFinite(parsedTs)) {
        return NextResponse.json({ error: 'Invalid webhook timestamp' }, { status: 401, headers });
      }
      const tsSeconds = parsedTs > 1e12 ? Math.floor(parsedTs / 1000) : Math.floor(parsedTs);
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (Math.abs(nowSeconds - tsSeconds) > MAX_REPLAY_WINDOW_SEC) {
        return NextResponse.json({ error: 'Webhook timestamp outside allowed replay window' }, { status: 401, headers });
      }
    }

    const expectedWithTs = timestampHeader
      ? crypto.createHmac('sha256', webhookSecret).update(`${timestampHeader}.${rawBody}`).digest('hex')
      : '';
    const expectedRaw = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');

    const sigValid =
      (expectedWithTs && safeEqualHex(signatureHeader, expectedWithTs)) ||
      (!timestampHeader && safeEqualHex(signatureHeader, expectedRaw));

    if (!sigValid) {
      return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401, headers });
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Malformed JSON payload' }, { status: 400, headers });
    }

    const trackingNumber = String(
      payload.trackingNumber ?? payload.tracking_number ?? payload.order_code ?? ''
    ).trim();
    const rawStatus = String(payload.status ?? payload.state ?? '').trim();
    const mappedStatus = STATUS_MAP[rawStatus.toLowerCase()];

    if (!trackingNumber || !mappedStatus) {
      return NextResponse.json(
        { error: 'Missing or unsupported trackingNumber / status' },
        { status: 400, headers }
      );
    }

    const location = String(payload.location ?? payload.warehouse ?? '').trim().slice(0, 240);
    const description = String(
      payload.description ?? payload.reason ?? payload.note ?? `Webhook ${carrier.title}: ${rawStatus}`
    )
      .trim()
      .slice(0, 500);

    const Shipment = getShipmentModel(conn);
    const shipment = await Shipment.findOne({ carrierCode, trackingNumber }).lean();
    if (!shipment) {
      return NextResponse.json({ error: 'Shipment not found' }, { status: 404, headers });
    }

    const eventDigest = crypto
      .createHash('sha256')
      .update(`${trackingNumber}|${mappedStatus}|${location}|${description}`)
      .digest('hex');

    if (shipment.lastWebhookDigest === eventDigest) {
      return NextResponse.json(
        {
          ok: true,
          updated: false,
          duplicate: true,
          shipment: serializeShipment(
            shipment as unknown as ShipmentDoc & { _id: { toString: () => string } }
          ),
        },
        { status: 200, headers }
      );
    }

    const updated = await Shipment.findByIdAndUpdate(
      shipment._id,
      {
        $set: { status: mappedStatus, lastWebhookDigest: eventDigest },
        $push: {
          trackingLogs: {
            timestamp: new Date(),
            status: mappedStatus,
            rawStatus,
            location,
            description,
            source: 'webhook',
          },
        },
      },
      { new: true }
    ).lean();

    if (
      mappedStatus === 'delivered' &&
      carrier.settings?.autoCompleteOrderOnDelivered !== false &&
      shipment.orderId &&
      Types.ObjectId.isValid(shipment.orderId)
    ) {
      const Order = getOrderModel(conn);
      await Order.findOneAndUpdate(
        { _id: shipment.orderId, status: { $ne: 'cancelled' } },
        { $set: { status: 'completed' } }
      );
    }

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        module: 'orders',
        action: 'shipping_webhook_received',
        summary: `Webhook ${carrier.title} cập nhật vận đơn ${shipment.code} (${trackingNumber}) → ${mappedStatus}`,
        actor: `Webhook:${carrierCode}`,
        targetCode: shipment.code,
        severity: mappedStatus === 'delivery_failed' || mappedStatus === 'returned' ? 'warning' : 'info',
      });
    } catch {
      // non-blocking audit
    }

    return NextResponse.json(
      {
        ok: true,
        updated: true,
        duplicate: false,
        shipment: updated
          ? serializeShipment(
              updated as unknown as ShipmentDoc & { _id: { toString: () => string } }
            )
          : null,
      },
      { status: 200, headers }
    );
  } catch (err) {
    logServerEvent('error', 'shipping.webhook.failed', requestId, {
      carrierCode,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500, headers });
  }
}

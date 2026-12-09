import { NextRequest, NextResponse } from 'next/server';
import { normalizePhoneDigits } from '@tuanmjnh/tm-core';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import {
  normalizeCompatOrderChannel,
  normalizeCompatOrderItems,
  normalizeCompatOrderStatus,
} from '@/server/services/orderService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function maskCustomerName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) return name.slice(0, 2) + '***';
  return `${parts[0]} *** ${parts[parts.length - 1]}`;
}

/**
 * Public read-only Order Lookup API for TM-Site and Customer Portal.
 * Requires both exact orderCode and matching phone digits so third parties cannot enumerate orders.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'public:order-lookup', 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many lookup requests. Please slow down.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const code = (req.nextUrl.searchParams.get('code') ?? '').trim().toUpperCase();
  const phone = normalizePhoneDigits(req.nextUrl.searchParams.get('phone') ?? '');

  if (!code || code.length > 40 || phone.length < 4 || phone.length > 20) {
    return NextResponse.json(
      { error: 'Order code and phone number are required' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Service unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const SystemConfig = getSystemConfigModel(conn);
    const configDoc = await SystemConfig.findOne({ key: 'primary' }).lean();
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { enabled: false, error: 'Public API disabled' },
        { status: 403, headers: baseHeaders }
      );
    }

    const Order = getOrderModel(conn);
    const doc = (await Order.findOne({ orderCode: code }).lean()) as
      | (OrderDoc & { _id: { toString: () => string } })
      | null;

    if (!doc) {
      return NextResponse.json({ found: false, error: 'Order not found' }, { status: 404, headers: baseHeaders });
    }

    const raw = doc as unknown as Record<string, unknown>;
    const shippingAddr =
      raw.shippingAddress && typeof raw.shippingAddress === 'object'
        ? (raw.shippingAddress as Record<string, unknown>)
        : null;
    const storedPhoneRaw =
      typeof raw.customerPhone === 'string' && raw.customerPhone.trim()
        ? raw.customerPhone
        : typeof raw.phone === 'string' && raw.phone.trim()
          ? raw.phone
          : typeof shippingAddr?.phone === 'string'
            ? shippingAddr.phone
            : '';
    const storedPhone = normalizePhoneDigits(storedPhoneRaw);
    const phoneMatches =
      storedPhone.length > 0 &&
      (storedPhone === phone ||
        (phone.length >= 4 && storedPhone.endsWith(phone.slice(-4))));

    if (!phoneMatches) {
      return NextResponse.json({ found: false, error: 'Order not found' }, { status: 404, headers: baseHeaders });
    }

    const items = normalizeCompatOrderItems(raw.items);
    const subtotal =
      typeof raw.subtotal === 'number' && Number.isFinite(raw.subtotal)
        ? raw.subtotal
        : items.reduce((sum, line) => sum + line.lineTotal, 0);
    const discount =
      typeof raw.discount === 'number' && Number.isFinite(raw.discount)
        ? raw.discount
        : typeof raw.discountAmount === 'number' && Number.isFinite(raw.discountAmount)
          ? raw.discountAmount
          : 0;
    const total =
      typeof raw.total === 'number' && Number.isFinite(raw.total)
        ? raw.total
        : typeof raw.grandTotal === 'number' && Number.isFinite(raw.grandTotal)
          ? raw.grandTotal
          : Math.max(0, subtotal - discount);

    return NextResponse.json(
      {
        found: true,
        order: {
          orderCode: doc.orderCode,
          customerLabel: maskCustomerName(doc.customerName),
          channel: normalizeCompatOrderChannel(raw.channel, raw.source),
          status: normalizeCompatOrderStatus(raw.status),
          paymentStatus: doc.paymentStatus,
          subtotal,
          discount,
          total,
          items: items.map((it) => ({
            sku: it.sku,
            productName: it.productName,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            lineTotal: it.lineTotal,
          })),
          createdAt: doc.createdAt,
          updatedAt: doc.updatedAt,
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'public.order_lookup.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to lookup order' },
      { status: 500, headers: baseHeaders }
    );
  }
}

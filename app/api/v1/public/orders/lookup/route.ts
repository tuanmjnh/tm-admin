import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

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
  const phone = normalizePhone(req.nextUrl.searchParams.get('phone') ?? '');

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

    const storedPhone = normalizePhone(doc.customerPhone ?? '');
    const phoneMatches =
      storedPhone.length > 0 &&
      (storedPhone === phone ||
        (phone.length >= 4 && storedPhone.endsWith(phone.slice(-4))));

    if (!phoneMatches) {
      return NextResponse.json({ found: false, error: 'Order not found' }, { status: 404, headers: baseHeaders });
    }

    return NextResponse.json(
      {
        found: true,
        order: {
          orderCode: doc.orderCode,
          customerLabel: maskCustomerName(doc.customerName),
          channel: doc.channel,
          status: doc.status,
          paymentStatus: doc.paymentStatus,
          subtotal: doc.subtotal,
          discount: doc.discount,
          total: doc.total,
          items: (doc.items ?? []).map((it) => ({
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

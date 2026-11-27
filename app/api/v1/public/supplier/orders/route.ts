import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getPurchaseOrderModel, type PurchaseOrderDoc } from '@/server/models/PurchaseOrder';
import { getSupplierModel, type SupplierDoc } from '@/server/models/Supplier';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizePhone(raw: string): string {
  return raw.replace(/[^0-9]/g, '');
}

/**
 * Public/Portal Supplier Purchase Order Lookup API.
 * Requires exact PO code + matching Supplier contact phone (full digits or last 4 digits).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'public:supplier-po-lookup', 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const code = (req.nextUrl.searchParams.get('code') ?? '').trim().toUpperCase();
  const phone = normalizePhone(req.nextUrl.searchParams.get('phone') ?? '');

  if (!code || code.length > 40 || phone.length < 4 || phone.length > 20) {
    return NextResponse.json(
      { error: 'Purchase order code and supplier phone are required' },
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

    const PurchaseOrder = getPurchaseOrderModel(conn);
    const po = (await PurchaseOrder.findOne({ poCode: code }).lean()) as
      | (PurchaseOrderDoc & { _id: { toString: () => string } })
      | null;

    if (!po) {
      return NextResponse.json(
        { found: false, error: 'Purchase order not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    const Supplier = getSupplierModel(conn);
    const supplierFilters: Record<string, unknown>[] = [{ name: po.supplierName }];
    if (typeof po.supplierId === 'string' && Types.ObjectId.isValid(po.supplierId)) {
      supplierFilters.unshift({ _id: new Types.ObjectId(po.supplierId) });
    }
    const supplier = (await Supplier.findOne({ $or: supplierFilters }).lean()) as SupplierDoc | null;

    const storedPhone = normalizePhone(supplier?.phone ?? '');
    const phoneMatches =
      storedPhone.length > 0 &&
      (storedPhone === phone || storedPhone.endsWith(phone.slice(-4)));

    if (!phoneMatches) {
      return NextResponse.json(
        { found: false, error: 'Purchase order not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      {
        found: true,
        purchaseOrder: {
          poCode: po.poCode,
          supplierName: po.supplierName,
          supplierCode: supplier?.supplierCode ?? '',
          status: po.status,
          total: po.total,
          receivedAt: po.receivedAt,
          items: (po.items ?? []).map((it) => ({
            sku: it.sku,
            productName: it.productName,
            quantity: it.quantity,
            unitCost: it.unitCost,
            lineTotal: it.lineTotal,
          })),
          createdAt: po.createdAt,
          updatedAt: po.updatedAt,
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'public.supplier_orders.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to lookup purchase order' },
      { status: 500, headers: baseHeaders }
    );
  }
}

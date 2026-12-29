import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requirePurchasingEnabled } from '@/server/auth/inventoryGuard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface SupplierPriceRecord {
  supplierId: string;
  supplierName: string;
  unitCost: number;
  poCode: string;
  orderedDate: string;
}

/**
 * Returns lowest historical purchase unitCost per productId and SKU across suppliers
 * so the PO creation workspace can surface cheaper-supplier alerts in real time.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, byProductId: {}, bySku: {} },
      { headers }
    );
  }

  const poGuard = await requirePurchasingEnabled(conn, headers);
  if (!poGuard.ok) return poGuard.response;

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const docs = await PurchaseOrder.find({
      isDeleted: { $ne: true },
      status: { $ne: 'cancelled' },
    })
      .sort({ createdAt: -1 })
      .limit(300)
      .select({
        poCode: 1,
        supplierId: 1,
        supplierName: 1,
        orderedDate: 1,
        createdAt: 1,
        items: 1,
      })
      .lean();

    const byProductId: Record<string, SupplierPriceRecord[]> = {};
    const bySku: Record<string, SupplierPriceRecord[]> = {};

    const upsertLowestForSupplier = (
      bucket: Record<string, SupplierPriceRecord[]>,
      key: string,
      rec: SupplierPriceRecord
    ) => {
      if (!key) return;
      const list = bucket[key] ?? (bucket[key] = []);
      const existingIdx = list.findIndex(
        (x) =>
          (rec.supplierId && x.supplierId === rec.supplierId) ||
          x.supplierName.toLowerCase() === rec.supplierName.toLowerCase()
      );
      if (existingIdx === -1) {
        list.push(rec);
      } else if (rec.unitCost < list[existingIdx].unitCost) {
        list[existingIdx] = rec;
      }
    };

    for (const doc of docs) {
      const raw = doc as unknown as Record<string, unknown>;
      const supplierId = raw.supplierId ? String(raw.supplierId).trim() : '';
      const supplierName =
        extractLocalizedString(raw.supplierName ?? raw.supplierTitle) || 'Nhà cung cấp';
      const poCode = String(raw.poCode ?? raw.code ?? '');
      const orderedDate =
        typeof raw.orderedDate === 'string' && raw.orderedDate.trim()
          ? raw.orderedDate.trim()
          : doc.createdAt instanceof Date
            ? doc.createdAt.toISOString().slice(0, 10)
            : '';

      const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
      for (const it of rawItems) {
        const unitCost =
          Number(it.unitCost ?? it.purchasePrice ?? it.importPrice ?? it.costPrice ?? it.price ?? 0) ||
          0;
        if (unitCost <= 0) continue;

        const productId = String(it.productId ?? it.itemId ?? '').trim();
        const sku = String(it.sku ?? it.code ?? '').trim().toUpperCase();
        const rec: SupplierPriceRecord = {
          supplierId,
          supplierName,
          unitCost,
          poCode,
          orderedDate,
        };
        if (productId) upsertLowestForSupplier(byProductId, productId, rec);
        if (sku) upsertLowestForSupplier(bySku, sku, rec);
      }
    }

    // Sort each key's supplier list ascending by unitCost (cheapest first)
    for (const k of Object.keys(byProductId)) {
      byProductId[k].sort((a, b) => a.unitCost - b.unitCost);
    }
    for (const k of Object.keys(bySku)) {
      bySku[k].sort((a, b) => a.unitCost - b.unitCost);
    }

    return NextResponse.json({ connected: true, byProductId, bySku }, { headers });
  } catch (err) {
    logServerEvent('error', 'purchasing.price_history_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load supplier price history' },
      { status: 500, headers }
    );
  }
}

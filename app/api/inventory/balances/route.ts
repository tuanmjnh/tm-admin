import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Multi-warehouse inventory balance aggregation.
 * Computes exact per-warehouse product balances from the stock_movements ledger
 * (supporting both paired 2-way transfers and legacy single-row transfers) and
 * reconciles any unallocated opening Product.stock to the default warehouse.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'inventory', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, warehouses: [], items: [] },
      { headers: baseHeaders }
    );
  }

  try {
    const Warehouse = getWarehouseModel(conn);
    const Product = getProductModel(conn);
    const StockMovement = getStockMovementModel(conn);

    const [warehouses, products, movements] = await Promise.all([
      Warehouse.find().sort({ isDefault: -1, createdAt: 1 }).limit(50).lean(),
      Product.find({ isDeleted: { $ne: true } })
        .select('sku name stock lowStockThreshold status')
        .sort({ updatedAt: -1 })
        .limit(500)
        .lean(),
      StockMovement.find()
        .select('movementCode type productId warehouseId toWarehouseId quantityDelta')
        .lean(),
    ]);

    const warehouseList = warehouses.map((w) => ({
      id: String(w._id),
      code: String(w.code ?? ''),
      name: String(w.name ?? 'Kho'),
      isDefault: Boolean(w.isDefault),
      active: typeof w.active === 'boolean' ? w.active : true,
    }));

    const defaultWarehouse =
      warehouseList.find((w) => w.isDefault) ??
      warehouseList[0] ?? {
        id: 'wh-main',
        code: 'WH-MAIN',
        name: 'Kho chính',
        isDefault: true,
        active: true,
      };

    if (warehouseList.length === 0) {
      warehouseList.push(defaultWarehouse);
    }

    const validWhIds = new Set(warehouseList.map((w) => w.id));

    // Map: productId -> Map<warehouseId, netQty>
    const ledgerMap = new Map<string, Map<string, number>>();
    const addLedger = (productId: string, whId: string, delta: number) => {
      const targetWh = validWhIds.has(whId) ? whId : defaultWarehouse.id;
      let whMap = ledgerMap.get(productId);
      if (!whMap) {
        whMap = new Map<string, number>();
        ledgerMap.set(productId, whMap);
      }
      whMap.set(targetWh, (whMap.get(targetWh) ?? 0) + delta);
    };

    for (const mv of movements) {
      const pid = String(mv.productId ?? '');
      if (!pid) continue;
      const whId = String(mv.warehouseId ?? '');
      const toWhId = String(mv.toWarehouseId ?? '');
      const code = String(mv.movementCode ?? '');
      const delta = Number(mv.quantityDelta ?? 0) || 0;

      if (mv.type === 'transfer' && toWhId && delta > 0 && !code.endsWith('-IN') && !code.endsWith('-OUT')) {
        // Legacy single-row transfer record: deduct from source, add to destination
        addLedger(pid, whId, -delta);
        addLedger(pid, toWhId, delta);
      } else {
        addLedger(pid, whId, delta);
      }
    }

    const items = products.map((p) => {
      const pid = String(p._id);
      const totalStock = Math.max(0, Number(p.stock ?? 0) || 0);
      const lowStockThreshold = Math.max(0, Number(p.lowStockThreshold ?? 10) || 10);
      const whMap = ledgerMap.get(pid);

      const perWarehouse: Record<string, number> = {};
      for (const w of warehouseList) {
        perWarehouse[w.id] = 0;
      }

      let ledgerSum = 0;
      if (whMap) {
        for (const [whId, qty] of whMap.entries()) {
          const safeQty = Math.max(0, qty);
          perWarehouse[whId] = safeQty;
          ledgerSum += safeQty;
        }
      }

      // Reconcile opening stock not yet represented in stock_movements into default warehouse
      if (totalStock > ledgerSum) {
        perWarehouse[defaultWarehouse.id] =
          (perWarehouse[defaultWarehouse.id] ?? 0) + (totalStock - ledgerSum);
      }

      const rawStatus = String(p.status ?? 'active');
      const status: 'active' | 'draft' | 'out_of_stock' =
        rawStatus === 'draft' || rawStatus === 'out_of_stock'
          ? rawStatus
          : totalStock <= 0
            ? 'out_of_stock'
            : 'active';

      return {
        productId: pid,
        sku: String(p.sku ?? ''),
        productName: extractLocalizedString(p.name, 'vi', String(p.sku ?? 'Sản phẩm')),
        totalStock,
        lowStockThreshold,
        status,
        byWarehouse: perWarehouse,
      };
    });

    const summaries = warehouseList.map((w) => ({
      warehouseId: w.id,
      warehouseCode: w.code,
      warehouseName: w.name,
      isDefault: w.isDefault,
      skuCount: items.filter((it) => (it.byWarehouse[w.id] ?? 0) > 0).length,
      totalUnits: items.reduce((sum, it) => sum + (it.byWarehouse[w.id] ?? 0), 0),
      lowStockCount: items.filter((it) => {
        const qty = it.byWarehouse[w.id] ?? 0;
        return qty > 0 && qty <= it.lowStockThreshold;
      }).length,
    }));

    const warehouseSummaries = warehouseList.map((w, idx) => ({
      ...w,
      totalUnits: summaries[idx]?.totalUnits ?? 0,
      skuCount: summaries[idx]?.skuCount ?? 0,
      lowStockCount: summaries[idx]?.lowStockCount ?? 0,
    }));

    return NextResponse.json(
      {
        connected: true,
        summaries,
        warehouses: warehouseSummaries,
        items,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'inventory.balances.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to compute warehouse inventory balances' },
      { status: 500, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { getWarehouseStockModel } from '@/server/models/WarehouseStock';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requireInventoryTrackingEnabled } from '@/server/auth/inventoryGuard';
import { applySearchFilter } from '@/server/api/listQuery';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Multi-warehouse inventory balance aggregation.
 * Prefers materialized `warehouse_stocks` records when present and falls back to
 * `stock_movements` ledger + opening `Product.stock` reconciliation for legacy products.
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

  const modeGuard = await requireInventoryTrackingEnabled(conn, baseHeaders);
  if (!modeGuard.ok) return modeGuard.response;

  try {
    const Warehouse = getWarehouseModel(conn);
    const WarehouseStock = getWarehouseStockModel(conn);
    const Product = getProductModel(conn);
    const StockMovement = getStockMovementModel(conn);

    const searchParams = req.nextUrl.searchParams;
    const rawLimit = Number(searchParams.get('limit') ?? 1000);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 2000) : 1000;
    const searchQuery = (searchParams.get('q') ?? '').trim().slice(0, 120);

    const productFilter: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (searchQuery) {
      applySearchFilter(productFilter, searchQuery, ['sku', 'name.vi', 'name.en']);
    }

    const [warehouses, products, warehouseStocks, movements] = await Promise.all([
      Warehouse.find().sort({ isDefault: -1, createdAt: 1 }).limit(50).lean(),
      Product.find(productFilter)
        .select('sku name stock lowStockThreshold status variants')
        .sort({ updatedAt: -1 })
        .limit(limit)
        .lean(),
      WarehouseStock.find().select('productId variantSku warehouseId onHand').lean(),
      StockMovement.find()
        .select('movementCode type productId variantSku warehouseId toWarehouseId quantityDelta')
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

    // Materialized WarehouseStock map: productId -> Map<warehouseId, onHand>
    // AND per-variant map: productId -> Map<variantSku, Map<warehouseId, onHand>>
    const wsMap = new Map<string, Map<string, number>>();
    const wsVariantMap = new Map<string, Map<string, Map<string, number>>>();
    for (const ws of warehouseStocks) {
      const pid = String(ws.productId ?? '');
      if (!pid) continue;
      const targetWh = validWhIds.has(String(ws.warehouseId ?? ''))
        ? String(ws.warehouseId)
        : defaultWarehouse.id;
      const qty = Math.max(0, Number(ws.onHand ?? 0) || 0);

      let whMap = wsMap.get(pid);
      if (!whMap) {
        whMap = new Map<string, number>();
        wsMap.set(pid, whMap);
      }
      whMap.set(targetWh, (whMap.get(targetWh) ?? 0) + qty);

      const vSku = String((ws as { variantSku?: string }).variantSku ?? '')
        .trim()
        .toUpperCase();
      if (vSku) {
        let varMap = wsVariantMap.get(pid);
        if (!varMap) {
          varMap = new Map<string, Map<string, number>>();
          wsVariantMap.set(pid, varMap);
        }
        let vWhMap = varMap.get(vSku);
        if (!vWhMap) {
          vWhMap = new Map<string, number>();
          varMap.set(vSku, vWhMap);
        }
        vWhMap.set(targetWh, (vWhMap.get(targetWh) ?? 0) + qty);
      }
    }

    // Legacy StockMovement fallback map: productId -> Map<warehouseId, netQty>
    const ledgerMap = new Map<string, Map<string, number>>();
    const ledgerVariantMap = new Map<string, Map<string, Map<string, number>>>();
    const addLedger = (productId: string, whId: string, delta: number, variantSku = '') => {
      const targetWh = validWhIds.has(whId) ? whId : defaultWarehouse.id;
      let whMap = ledgerMap.get(productId);
      if (!whMap) {
        whMap = new Map<string, number>();
        ledgerMap.set(productId, whMap);
      }
      whMap.set(targetWh, (whMap.get(targetWh) ?? 0) + delta);

      if (variantSku) {
        let varMap = ledgerVariantMap.get(productId);
        if (!varMap) {
          varMap = new Map<string, Map<string, number>>();
          ledgerVariantMap.set(productId, varMap);
        }
        let vWhMap = varMap.get(variantSku);
        if (!vWhMap) {
          vWhMap = new Map<string, number>();
          varMap.set(variantSku, vWhMap);
        }
        vWhMap.set(targetWh, (vWhMap.get(targetWh) ?? 0) + delta);
      }
    };

    for (const mv of movements) {
      const pid = String(mv.productId ?? '');
      if (!pid || wsMap.has(pid)) continue;
      const whId = String(mv.warehouseId ?? '');
      const toWhId = String(mv.toWarehouseId ?? '');
      const code = String(mv.movementCode ?? '');
      const delta = Number(mv.quantityDelta ?? 0) || 0;
      const vSku = String((mv as { variantSku?: string }).variantSku ?? '')
        .trim()
        .toUpperCase();

      if (mv.type === 'transfer' && toWhId && delta > 0 && !code.endsWith('-IN') && !code.endsWith('-OUT')) {
        addLedger(pid, whId, -delta, vSku);
        addLedger(pid, toWhId, delta, vSku);
      } else {
        addLedger(pid, whId, delta, vSku);
      }
    }

    const items = products.map((p) => {
      const pid = String(p._id);
      const totalStock = Math.max(0, Number(p.stock ?? 0) || 0);
      const lowStockThreshold = Math.max(0, Number(p.lowStockThreshold ?? 10) || 10);
      const sourceMap = wsMap.get(pid) ?? ledgerMap.get(pid);

      const perWarehouse: Record<string, number> = {};
      for (const w of warehouseList) {
        perWarehouse[w.id] = 0;
      }

      let allocatedSum = 0;
      if (sourceMap) {
        for (const [whId, qty] of sourceMap.entries()) {
          const safeQty = Math.max(0, Math.round(qty));
          perWarehouse[whId] = safeQty;
          allocatedSum += safeQty;
        }
      }

      // Reconcile unallocated stock into default warehouse
      if (totalStock > allocatedSum) {
        perWarehouse[defaultWarehouse.id] =
          (perWarehouse[defaultWarehouse.id] ?? 0) + (totalStock - allocatedSum);
      }

      // Per-variant warehouse stock allocation (for variable products)
      const rawVariants = Array.isArray((p as { variants?: unknown[] }).variants)
        ? ((p as { variants?: Array<{ sku?: string; stock?: number }> }).variants ?? [])
        : [];
      const variantSourceMap = wsVariantMap.get(pid) ?? ledgerVariantMap.get(pid);
      const byVariantWarehouse: Record<string, Record<string, number>> = {};

      const allVariantSkus = new Set<string>();
      const variantTotalStockMap = new Map<string, number>();
      for (const v of rawVariants) {
        const vSku = String(v?.sku ?? '')
          .trim()
          .toUpperCase();
        if (!vSku) continue;
        allVariantSkus.add(vSku);
        variantTotalStockMap.set(vSku, Math.max(0, Number(v?.stock ?? 0) || 0));
      }
      if (variantSourceMap) {
        for (const vSku of variantSourceMap.keys()) {
          allVariantSkus.add(vSku);
        }
      }

      for (const vSku of allVariantSkus) {
        const vPerWh: Record<string, number> = {};
        for (const w of warehouseList) {
          vPerWh[w.id] = 0;
        }
        let vAllocated = 0;
        const vSource = variantSourceMap?.get(vSku);
        if (vSource) {
          for (const [whId, qty] of vSource.entries()) {
            const safeQty = Math.max(0, Math.round(qty));
            vPerWh[whId] = safeQty;
            vAllocated += safeQty;
          }
        }
        const catalogVarStock = variantTotalStockMap.get(vSku) ?? 0;
        if (catalogVarStock > vAllocated) {
          vPerWh[defaultWarehouse.id] =
            (vPerWh[defaultWarehouse.id] ?? 0) + (catalogVarStock - vAllocated);
        }
        byVariantWarehouse[vSku] = vPerWh;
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
        ...(Object.keys(byVariantWarehouse).length > 0 ? { byVariantWarehouse } : {}),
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

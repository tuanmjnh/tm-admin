import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { getWarehouseStockModel } from '@/server/models/WarehouseStock';
import { hydrateLegacyProducts } from '@/server/products/legacyMediaFallback';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export interface ProductWarehouseSummary {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  active: boolean;
  totalStock: number;
}

export interface ProductVariantWarehouseRow {
  sku: string;
  barcode: string;
  label: string;
  price: number;
  stock: number;
  byWarehouse: Record<string, number>;
}

/**
 * Returns exact per-warehouse stock breakdown for a product and all of its variants.
 * Combines:
 * 1. Legacy `inventories` / `crm_inventories` per-warehouse records (if present in MongoDB)
 * 2. `stock_movements` ledger rows (matching `productId` and variant `productSku`)
 * 3. Reconciles any unallocated opening stock into the default warehouse so totals always match.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, warehouses: [], variants: [], productByWarehouse: {} },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const Product = getProductModel(conn);
    const Warehouse = getWarehouseModel(conn);
    const WarehouseStock = getWarehouseStockModel(conn);
    const StockMovement = getStockMovementModel(conn);

    const [rawProduct, rawWarehouses, warehouseStocks] = await Promise.all([
      Product.findOne({ _id: id, isDeleted: { $ne: true } }).lean(),
      Warehouse.find().sort({ isDefault: -1, createdAt: 1 }).limit(50).lean(),
      WarehouseStock.find({ productId: id })
        .select('variantSku sku warehouseId onHand')
        .lean(),
    ]);

    if (!rawProduct) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    const [hydrated] = await hydrateLegacyProducts(conn, [
      rawProduct as unknown as Record<string, unknown> & { _id: { toString: () => string } },
    ]);
    const serialized = serializeProduct(hydrated);

    const warehouseList = rawWarehouses.map((w) => {
      const rec = w as unknown as Record<string, unknown>;
      const idStr = String(w._id);
      const code = String(rec.code ?? idStr.slice(-6).toUpperCase());
      const name =
        (typeof rec.name === 'string' && rec.name.trim()) ||
        extractLocalizedString(rec.title) ||
        code;
      return {
        id: idStr,
        code,
        name,
        isDefault: Boolean(rec.isDefault ?? code === 'WH001'),
        active: typeof rec.active === 'boolean' ? rec.active : true,
      };
    });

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
    const whByCode = new Map(warehouseList.map((w) => [w.code.toUpperCase(), w.id]));
    const resolveWhId = (rawWh: unknown): string => {
      const s = rawWh !== undefined && rawWh !== null ? String(rawWh).trim() : '';
      if (!s) return defaultWarehouse.id;
      if (validWhIds.has(s)) return s;
      const byCode = whByCode.get(s.toUpperCase());
      return byCode ?? defaultWarehouse.id;
    };

    const objectId = new Types.ObjectId(id);
    const idCandidates: unknown[] = [id, objectId];

    // Also look up legacy item _id / variant _ids if the product came from `items`
    const variantIdToSku = new Map<string, string>();
    try {
      const legacyItem = (await conn
        .collection('items')
        .findOne(
          {
            isDeleted: { $ne: true },
            $or: [
              { _id: objectId },
              ...(serialized.sku ? [{ sku: serialized.sku }] : []),
            ],
          } as never,
          { projection: { _id: 1, variants: 1 } }
        )) as Record<string, unknown> | null;

      if (legacyItem) {
        idCandidates.push(legacyItem._id, String(legacyItem._id));
        if (Array.isArray(legacyItem.variants)) {
          legacyItem.variants.forEach((rawV, idx) => {
            if (!rawV || typeof rawV !== 'object') return;
            const vRec = rawV as Record<string, unknown>;
            const rawVid = vRec._id !== undefined && vRec._id !== null ? String(vRec._id).trim() : '';
            const rawSku = extractLocalizedString(vRec.sku ?? vRec.code).toUpperCase();
            const matchedSku =
              rawSku || serialized.variants[idx]?.sku || '';
            if (rawVid && matchedSku) {
              variantIdToSku.set(rawVid, matchedSku);
            }
          });
        }
      }
    } catch {
      // Non-fatal: `items` collection may not exist
    }

    const skuUpperList = [
      serialized.sku.toUpperCase(),
      ...serialized.variants.map((v) => v.sku.toUpperCase()),
    ].filter(Boolean);

    // 0. Build materialized `warehouse_stocks` maps (preferred source of truth)
    const wsVariantWh = new Map<string, Map<string, number>>();
    const wsProductWh = new Map<string, number>();
    const hasWarehouseStocks = warehouseStocks.length > 0;
    for (const row of warehouseStocks) {
      const whId = resolveWhId(row.warehouseId);
      const qty = Math.max(0, Math.round(Number(row.onHand ?? 0) || 0));
      wsProductWh.set(whId, (wsProductWh.get(whId) ?? 0) + qty);
      const vSku = String(row.variantSku ?? '').trim().toUpperCase();
      if (vSku) {
        let map = wsVariantWh.get(vSku);
        if (!map) {
          map = new Map<string, number>();
          wsVariantWh.set(vSku, map);
        }
        map.set(whId, (map.get(whId) ?? 0) + qty);
      }
    }

    // 1. Load legacy `inventories` / `crm_inventories` per warehouse
    const invVariantWh = new Map<string, Map<string, number>>();
    const invProductWh = new Map<string, number>();
    let foundInventories = false;

    for (const colName of ['inventories', 'crm_inventories']) {
      try {
        const rows = (await conn
          .collection(colName)
          .find(
            {
              $or: [
                { itemId: { $in: idCandidates } },
                { item: { $in: idCandidates } },
                { productId: { $in: idCandidates } },
                ...(skuUpperList.length > 0
                  ? [{ sku: { $in: skuUpperList } }, { variantSku: { $in: skuUpperList } }]
                  : []),
              ],
            } as never,
            {
              projection: {
                warehouseId: 1,
                warehouse: 1,
                warehouseCode: 1,
                variantId: 1,
                variant: 1,
                variantSku: 1,
                sku: 1,
                quantityOnHand: 1,
                quantity: 1,
                stock: 1,
              },
            }
          )
          .limit(1000)
          .toArray()) as Array<Record<string, unknown>>;

        if (rows.length === 0) continue;
        foundInventories = true;

        for (const row of rows) {
          const whId = resolveWhId(row.warehouseId ?? row.warehouse ?? row.warehouseCode);
          const qty = Math.max(
            0,
            Math.round(Number(row.quantityOnHand ?? row.quantity ?? row.stock ?? 0) || 0)
          );
          invProductWh.set(whId, (invProductWh.get(whId) ?? 0) + qty);

          const rawSku = extractLocalizedString(row.variantSku ?? row.sku).toUpperCase();
          const rawVarRef =
            row.variantId !== undefined && row.variantId !== null
              ? String(row.variantId).trim()
              : row.variant !== undefined && row.variant !== null
                ? String(row.variant).trim()
                : '';
          const mappedSku = rawSku || (rawVarRef ? variantIdToSku.get(rawVarRef) ?? '' : '');
          if (mappedSku) {
            let map = invVariantWh.get(mappedSku);
            if (!map) {
              map = new Map<string, number>();
              invVariantWh.set(mappedSku, map);
            }
            map.set(whId, (map.get(whId) ?? 0) + qty);
          }
        }
        break;
      } catch {
        // Ignore missing collection
      }
    }

    // 2. Load `stock_movements` ledger for this product & its variant SKUs
    const movements = await StockMovement.find({
      $or: [
        { productId: id },
        ...(skuUpperList.length > 0 ? [{ productSku: { $in: skuUpperList } }] : []),
        ...(skuUpperList.length > 0 ? [{ variantSku: { $in: skuUpperList } }] : []),
      ],
    })
      .select('movementCode type productId productSku variantSku warehouseId toWarehouseId quantityDelta')
      .lean();

    const ledgerProductWh = new Map<string, number>();
    const ledgerVariantWh = new Map<string, Map<string, number>>();

    const addMapDelta = (map: Map<string, number>, whId: string, delta: number) => {
      map.set(whId, (map.get(whId) ?? 0) + delta);
    };

    for (const mv of movements) {
      const whId = resolveWhId(mv.warehouseId);
      const toWhId = mv.toWarehouseId ? resolveWhId(mv.toWarehouseId) : '';
      const code = String(mv.movementCode ?? '');
      const delta = Number(mv.quantityDelta ?? 0) || 0;
      const mvSku = String(mv.variantSku || mv.productSku || '').trim().toUpperCase();
      const isLegacySingleTransfer =
        mv.type === 'transfer' &&
        Boolean(toWhId) &&
        delta > 0 &&
        !code.endsWith('-IN') &&
        !code.endsWith('-OUT');

      if (isLegacySingleTransfer) {
        addMapDelta(ledgerProductWh, whId, -delta);
        addMapDelta(ledgerProductWh, toWhId, delta);
      } else {
        addMapDelta(ledgerProductWh, whId, delta);
      }

      if (mvSku) {
        let vMap = ledgerVariantWh.get(mvSku);
        if (!vMap) {
          vMap = new Map<string, number>();
          ledgerVariantWh.set(mvSku, vMap);
        }
        if (isLegacySingleTransfer) {
          addMapDelta(vMap, whId, -delta);
          addMapDelta(vMap, toWhId, delta);
        } else {
          addMapDelta(vMap, whId, delta);
        }
      }
    }

    const buildReconciledDistribution = (
      targetTotal: number,
      primaryMap: Map<string, number> | undefined,
      fallbackMap: Map<string, number> | undefined
    ): Record<string, number> => {
      const dist: Record<string, number> = {};
      for (const w of warehouseList) {
        dist[w.id] = 0;
      }

      const sourceMap =
        primaryMap && primaryMap.size > 0
          ? primaryMap
          : fallbackMap && fallbackMap.size > 0
            ? fallbackMap
            : undefined;

      let allocated = 0;
      if (sourceMap) {
        for (const [whId, rawQty] of sourceMap.entries()) {
          const safeQty = Math.max(0, Math.round(rawQty));
          if (whId in dist) {
            dist[whId] = safeQty;
            allocated += safeQty;
          }
        }
      }

      if (targetTotal > allocated) {
        dist[defaultWarehouse.id] = (dist[defaultWarehouse.id] ?? 0) + (targetTotal - allocated);
      }

      return dist;
    };

    const variantRows: ProductVariantWarehouseRow[] = serialized.variants.map((v) => {
      const skuKey = v.sku.toUpperCase();
      const byWarehouse = buildReconciledDistribution(
        Math.max(0, Number(v.stock) || 0),
        wsVariantWh.get(skuKey) ?? invVariantWh.get(skuKey),
        ledgerVariantWh.get(skuKey)
      );
      const computedStock = Math.max(
        Math.max(0, Number(v.stock) || 0),
        Object.values(byWarehouse).reduce((s, n) => s + n, 0)
      );
      return {
        sku: v.sku,
        barcode: v.barcode || '',
        label: v.label,
        price: v.price,
        stock: computedStock,
        byWarehouse,
      };
    });

    const productByWarehouse: Record<string, number> = {};
    for (const w of warehouseList) {
      productByWarehouse[w.id] = 0;
    }

    if (variantRows.length > 0) {
      for (const row of variantRows) {
        for (const w of warehouseList) {
          productByWarehouse[w.id] += row.byWarehouse[w.id] ?? 0;
        }
      }
    } else {
      const simpleDist = buildReconciledDistribution(
        Math.max(0, Number(serialized.stock) || 0),
        hasWarehouseStocks ? wsProductWh : foundInventories ? invProductWh : undefined,
        ledgerProductWh
      );
      for (const w of warehouseList) {
        productByWarehouse[w.id] = simpleDist[w.id] ?? 0;
      }
    }

    const warehouses: ProductWarehouseSummary[] = warehouseList.map((w) => ({
      ...w,
      totalStock: productByWarehouse[w.id] ?? 0,
    }));

    return NextResponse.json(
      {
        connected: true,
        productId: serialized.id,
        productSku: serialized.sku,
        source: hasWarehouseStocks
          ? 'warehouse_stocks'
          : foundInventories
            ? 'inventories'
            : movements.length > 0
              ? 'ledger'
              : 'reconciled',
        defaultWarehouseId: defaultWarehouse.id,
        productTotalStock: Object.values(productByWarehouse).reduce((s, n) => s + n, 0),
        productByWarehouse,
        warehouses,
        variants: variantRows,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'products.warehouse_stock_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load warehouse stock breakdown' },
      { status: 500, headers: baseHeaders }
    );
  }
}

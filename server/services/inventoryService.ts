import { Types, type Connection } from 'mongoose';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { emitRealtimeEvent } from '@/server/events/realtimeBus';
import { getProductModel } from '@/server/models/Product';
import {
  getStockMovementModel,
  serializeStockMovement,
  type StockMovementDoc,
} from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { getWarehouseStockModel } from '@/server/models/WarehouseStock';
import { generateNextSequentialCode } from '@/server/services/codeGenerator';
import { pushAdminNotification } from '@/server/services/notificationService';
import {
  ServiceError,
  resolveActorLabel,
  toAuditActor,
  type ServiceActor,
} from '@/server/services/errors';

export interface ResolvedWarehouse {
  warehouseId: string;
  warehouseName: string;
}

export interface StockLineInput {
  productId?: string;
  sku?: string;
  variantSku?: string;
  productName: string;
  quantity: number;
}

export interface DeductedStockEntry {
  productId: string;
  sku: string;
  variantSku: string;
  productName: string;
  quantity: number;
  balanceAfter: number;
  warehouseId: string;
  warehouseName: string;
}

export interface CreateStockMovementInput {
  type: 'import' | 'export' | 'transfer' | 'adjust';
  direction?: 'in' | 'out';
  productId: string;
  productSku?: string;
  variantSku?: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  toWarehouseId?: string;
  toWarehouseName?: string;
  quantity: number;
  referenceCode?: string;
  note?: string;
  actor?: string;
  user: ServiceActor;
  requestId: string;
}

async function generateMovementCode(
  conn: Connection,
  type: 'import' | 'export' | 'transfer' | 'adjust'
): Promise<string> {
  const prefix =
    type === 'import'
      ? 'NK-'
      : type === 'export'
        ? 'XK-'
        : type === 'transfer'
          ? 'CK-'
          : 'KK-';
  return generateNextSequentialCode(conn, {
    prefix,
    collectionName: 'stock_movements',
    codeField: 'movementCode',
  });
}

export async function resolveWarehouse(
  conn: Connection,
  options?: { warehouseId?: string; warehouseName?: string }
): Promise<ResolvedWarehouse> {
  const Warehouse = getWarehouseModel(conn);
  let warehouseId = options?.warehouseId?.trim() ?? '';
  let warehouseName = options?.warehouseName?.trim() ?? '';

  if (warehouseId && Types.ObjectId.isValid(warehouseId)) {
    const wh = await Warehouse.findById(warehouseId).lean();
    if (wh?.name) warehouseName = wh.name;
    return { warehouseId, warehouseName: warehouseName || 'Kho chính' };
  }

  if (!warehouseId) {
    const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
    warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
    warehouseName = defaultWh?.name || 'Kho chính';
  }

  return { warehouseId, warehouseName: warehouseName || 'Kho chính' };
}

/**
 * Resolves whether a stock mutation targets a specific variant (`variants[].sku`)
 * or only the parent product.
 */
async function resolveTargetVariantSku(
  conn: Connection,
  productId: string,
  requestedVariantSku?: string,
  requestedSku?: string
): Promise<{
  productSku: string;
  variantSku: string;
  lowStockThreshold: number;
  currentBalance: number;
  manageStock: boolean;
} | null> {
  if (!Types.ObjectId.isValid(productId)) return null;
  const Product = getProductModel(conn);
  if (typeof Product.findById !== 'function') {
    return {
      productSku: (requestedSku ?? '').trim().toUpperCase(),
      variantSku: (requestedVariantSku ?? '').trim().toUpperCase(),
      lowStockThreshold: 10,
      currentBalance: 0,
      manageStock: true,
    };
  }
  const prod = await Product.findById(productId)
    .select('sku productType stock lowStockThreshold manageStock variants.sku')
    .lean();
  if (!prod) return null;

  const parentSku = String(prod.sku ?? '').trim().toUpperCase();
  const explicitVar = (requestedVariantSku ?? '').trim().toUpperCase();
  const candidateSku = (requestedSku ?? '').trim().toUpperCase();
  const variants = Array.isArray(prod.variants) ? prod.variants : [];

  let matchedVariantSku = '';
  if (explicitVar) {
    const found = variants.find((v) => String(v.sku ?? '').trim().toUpperCase() === explicitVar);
    if (found) matchedVariantSku = explicitVar;
  } else if (prod.productType === 'variable' && candidateSku && candidateSku !== parentSku) {
    const found = variants.find((v) => String(v.sku ?? '').trim().toUpperCase() === candidateSku);
    if (found) matchedVariantSku = candidateSku;
  }

  return {
    productSku: parentSku,
    variantSku: matchedVariantSku,
    lowStockThreshold: Math.max(0, Number(prod.lowStockThreshold ?? 10) || 10),
    currentBalance: Math.max(0, Number(prod.stock ?? 0) || 0),
    manageStock: prod.manageStock !== false,
  };
}

/**
 * Atomically adjusts `Product.stock` and, when `variantSku` is resolved on a variable product,
 * atomically adjusts `variants.$.stock` in the exact same write operation.
 */
async function applyProductStockDelta(
  conn: Connection,
  params: {
    productId: string;
    sku?: string;
    variantSku?: string;
    delta: number;
    insufficientMessage?: string;
    autoOutOfStockStatus?: boolean;
    skipUnmanagedStock?: boolean;
    allowNegativeStock?: boolean;
  }
): Promise<{
  updated: boolean;
  skippedUnmanaged?: boolean;
  balanceAfter: number;
  sku: string;
  variantSku: string;
  lowStockThreshold: number;
}> {
  if (!Types.ObjectId.isValid(params.productId)) {
    return {
      updated: false,
      balanceAfter: Math.max(0, params.delta),
      sku: params.sku ?? '',
      variantSku: (params.variantSku ?? '').trim().toUpperCase(),
      lowStockThreshold: 10,
    };
  }

  const Product = getProductModel(conn);
  const resolved = await resolveTargetVariantSku(
    conn,
    params.productId,
    params.variantSku,
    params.sku
  );
  if (!resolved) {
    return {
      updated: false,
      balanceAfter: Math.max(0, params.delta),
      sku: params.sku ?? '',
      variantSku: (params.variantSku ?? '').trim().toUpperCase(),
      lowStockThreshold: 10,
    };
  }

  if (params.skipUnmanagedStock && !resolved.manageStock) {
    return {
      updated: false,
      skippedUnmanaged: true,
      balanceAfter: resolved.currentBalance,
      sku: params.sku || resolved.productSku,
      variantSku: resolved.variantSku,
      lowStockThreshold: resolved.lowStockThreshold,
    };
  }

  if (params.delta === 0) {
    return {
      updated: false,
      balanceAfter: resolved.currentBalance,
      sku: params.sku || resolved.productSku,
      variantSku: resolved.variantSku,
      lowStockThreshold: resolved.lowStockThreshold,
    };
  }

  const absDelta = Math.abs(params.delta);
  const enforceNonNegative = params.delta < 0 && !params.allowNegativeStock;
  const filter: Record<string, unknown> = { _id: params.productId };
  const incDoc: Record<string, number> = { stock: params.delta };

  if (resolved.variantSku) {
    filter.variants = {
      $elemMatch: {
        sku: resolved.variantSku,
        ...(enforceNonNegative ? { stock: { $gte: absDelta } } : {}),
      },
    };
    if (enforceNonNegative) {
      filter.stock = { $gte: absDelta };
    }
    incDoc['variants.$.stock'] = params.delta;
  } else if (enforceNonNegative) {
    filter.stock = { $gte: absDelta };
  }

  const updatedProduct =
    typeof Product.findOneAndUpdate === 'function'
      ? await Product.findOneAndUpdate(filter, { $inc: incDoc }, { new: true })
      : typeof Product.findByIdAndUpdate === 'function'
        ? await Product.findByIdAndUpdate(params.productId, { $inc: incDoc }, { new: true })
        : null;

  if (!updatedProduct) {
    if (params.delta < 0) {
      throw new ServiceError(
        409,
        params.insufficientMessage || 'Insufficient product inventory',
        { code: 'INSUFFICIENT_STOCK' }
      );
    }
    return {
      updated: false,
      balanceAfter: resolved.currentBalance,
      sku: params.sku || resolved.productSku,
      variantSku: resolved.variantSku,
      lowStockThreshold: resolved.lowStockThreshold,
    };
  }

  const rawNextStock = Number(updatedProduct.stock ?? 0);
  const nextStock = params.allowNegativeStock ? rawNextStock : Math.max(0, rawNextStock);
  if (params.autoOutOfStockStatus !== false) {
    if (nextStock <= 0 && updatedProduct.status === 'active') {
      updatedProduct.status = 'out_of_stock';
      await updatedProduct.save();
    } else if (nextStock > 0 && updatedProduct.status === 'out_of_stock') {
      updatedProduct.status = 'active';
      await updatedProduct.save();
    }
  }

  return {
    updated: true,
    balanceAfter: nextStock,
    sku: params.sku || updatedProduct.sku || resolved.productSku,
    variantSku: resolved.variantSku,
    lowStockThreshold: resolved.lowStockThreshold,
  };
}

/**
 * Updates materialized `warehouse_stocks` balance for `(productId, variantSku, warehouseId)`.
 * Safely initializes legacy rows without violating non-negative constraints.
 */
async function upsertWarehouseStockDelta(
  conn: Connection,
  params: {
    productId: string;
    variantSku: string;
    sku: string;
    warehouseId: string;
    warehouseName: string;
    delta: number;
    fallbackBalanceAfter?: number;
    lowStockThreshold?: number;
    allowNegativeStock?: boolean;
  }
): Promise<void> {
  if (!params.productId || !params.warehouseId || params.delta === 0) return;
  const hasMongooseConn =
    conn &&
    (Boolean((conn as unknown as { models?: unknown }).models) ||
      typeof (conn as unknown as { model?: unknown }).model === 'function');
  if (!hasMongooseConn) return;

  const WarehouseStock = getWarehouseStockModel(conn);
  const variantSku = params.variantSku.trim().toUpperCase();
  const sku = (variantSku || params.sku || '').trim().toUpperCase();
  const filter = {
    productId: params.productId,
    variantSku,
    warehouseId: params.warehouseId,
  };

  const absDelta = Math.abs(params.delta);
  const enforceNonNegative = params.delta < 0 && !params.allowNegativeStock;

  // Atomic update for existing row avoids lost updates and prevents concurrent overselling
  const atomicFilter = enforceNonNegative
    ? { ...filter, onHand: { $gte: absDelta } }
    : filter;
  const atomicSet: Record<string, unknown> = {
    sku,
    ...(params.warehouseName ? { warehouseName: params.warehouseName } : {}),
    ...(params.lowStockThreshold !== undefined
      ? { lowStockThreshold: params.lowStockThreshold }
      : {}),
  };

  if (typeof WarehouseStock.findOneAndUpdate === 'function') {
    const updated = await WarehouseStock.findOneAndUpdate(
      atomicFilter,
      {
        $inc: { onHand: params.delta },
        $set: atomicSet,
      },
      { new: true }
    );
    if (updated) return;
  }

  const existing = await WarehouseStock.findOne(filter).select('_id onHand').lean();
  if (existing) {
    if (enforceNonNegative) {
      throw new ServiceError(
        409,
        `Tồn kho tại "${params.warehouseName || params.warehouseId}" không đủ cho ${sku || params.productId} (còn ${Math.max(0, Number(existing.onHand) || 0)}, cần ${absDelta})`,
        { code: 'INSUFFICIENT_WAREHOUSE_STOCK' }
      );
    }
    await WarehouseStock.updateOne(
      { _id: existing._id },
      { $inc: { onHand: params.delta }, $set: atomicSet }
    );
    return;
  }

  const seedOnHand =
    params.delta < 0 && typeof params.fallbackBalanceAfter === 'number'
      ? params.allowNegativeStock
        ? params.fallbackBalanceAfter
        : Math.max(0, params.fallbackBalanceAfter)
      : Math.max(0, params.delta);

  await WarehouseStock.findOneAndUpdate(
    filter,
    {
      $setOnInsert: {
        onHand: seedOnHand,
        reserved: 0,
      },
      $set: {
        sku,
        warehouseName: params.warehouseName,
        lowStockThreshold: params.lowStockThreshold ?? 10,
      },
    },
    { upsert: true }
  );
}

/**
 * Validates source warehouse balance when materialized `warehouse_stocks` records exist
 * for the target `(productId, variantSku)` so multi-warehouse transfers or exports cannot
 * create phantom stock in empty warehouses.
 */
export async function assertWarehouseStockAvailable(
  conn: Connection,
  params: {
    productId: string;
    variantSku: string;
    sku: string;
    warehouseId: string;
    warehouseName: string;
    requiredQty: number;
  }
): Promise<void> {
  if (!params.productId || !params.warehouseId || params.requiredQty <= 0) return;
  const hasMongooseConn =
    conn &&
    (Boolean((conn as unknown as { models?: unknown }).models) ||
      typeof (conn as unknown as { model?: unknown }).model === 'function');
  if (!hasMongooseConn) return;

  const WarehouseStock = getWarehouseStockModel(conn);
  if (typeof WarehouseStock.findOne !== 'function' || typeof WarehouseStock.find !== 'function') {
    return;
  }

  const vSku = params.variantSku.trim().toUpperCase();
  const label = vSku || params.sku || params.productId;
  const existing = await WarehouseStock.findOne({
    productId: params.productId,
    variantSku: vSku,
    warehouseId: params.warehouseId,
  })
    .select('onHand')
    .lean();

  if (existing) {
    const avail = Math.max(0, Number(existing.onHand) || 0);
    if (avail < params.requiredQty) {
      throw new ServiceError(
        409,
        `Tồn kho tại "${params.warehouseName}" không đủ cho ${label} (còn ${avail}, cần ${params.requiredQty})`,
        { code: 'INSUFFICIENT_WAREHOUSE_STOCK' }
      );
    }
    return;
  }

  // If no row exists for this warehouse yet, check whether stock is already materialized elsewhere.
  const otherRows = await WarehouseStock.find({
    productId: params.productId,
    variantSku: vSku,
  })
    .select('onHand')
    .lean();

  if (otherRows.length === 0) return;

  const Warehouse = getWarehouseModel(conn);
  const whDoc =
    Types.ObjectId.isValid(params.warehouseId) && typeof Warehouse.findById === 'function'
      ? await Warehouse.findById(params.warehouseId).select('isDefault').lean()
      : null;

  if (!whDoc?.isDefault) {
    throw new ServiceError(
      409,
      `Tồn kho tại "${params.warehouseName}" không đủ cho ${label} (còn 0, cần ${params.requiredQty})`,
      { code: 'INSUFFICIENT_WAREHOUSE_STOCK' }
    );
  }

  // For default warehouse, check unallocated remainder against catalog stock
  const Product = getProductModel(conn);
  const prod =
    Types.ObjectId.isValid(params.productId) && typeof Product.findById === 'function'
      ? await Product.findById(params.productId).select('stock variants.sku variants.stock').lean()
      : null;
  if (!prod) return;
  const matchedVariant = vSku
    ? (prod.variants ?? []).find((v) => String(v.sku ?? '').trim().toUpperCase() === vSku)
    : undefined;
  const catalogStock = Math.max(0, Number(matchedVariant ? matchedVariant.stock : prod.stock) || 0);
  const allocatedOther = otherRows.reduce((s, r) => s + Math.max(0, Number(r.onHand) || 0), 0);
  const avail = Math.max(0, catalogStock - allocatedOther);
  if (avail < params.requiredQty) {
    throw new ServiceError(
      409,
      `Tồn kho tại "${params.warehouseName}" không đủ cho ${label} (còn ${avail}, cần ${params.requiredQty})`,
      { code: 'INSUFFICIENT_WAREHOUSE_STOCK' }
    );
  }
}

/**
 * Syncs `Product.lastImportPrice` (and fills empty `costPrice` / variant `costPrice`)
 * when purchase order receipts enter stock with a positive unit cost.
 */
export async function syncProductImportCost(
  conn: Connection,
  params: {
    productId?: string;
    variantSku?: string;
    unitCost: number;
  }
): Promise<void> {
  if (!params.productId || !Types.ObjectId.isValid(params.productId) || params.unitCost <= 0) {
    return;
  }
  const hasMongooseConn =
    conn &&
    (Boolean((conn as unknown as { models?: unknown }).models) ||
      typeof (conn as unknown as { model?: unknown }).model === 'function');
  if (!hasMongooseConn) return;

  const Product = getProductModel(conn);
  if (typeof Product.findById !== 'function' || typeof Product.updateOne !== 'function') return;

  const prod = await Product.findById(params.productId)
    .select('costPrice variants.sku variants.costPrice')
    .lean();
  if (!prod) return;

  const roundedCost = Math.max(0, Math.round(params.unitCost));
  const rootSet: Record<string, unknown> = { lastImportPrice: roundedCost };
  if (!prod.costPrice || prod.costPrice <= 0) {
    rootSet.costPrice = roundedCost;
  }

  const vSku = (params.variantSku ?? '').trim().toUpperCase();
  if (vSku && Array.isArray(prod.variants)) {
    const matchedVar = prod.variants.find(
      (v) => String(v.sku ?? '').trim().toUpperCase() === vSku
    );
    if (matchedVar && (!matchedVar.costPrice || matchedVar.costPrice <= 0)) {
      await Product.updateOne(
        { _id: params.productId, 'variants.sku': vSku },
        { $set: { ...rootSet, 'variants.$.costPrice': roundedCost } }
      );
      return;
    }
  }

  await Product.updateOne({ _id: params.productId }, { $set: rootSet });
}

export async function rollbackDeductedStock(
  conn: Connection,
  deducted: DeductedStockEntry[]
): Promise<void> {
  if (deducted.length === 0) return;
  for (const prev of deducted) {
    await applyProductStockDelta(conn, {
      productId: prev.productId,
      sku: prev.sku,
      variantSku: prev.variantSku,
      delta: prev.quantity,
    }).catch(() => {});

    if (prev.warehouseId) {
      await upsertWarehouseStockDelta(conn, {
        productId: prev.productId,
        variantSku: prev.variantSku,
        sku: prev.sku,
        warehouseId: prev.warehouseId,
        warehouseName: prev.warehouseName,
        delta: prev.quantity,
      }).catch(() => {});
    }
  }
  deducted.length = 0;
}

export async function deductStockBatch(
  conn: Connection,
  lines: StockLineInput[],
  formatInsufficientError?: (line: StockLineInput) => string,
  warehouseOptions?: {
    warehouseId?: string;
    warehouseName?: string;
    autoOutOfStockStatus?: boolean;
    allowNegativeStock?: boolean;
  }
): Promise<DeductedStockEntry[]> {
  const deducted: DeductedStockEntry[] = [];
  const { warehouseId, warehouseName } = await resolveWarehouse(conn, warehouseOptions);
  const allowNegativeStock = Boolean(warehouseOptions?.allowNegativeStock);

  try {
    for (const line of lines) {
      if (!line.productId || !Types.ObjectId.isValid(line.productId) || line.quantity <= 0) {
        continue;
      }

      const applied = await applyProductStockDelta(conn, {
        productId: line.productId,
        sku: line.sku,
        variantSku: line.variantSku,
        delta: -line.quantity,
        autoOutOfStockStatus: warehouseOptions?.autoOutOfStockStatus,
        skipUnmanagedStock: true,
        allowNegativeStock,
        insufficientMessage: formatInsufficientError
          ? formatInsufficientError(line)
          : undefined,
      });

      if (applied.skippedUnmanaged) {
        continue;
      }

      if (!applied.updated) {
        throw new ServiceError(
          409,
          formatInsufficientError
            ? formatInsufficientError(line)
            : 'Insufficient product inventory',
          { code: 'INSUFFICIENT_STOCK' }
        );
      }

      try {
        await upsertWarehouseStockDelta(conn, {
          productId: line.productId,
          variantSku: applied.variantSku,
          sku: applied.sku,
          warehouseId,
          warehouseName,
          delta: -line.quantity,
          fallbackBalanceAfter: applied.balanceAfter,
          lowStockThreshold: applied.lowStockThreshold,
          allowNegativeStock,
        });
      } catch (err) {
        if (err instanceof ServiceError && err.code === 'INSUFFICIENT_WAREHOUSE_STOCK') {
          await applyProductStockDelta(conn, {
            productId: line.productId,
            sku: applied.sku,
            variantSku: applied.variantSku,
            delta: line.quantity,
            autoOutOfStockStatus: warehouseOptions?.autoOutOfStockStatus,
            allowNegativeStock,
          }).catch(() => {});
          throw err;
        }
      }

      deducted.push({
        productId: line.productId,
        sku: applied.sku,
        variantSku: applied.variantSku,
        productName: line.productName,
        quantity: line.quantity,
        balanceAfter: applied.balanceAfter,
        warehouseId,
        warehouseName,
      });
    }
    return deducted;
  } catch (err) {
    await rollbackDeductedStock(conn, deducted);
    throw err;
  }
}

export async function writeOrderExportMovements(
  conn: Connection,
  params: {
    deducted: DeductedStockEntry[];
    orderCode: string;
    warehouseId?: string;
    actor?: string;
    noteBuilder?: (entry: DeductedStockEntry) => string;
  }
): Promise<void> {
  if (params.deducted.length === 0) return;
  const fallbackWarehouse = await resolveWarehouse(conn, {
    warehouseId: params.warehouseId,
  });
  const StockMovement = getStockMovementModel(conn);
  const orderBody = params.orderCode.replace(/^[A-Z0-9]+-/, '');

  await StockMovement.insertMany(
    params.deducted.map((entry, idx) => ({
      movementCode: `XK-${orderBody}-${idx + 1}`,
      type: 'export' as const,
      productId: entry.productId,
      productSku: entry.variantSku || entry.sku,
      variantSku: entry.variantSku,
      productName: entry.productName,
      warehouseId: entry.warehouseId || fallbackWarehouse.warehouseId,
      warehouseName: entry.warehouseName || fallbackWarehouse.warehouseName,
      quantityDelta: -entry.quantity,
      balanceAfter: entry.balanceAfter,
      referenceCode: params.orderCode,
      note: params.noteBuilder
        ? params.noteBuilder(entry)
        : `Xuất bán theo đơn ${params.orderCode}`,
      actor: params.actor || 'Hệ thống',
    }))
  );
}

export async function incrementStockAndLogMovement(
  conn: Connection,
  params: {
    productId?: string;
    sku?: string;
    variantSku?: string;
    productName: string;
    quantity: number;
    movementCode: string;
    warehouseId: string;
    warehouseName: string;
    referenceCode: string;
    note: string;
    actor: string;
    swallowMovementError?: boolean;
  }
): Promise<boolean> {
  if (!params.productId || !Types.ObjectId.isValid(params.productId) || params.quantity <= 0) {
    return false;
  }

  const applied = await applyProductStockDelta(conn, {
    productId: params.productId,
    sku: params.sku,
    variantSku: params.variantSku,
    delta: params.quantity,
    skipUnmanagedStock: true,
  });
  if (applied.skippedUnmanaged || !applied.updated) return false;

  await upsertWarehouseStockDelta(conn, {
    productId: params.productId,
    variantSku: applied.variantSku,
    sku: applied.sku,
    warehouseId: params.warehouseId,
    warehouseName: params.warehouseName,
    delta: params.quantity,
    lowStockThreshold: applied.lowStockThreshold,
  }).catch(() => {});

  const StockMovement = getStockMovementModel(conn);
  const createMovement = StockMovement.create({
    movementCode: params.movementCode,
    type: 'import',
    productId: params.productId,
    productSku: applied.variantSku || params.sku || applied.sku,
    variantSku: applied.variantSku,
    productName: params.productName,
    warehouseId: params.warehouseId,
    warehouseName: params.warehouseName,
    quantityDelta: params.quantity,
    balanceAfter: applied.balanceAfter,
    referenceCode: params.referenceCode,
    note: params.note,
    actor: params.actor,
  });

  if (params.swallowMovementError) {
    await createMovement.catch(() => {});
  } else {
    await createMovement;
  }

  emitRealtimeEvent({
    type: 'stock.updated',
    payload: {
      productId: params.productId,
      sku: applied.variantSku || applied.sku,
      productName: params.productName,
      quantityDelta: params.quantity,
      balanceAfter: applied.balanceAfter,
      outOfStock: applied.balanceAfter === 0,
      movementType: 'import',
      referenceCode: params.referenceCode,
    },
  });

  return true;
}

export async function createStockMovement(
  conn: Connection,
  data: CreateStockMovementInput
) {
  if (data.type === 'transfer' && (!data.toWarehouseId || data.toWarehouseId === data.warehouseId)) {
    throw new ServiceError(400, 'Destination warehouse must differ from source', {
      code: 'INVALID_TRANSFER_WAREHOUSE',
    });
  }

  const StockMovement = getStockMovementModel(conn);

  const quantityDelta =
    data.type === 'import'
      ? data.quantity
      : data.type === 'export'
        ? -data.quantity
        : data.type === 'adjust'
          ? data.direction === 'out'
            ? -data.quantity
            : data.quantity
          : data.quantity;

  const stockChange = data.type === 'transfer' ? 0 : quantityDelta;
  const actorLabel = data.actor || resolveActorLabel(data.user);
  let appliedProductId: string | null = null;
  let resolvedVariantSku = (data.variantSku ?? '').trim().toUpperCase();
  let resolvedSku = (data.productSku ?? '').trim().toUpperCase();
  let lowStockThreshold = 10;

  try {
    let balanceAfter = Math.max(0, quantityDelta);
    const needsSourceCheck =
      data.type === 'transfer' ||
      data.type === 'export' ||
      (data.type === 'adjust' && data.direction === 'out');

    if (Types.ObjectId.isValid(data.productId)) {
      if (needsSourceCheck) {
        const targetVar = await resolveTargetVariantSku(
          conn,
          data.productId,
          data.variantSku,
          data.productSku
        );
        await assertWarehouseStockAvailable(conn, {
          productId: data.productId,
          variantSku: targetVar?.variantSku ?? resolvedVariantSku,
          sku: targetVar?.productSku || resolvedSku,
          warehouseId: data.warehouseId,
          warehouseName: data.warehouseName,
          requiredQty: data.quantity,
        });
      }

      const applied = await applyProductStockDelta(conn, {
        productId: data.productId,
        sku: data.productSku,
        variantSku: data.variantSku,
        delta: stockChange,
        insufficientMessage: 'Insufficient stock available for this deduction',
      });
      balanceAfter = applied.balanceAfter;
      resolvedVariantSku = applied.variantSku;
      resolvedSku = applied.sku || resolvedSku;
      lowStockThreshold = applied.lowStockThreshold;
      if (applied.updated) {
        appliedProductId = data.productId;
      }
    }

    if (data.type === 'transfer') {
      const baseCode = await generateMovementCode(conn, 'transfer');
      const [outEntry, inEntry] = await StockMovement.insertMany([
        {
          movementCode: `${baseCode}-OUT`,
          type: 'transfer',
          productId: data.productId,
          productSku: resolvedVariantSku || resolvedSku,
          variantSku: resolvedVariantSku,
          productName: data.productName,
          warehouseId: data.warehouseId,
          warehouseName: data.warehouseName,
          toWarehouseId: data.toWarehouseId,
          toWarehouseName: data.toWarehouseName,
          quantityDelta: -data.quantity,
          balanceAfter,
          referenceCode: data.referenceCode || baseCode,
          note: data.note || `Xuất điều chuyển sang ${data.toWarehouseName || data.toWarehouseId}`,
          actor: actorLabel,
        },
        {
          movementCode: `${baseCode}-IN`,
          type: 'transfer',
          productId: data.productId,
          productSku: resolvedVariantSku || resolvedSku,
          variantSku: resolvedVariantSku,
          productName: data.productName,
          warehouseId: data.toWarehouseId,
          warehouseName: data.toWarehouseName || data.toWarehouseId,
          toWarehouseId: data.warehouseId,
          toWarehouseName: data.warehouseName,
          quantityDelta: data.quantity,
          balanceAfter,
          referenceCode: data.referenceCode || baseCode,
          note: data.note || `Nhận điều chuyển từ ${data.warehouseName}`,
          actor: actorLabel,
        },
      ]);

      await Promise.all([
        upsertWarehouseStockDelta(conn, {
          productId: data.productId,
          variantSku: resolvedVariantSku,
          sku: resolvedSku,
          warehouseId: data.warehouseId,
          warehouseName: data.warehouseName,
          delta: -data.quantity,
          fallbackBalanceAfter: Math.max(0, balanceAfter - data.quantity),
          lowStockThreshold,
        }),
        upsertWarehouseStockDelta(conn, {
          productId: data.productId,
          variantSku: resolvedVariantSku,
          sku: resolvedSku,
          warehouseId: data.toWarehouseId!,
          warehouseName: data.toWarehouseName || data.toWarehouseId!,
          delta: data.quantity,
          lowStockThreshold,
        }),
      ]).catch(() => {});

      await recordAuditLog(conn, {
        user: toAuditActor(data.user),
        module: 'products',
        action: 'Điều chuyển kho',
        summary: `${resolvedVariantSku || resolvedSku || data.productName} (${data.warehouseName} → ${data.toWarehouseName || data.toWarehouseId}, SL ${data.quantity})`,
        targetCode: baseCode,
        severity: 'info',
        requestId: data.requestId,
      });

      return {
        item: serializeStockMovement(
          outEntry as unknown as StockMovementDoc & { _id: { toString: () => string } }
        ),
        pairedItems: [
          serializeStockMovement(
            outEntry as unknown as StockMovementDoc & { _id: { toString: () => string } }
          ),
          serializeStockMovement(
            inEntry as unknown as StockMovementDoc & { _id: { toString: () => string } }
          ),
        ],
        balanceAfter,
      };
    }

    const movementCode = await generateMovementCode(conn, data.type);
    const created = await StockMovement.create({
      movementCode,
      type: data.type,
      productId: data.productId,
      productSku: resolvedVariantSku || resolvedSku,
      variantSku: resolvedVariantSku,
      productName: data.productName,
      warehouseId: data.warehouseId,
      warehouseName: data.warehouseName,
      toWarehouseId: '',
      toWarehouseName: '',
      quantityDelta,
      balanceAfter,
      referenceCode: data.referenceCode,
      note: data.note,
      actor: actorLabel,
    });

    await upsertWarehouseStockDelta(conn, {
      productId: data.productId,
      variantSku: resolvedVariantSku,
      sku: resolvedSku,
      warehouseId: data.warehouseId,
      warehouseName: data.warehouseName,
      delta: stockChange,
      fallbackBalanceAfter: balanceAfter,
      lowStockThreshold,
    }).catch(() => {});

    await recordAuditLog(conn, {
      user: toAuditActor(data.user),
      module: 'products',
      action: 'Phiếu kho',
      summary: `${created.movementCode} · ${data.type} ${resolvedVariantSku || resolvedSku || data.productName} (${quantityDelta >= 0 ? `+${quantityDelta}` : quantityDelta})`,
      targetCode: created.movementCode,
      severity: 'info',
      requestId: data.requestId,
    });

    if (appliedProductId && stockChange !== 0) {
      const depleted = balanceAfter === 0 && stockChange < 0;
      emitRealtimeEvent({
        type: 'stock.updated',
        payload: {
          productId: appliedProductId,
          sku: resolvedVariantSku || resolvedSku,
          productName: data.productName,
          quantityDelta,
          balanceAfter,
          outOfStock: depleted,
          movementType: data.type,
          referenceCode: data.referenceCode || created.movementCode,
        },
      });
      if (depleted) {
        emitRealtimeEvent({
          type: 'stock.out_of_stock',
          payload: {
            productId: appliedProductId,
            sku: resolvedVariantSku || resolvedSku,
            productName: data.productName,
            balanceAfter: 0,
            referenceCode: data.referenceCode || created.movementCode,
          },
        });
        await pushAdminNotification(conn, {
          title: `Hết hàng tồn kho: ${data.productName}`,
          message: `SKU ${resolvedVariantSku || resolvedSku || appliedProductId} đã về 0 sau phiếu ${created.movementCode}.`,
          category: 'inventory',
          severity: 'warning',
          actor: actorLabel,
        });
      }
    }

    return {
      item: serializeStockMovement(
        created as unknown as StockMovementDoc & { _id: { toString: () => string } }
      ),
      balanceAfter,
    };
  } catch (err) {
    if (appliedProductId && stockChange !== 0) {
      await applyProductStockDelta(conn, {
        productId: appliedProductId,
        sku: resolvedSku,
        variantSku: resolvedVariantSku,
        delta: -stockChange,
      }).catch(() => {});
    }
    throw err;
  }
}

export interface CreateStockMovementBatchLineInput {
  productId: string;
  productSku?: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  note?: string;
}

export interface CreateStockMovementBatchInput {
  type: 'import' | 'export' | 'transfer' | 'adjust';
  direction?: 'in' | 'out';
  warehouseId: string;
  warehouseName: string;
  toWarehouseId?: string;
  toWarehouseName?: string;
  referenceCode?: string;
  note?: string;
  actor?: string;
  items: CreateStockMovementBatchLineInput[];
  user: ServiceActor;
  requestId: string;
}

export async function createStockMovementBatch(
  conn: Connection,
  data: CreateStockMovementBatchInput
) {
  if (data.type === 'transfer' && (!data.toWarehouseId || data.toWarehouseId === data.warehouseId)) {
    throw new ServiceError(400, 'Destination warehouse must differ from source', {
      code: 'INVALID_TRANSFER_WAREHOUSE',
    });
  }

  const StockMovement = getStockMovementModel(conn);
  const actorLabel = data.actor?.trim() || resolveActorLabel(data.user);
  const voucherCode = await generateMovementCode(conn, data.type);
  const refCode = data.referenceCode?.trim() || voucherCode;

  const appliedChanges: Array<{
    productId: string;
    sku: string;
    variantSku: string;
    delta: number;
    warehouseId: string;
    warehouseName: string;
    toWarehouseId?: string;
    toWarehouseName?: string;
    balanceAfter: number;
    lowStockThreshold: number;
  }> = [];
  const productUpdates: Array<{ productId: string; stock: number }> = [];
  const docsToInsert: Array<Record<string, unknown>> = [];
  const realtimePayloadQueue: Array<{
    productId: string;
    sku: string;
    productName: string;
    quantityDelta: number;
    balanceAfter: number;
    depleted: boolean;
  }> = [];

  const needsBatchSourceCheck =
    data.type === 'transfer' ||
    data.type === 'export' ||
    (data.type === 'adjust' && data.direction === 'out');

  try {
    if (needsBatchSourceCheck) {
      const cumulativeReq = new Map<
        string,
        { productId: string; variantSku: string; sku: string; qty: number }
      >();
      for (const line of data.items) {
        if (!Types.ObjectId.isValid(line.productId)) continue;
        const targetVar = await resolveTargetVariantSku(
          conn,
          line.productId,
          line.variantSku,
          line.productSku
        );
        const vSku = targetVar?.variantSku ?? (line.variantSku ?? '').trim().toUpperCase();
        const sku = targetVar?.productSku || (line.productSku ?? '').trim().toUpperCase();
        const key = `${line.productId}:${vSku}`;
        const prev = cumulativeReq.get(key);
        if (prev) {
          prev.qty += line.quantity;
        } else {
          cumulativeReq.set(key, { productId: line.productId, variantSku: vSku, sku, qty: line.quantity });
        }
      }
      for (const reqEntry of cumulativeReq.values()) {
        await assertWarehouseStockAvailable(conn, {
          productId: reqEntry.productId,
          variantSku: reqEntry.variantSku,
          sku: reqEntry.sku,
          warehouseId: data.warehouseId,
          warehouseName: data.warehouseName,
          requiredQty: reqEntry.qty,
        });
      }
    }

    for (let i = 0; i < data.items.length; i++) {
      const line = data.items[i];
      const quantityDelta =
        data.type === 'import'
          ? line.quantity
          : data.type === 'export'
            ? -line.quantity
            : data.type === 'adjust'
              ? data.direction === 'out'
                ? -line.quantity
                : line.quantity
              : line.quantity;

      const stockChange = data.type === 'transfer' ? 0 : quantityDelta;
      let balanceAfter = Math.max(0, quantityDelta);
      let resolvedSku = (line.productSku ?? '').trim().toUpperCase();
      let resolvedVariantSku = (line.variantSku ?? '').trim().toUpperCase();
      let lowStockThreshold = 10;

      if (Types.ObjectId.isValid(line.productId)) {
        const applied = await applyProductStockDelta(conn, {
          productId: line.productId,
          sku: line.productSku,
          variantSku: line.variantSku,
          delta: stockChange,
          insufficientMessage: `Không đủ tồn kho cho ${line.variantSku || line.productSku || line.productName}`,
        });

        balanceAfter = applied.balanceAfter;
        resolvedSku = applied.sku || resolvedSku;
        resolvedVariantSku = applied.variantSku;
        lowStockThreshold = applied.lowStockThreshold;

        if (applied.updated || stockChange === 0) {
          appliedChanges.push({
            productId: line.productId,
            sku: resolvedSku,
            variantSku: resolvedVariantSku,
            delta: stockChange,
            warehouseId: data.warehouseId,
            warehouseName: data.warehouseName,
            toWarehouseId: data.toWarehouseId,
            toWarehouseName: data.toWarehouseName,
            balanceAfter,
            lowStockThreshold,
          });
          if (applied.updated) {
            productUpdates.push({ productId: line.productId, stock: balanceAfter });
            realtimePayloadQueue.push({
              productId: line.productId,
              sku: resolvedVariantSku || resolvedSku,
              productName: line.productName,
              quantityDelta,
              balanceAfter,
              depleted: balanceAfter === 0 && stockChange < 0,
            });
          }
        }
      }

      const lineSuffix = data.items.length > 1 ? `-${i + 1}` : '';
      const combinedNote = [line.note?.trim(), data.note?.trim()].filter(Boolean).join(' · ');

      if (data.type === 'transfer') {
        docsToInsert.push(
          {
            movementCode: `${voucherCode}${lineSuffix}-OUT`,
            type: 'transfer',
            productId: line.productId,
            productSku: resolvedVariantSku || resolvedSku,
            variantSku: resolvedVariantSku,
            productName: line.productName,
            warehouseId: data.warehouseId,
            warehouseName: data.warehouseName,
            toWarehouseId: data.toWarehouseId ?? '',
            toWarehouseName: data.toWarehouseName ?? '',
            quantityDelta: -line.quantity,
            balanceAfter,
            referenceCode: refCode,
            note:
              combinedNote ||
              `Xuất điều chuyển sang ${data.toWarehouseName || data.toWarehouseId}`,
            actor: actorLabel,
          },
          {
            movementCode: `${voucherCode}${lineSuffix}-IN`,
            type: 'transfer',
            productId: line.productId,
            productSku: resolvedVariantSku || resolvedSku,
            variantSku: resolvedVariantSku,
            productName: line.productName,
            warehouseId: data.toWarehouseId ?? '',
            warehouseName: data.toWarehouseName || data.toWarehouseId || '',
            toWarehouseId: data.warehouseId,
            toWarehouseName: data.warehouseName,
            quantityDelta: line.quantity,
            balanceAfter,
            referenceCode: refCode,
            note: combinedNote || `Nhận điều chuyển từ ${data.warehouseName}`,
            actor: actorLabel,
          }
        );
      } else {
        docsToInsert.push({
          movementCode: `${voucherCode}${lineSuffix}`,
          type: data.type,
          productId: line.productId,
          productSku: resolvedVariantSku || resolvedSku,
          variantSku: resolvedVariantSku,
          productName: line.productName,
          warehouseId: data.warehouseId,
          warehouseName: data.warehouseName,
          toWarehouseId: '',
          toWarehouseName: '',
          quantityDelta,
          balanceAfter,
          referenceCode: refCode,
          note: combinedNote,
          actor: actorLabel,
        });
      }
    }

    const inserted = await StockMovement.insertMany(docsToInsert);

    for (const ch of appliedChanges) {
      if (data.type === 'transfer' && ch.toWarehouseId) {
        const lineQty =
          data.items.find(
            (it) =>
              it.productId === ch.productId &&
              ((it.variantSku ?? '').trim().toUpperCase() === ch.variantSku || !ch.variantSku)
          )?.quantity ?? 0;
        if (lineQty > 0) {
          await Promise.all([
            upsertWarehouseStockDelta(conn, {
              productId: ch.productId,
              variantSku: ch.variantSku,
              sku: ch.sku,
              warehouseId: ch.warehouseId,
              warehouseName: ch.warehouseName,
              delta: -lineQty,
              fallbackBalanceAfter: Math.max(0, ch.balanceAfter - lineQty),
              lowStockThreshold: ch.lowStockThreshold,
            }),
            upsertWarehouseStockDelta(conn, {
              productId: ch.productId,
              variantSku: ch.variantSku,
              sku: ch.sku,
              warehouseId: ch.toWarehouseId,
              warehouseName: ch.toWarehouseName || ch.toWarehouseId,
              delta: lineQty,
              lowStockThreshold: ch.lowStockThreshold,
            }),
          ]).catch(() => {});
        }
      } else if (ch.delta !== 0) {
        await upsertWarehouseStockDelta(conn, {
          productId: ch.productId,
          variantSku: ch.variantSku,
          sku: ch.sku,
          warehouseId: ch.warehouseId,
          warehouseName: ch.warehouseName,
          delta: ch.delta,
          fallbackBalanceAfter: ch.balanceAfter,
          lowStockThreshold: ch.lowStockThreshold,
        }).catch(() => {});
      }
    }

    const totalUnits = data.items.reduce((sum, l) => sum + l.quantity, 0);
    await recordAuditLog(conn, {
      user: toAuditActor(data.user),
      module: 'products',
      action: data.type === 'transfer' ? 'Điều chuyển kho (nhiều dòng)' : 'Phiếu kho (nhiều dòng)',
      summary: `${voucherCode} · ${data.type} · ${data.items.length} SKU (${totalUnits} SP) · ${data.warehouseName}${data.toWarehouseName ? ` → ${data.toWarehouseName}` : ''}`,
      targetCode: voucherCode,
      severity: data.type === 'adjust' ? 'warning' : 'info',
      requestId: data.requestId,
    });

    for (const evt of realtimePayloadQueue) {
      emitRealtimeEvent({
        type: 'stock.updated',
        payload: {
          productId: evt.productId,
          sku: evt.sku,
          productName: evt.productName,
          quantityDelta: evt.quantityDelta,
          balanceAfter: evt.balanceAfter,
          outOfStock: evt.depleted,
          movementType: data.type,
          referenceCode: refCode,
        },
      });
      if (evt.depleted) {
        emitRealtimeEvent({
          type: 'stock.out_of_stock',
          payload: {
            productId: evt.productId,
            sku: evt.sku,
            productName: evt.productName,
            balanceAfter: 0,
            referenceCode: refCode,
          },
        });
        await pushAdminNotification(conn, {
          title: `Hết hàng tồn kho: ${evt.productName}`,
          message: `SKU ${evt.sku || evt.productId} đã về 0 sau phiếu ${voucherCode}.`,
          category: 'inventory',
          severity: 'warning',
          actor: actorLabel,
        });
      }
    }

    return {
      voucherCode,
      items: inserted.map((doc) =>
        serializeStockMovement(
          doc as unknown as StockMovementDoc & { _id: { toString: () => string } }
        )
      ),
      productUpdates,
    };
  } catch (err) {
    for (const applied of appliedChanges) {
      if (applied.delta !== 0) {
        await applyProductStockDelta(conn, {
          productId: applied.productId,
          sku: applied.sku,
          variantSku: applied.variantSku,
          delta: -applied.delta,
        }).catch(() => {});
      }
    }
    throw err;
  }
}

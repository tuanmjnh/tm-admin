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
  productName: string;
  quantity: number;
}

export interface DeductedStockEntry {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  balanceAfter: number;
}

export interface CreateStockMovementInput {
  type: 'import' | 'export' | 'transfer' | 'adjust';
  direction?: 'in' | 'out';
  productId: string;
  productSku?: string;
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

function buildMovementCode(type: 'import' | 'export' | 'transfer' | 'adjust'): string {
  const prefix =
    type === 'import'
      ? 'NK'
      : type === 'export'
        ? 'XK'
        : type === 'transfer'
          ? 'CK'
          : 'KK';
  const suffix = String(Date.now()).slice(-4);
  return `${prefix}-2611-${suffix}`;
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

export async function rollbackDeductedStock(
  conn: Connection,
  deducted: DeductedStockEntry[]
): Promise<void> {
  if (deducted.length === 0) return;
  const Product = getProductModel(conn);
  for (const prev of deducted) {
    const restored = await Product.findByIdAndUpdate(
      prev.productId,
      { $inc: { stock: prev.quantity } },
      { new: true }
    ).catch(() => null);
    if (restored && restored.stock > 0 && restored.status === 'out_of_stock') {
      restored.status = 'active';
      await restored.save().catch(() => {});
    }
  }
  deducted.length = 0;
}

export async function deductStockBatch(
  conn: Connection,
  lines: StockLineInput[],
  formatInsufficientError?: (line: StockLineInput) => string
): Promise<DeductedStockEntry[]> {
  const Product = getProductModel(conn);
  const deducted: DeductedStockEntry[] = [];

  try {
    for (const line of lines) {
      if (!line.productId || !Types.ObjectId.isValid(line.productId) || line.quantity <= 0) {
        continue;
      }
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: line.productId, stock: { $gte: line.quantity } },
        { $inc: { stock: -line.quantity } },
        { new: true }
      );
      if (!updatedProduct) {
        throw new ServiceError(
          409,
          formatInsufficientError
            ? formatInsufficientError(line)
            : 'Insufficient product inventory',
          { code: 'INSUFFICIENT_STOCK' }
        );
      }
      deducted.push({
        productId: line.productId,
        sku: line.sku || updatedProduct.sku || '',
        productName: line.productName,
        quantity: line.quantity,
        balanceAfter: Math.max(0, updatedProduct.stock),
      });
      if (updatedProduct.stock === 0 && updatedProduct.status === 'active') {
        updatedProduct.status = 'out_of_stock';
        await updatedProduct.save();
      }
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
  const { warehouseId, warehouseName } = await resolveWarehouse(conn, {
    warehouseId: params.warehouseId,
  });
  const StockMovement = getStockMovementModel(conn);
  await StockMovement.insertMany(
    params.deducted.map((entry, idx) => ({
      movementCode: `XK-${params.orderCode.replace(/^DH-/, '')}-${idx + 1}`,
      type: 'export' as const,
      productId: entry.productId,
      productSku: entry.sku,
      productName: entry.productName,
      warehouseId,
      warehouseName,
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
  const Product = getProductModel(conn);
  const StockMovement = getStockMovementModel(conn);
  const updatedProduct = await Product.findByIdAndUpdate(
    params.productId,
    { $inc: { stock: params.quantity } },
    { new: true }
  );
  if (!updatedProduct) return false;

  if (updatedProduct.stock > 0 && updatedProduct.status === 'out_of_stock') {
    updatedProduct.status = 'active';
    await updatedProduct.save();
  }

  const createMovement = StockMovement.create({
    movementCode: params.movementCode,
    type: 'import',
    productId: params.productId,
    productSku: params.sku || updatedProduct.sku || '',
    productName: params.productName,
    warehouseId: params.warehouseId,
    warehouseName: params.warehouseName,
    quantityDelta: params.quantity,
    balanceAfter: Math.max(0, updatedProduct.stock),
    referenceCode: params.referenceCode,
    note: params.note,
    actor: params.actor,
  });

  if (params.swallowMovementError) {
    await createMovement.catch(() => {});
  } else {
    await createMovement;
  }

  const nextBalance = Math.max(0, updatedProduct.stock ?? 0);
  emitRealtimeEvent({
    type: 'stock.updated',
    payload: {
      productId: params.productId,
      sku: params.sku || updatedProduct.sku || '',
      productName: params.productName,
      quantityDelta: params.quantity,
      balanceAfter: nextBalance,
      outOfStock: nextBalance === 0,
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

  const Product = getProductModel(conn);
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

  try {
    let balanceAfter = Math.max(0, quantityDelta);
    if (Types.ObjectId.isValid(data.productId)) {
      if (stockChange === 0) {
        const existingProduct = await Product.findById(data.productId).lean();
        if (existingProduct) {
          balanceAfter = Math.max(0, existingProduct.stock ?? 0);
        }
      } else {
        const filter: Record<string, unknown> = { _id: data.productId };
        if (stockChange < 0) {
          filter.stock = { $gte: Math.abs(stockChange) };
        }
        const updatedProduct = await Product.findOneAndUpdate(
          filter,
          { $inc: { stock: stockChange } },
          { new: true }
        );
        if (!updatedProduct) {
          const exists = await Product.exists({ _id: data.productId });
          if (exists) {
            throw new ServiceError(409, 'Insufficient stock available for this deduction', {
              code: 'INSUFFICIENT_STOCK',
            });
          }
        } else {
          appliedProductId = data.productId;
          balanceAfter = Math.max(0, updatedProduct.stock ?? 0);
          if (balanceAfter === 0 && updatedProduct.status === 'active') {
            updatedProduct.status = 'out_of_stock';
            await updatedProduct.save();
          } else if (balanceAfter > 0 && updatedProduct.status === 'out_of_stock') {
            updatedProduct.status = 'active';
            await updatedProduct.save();
          }
        }
      }
    }

    if (data.type === 'transfer') {
      const baseCode = buildMovementCode('transfer');
      const [outEntry, inEntry] = await StockMovement.insertMany([
        {
          movementCode: `${baseCode}-OUT`,
          type: 'transfer',
          productId: data.productId,
          productSku: data.productSku,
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
          productSku: data.productSku,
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

      await recordAuditLog(conn, {
        user: toAuditActor(data.user),
        module: 'products',
        action: 'Điều chuyển kho',
        summary: `${data.productSku || data.productName} (${data.warehouseName} → ${data.toWarehouseName || data.toWarehouseId}, SL ${data.quantity})`,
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

    const created = await StockMovement.create({
      movementCode: buildMovementCode(data.type),
      type: data.type,
      productId: data.productId,
      productSku: data.productSku,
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

    await recordAuditLog(conn, {
      user: toAuditActor(data.user),
      module: 'products',
      action: 'Phiếu kho',
      summary: `${created.movementCode} · ${data.type} ${data.productSku || data.productName} (${quantityDelta >= 0 ? `+${quantityDelta}` : quantityDelta})`,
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
          sku: data.productSku ?? '',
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
            sku: data.productSku ?? '',
            productName: data.productName,
            balanceAfter: 0,
            referenceCode: data.referenceCode || created.movementCode,
          },
        });
        await pushAdminNotification(conn, {
          title: `Hết hàng tồn kho: ${data.productName}`,
          message: `SKU ${data.productSku || appliedProductId} đã về 0 sau phiếu ${created.movementCode}.`,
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
      await Product.findByIdAndUpdate(appliedProductId, { $inc: { stock: -stockChange } }).catch(
        () => {}
      );
    }
    throw err;
  }
}

export interface CreateStockMovementBatchLineInput {
  productId: string;
  productSku?: string;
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

  const Product = getProductModel(conn);
  const StockMovement = getStockMovementModel(conn);
  const actorLabel = data.actor?.trim() || resolveActorLabel(data.user);
  const voucherCode = buildMovementCode(data.type);
  const refCode = data.referenceCode?.trim() || voucherCode;

  const appliedChanges: Array<{ productId: string; delta: number }> = [];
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

  try {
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

      if (Types.ObjectId.isValid(line.productId)) {
        if (stockChange === 0) {
          const existingProduct = await Product.findById(line.productId).lean();
          if (existingProduct) {
            balanceAfter = Math.max(0, existingProduct.stock ?? 0);
          }
        } else {
          const filter: Record<string, unknown> = { _id: line.productId };
          if (stockChange < 0) {
            filter.stock = { $gte: Math.abs(stockChange) };
          }
          const updatedProduct = await Product.findOneAndUpdate(
            filter,
            { $inc: { stock: stockChange } },
            { new: true }
          );
          if (!updatedProduct) {
            const exists = await Product.exists({ _id: line.productId });
            if (exists) {
              throw new ServiceError(
                409,
                `Không đủ tồn kho cho ${line.productSku || line.productName}`,
                { code: 'INSUFFICIENT_STOCK' }
              );
            }
          } else {
            appliedChanges.push({ productId: line.productId, delta: stockChange });
            balanceAfter = Math.max(0, updatedProduct.stock ?? 0);
            productUpdates.push({ productId: line.productId, stock: balanceAfter });
            if (balanceAfter === 0 && updatedProduct.status === 'active') {
              updatedProduct.status = 'out_of_stock';
              await updatedProduct.save();
            } else if (balanceAfter > 0 && updatedProduct.status === 'out_of_stock') {
              updatedProduct.status = 'active';
              await updatedProduct.save();
            }
            realtimePayloadQueue.push({
              productId: line.productId,
              sku: line.productSku || updatedProduct.sku || '',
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
            productSku: line.productSku ?? '',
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
            productSku: line.productSku ?? '',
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
          productSku: line.productSku ?? '',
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
      const restored = await Product.findByIdAndUpdate(
        applied.productId,
        { $inc: { stock: -applied.delta } },
        { new: true }
      ).catch(() => null);
      if (restored && restored.stock > 0 && restored.status === 'out_of_stock') {
        restored.status = 'active';
        await restored.save().catch(() => {});
      }
    }
    throw err;
  }
}

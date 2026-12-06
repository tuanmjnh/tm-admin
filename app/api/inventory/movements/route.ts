import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getProductModel } from '@/server/models/Product';
import {
  getStockMovementModel,
  serializeStockMovement,
  type StockMovementDoc,
} from '@/server/models/StockMovement';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createStockMovementSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 200,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      quantityDelta: 'quantityDelta',
      balanceAfter: 'balanceAfter',
      movementCode: 'movementCode',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const type = pickAllowedParam(
      searchParams,
      'type',
      new Set(['import', 'export', 'transfer', 'adjust'])
    );
    const warehouseId = pickTrimmedParam(searchParams, 'warehouseId', 64);
    const productId = pickTrimmedParam(searchParams, 'productId', 64);
    if (type) filter.type = type;
    if (warehouseId) filter.warehouseId = warehouseId;
    if (productId) filter.productId = productId;
    applySearchFilter(filter, query.q, [
      'movementCode',
      'productSku',
      'productName',
      'warehouseName',
      'referenceCode',
      'actor',
      'note',
    ]);

    const StockMovement = getStockMovementModel(conn);
    const [docs, total] = await Promise.all([
      StockMovement.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      StockMovement.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeStockMovement(
            d as unknown as StockMovementDoc & { _id: { toString: () => string } }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'inventory.movements.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load stock movements' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'inventory', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createStockMovementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const data = parsed.data;
  if (data.type === 'transfer' && (!data.toWarehouseId || data.toWarehouseId === data.warehouseId)) {
    return NextResponse.json(
      { error: 'Destination warehouse must differ from source' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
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
          : data.quantity; // transfer keeps total system stock unchanged

  const stockChange = data.type === 'transfer' ? 0 : quantityDelta;
  let appliedProductId: string | null = null;

  try {
    let balanceAfter = Math.max(0, quantityDelta);
    if (mongoose.Types.ObjectId.isValid(data.productId)) {
      if (stockChange === 0) {
        const existingProduct = await Product.findById(data.productId).lean();
        if (existingProduct) {
          balanceAfter = Math.max(0, existingProduct.stock ?? 0);
        }
      } else {
        // Atomic conditional update prevents negative stock under concurrent requests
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
            return NextResponse.json(
              { error: 'Insufficient stock available for this deduction' },
              { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
            );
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
          actor: data.actor || auth.user.displayName || 'Hệ thống',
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
          actor: data.actor || auth.user.displayName || 'Hệ thống',
        },
      ]);

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'products',
        action: 'Điều chuyển kho',
        summary: `${data.productSku || data.productName} (${data.warehouseName} → ${data.toWarehouseName || data.toWarehouseId}, SL ${data.quantity})`,
        targetCode: baseCode,
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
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
        },
        { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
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
      actor: data.actor || auth.user.displayName || 'Hệ thống',
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Phiếu kho',
      summary: `${created.movementCode} · ${data.type} ${data.productSku || data.productName} (${quantityDelta >= 0 ? `+${quantityDelta}` : quantityDelta})`,
      targetCode: created.movementCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeStockMovement(
          created as unknown as StockMovementDoc & { _id: { toString: () => string } }
        ),
        balanceAfter,
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    // Roll back atomic stock change if ledger creation fails
    if (appliedProductId && stockChange !== 0) {
      await Product.findByIdAndUpdate(appliedProductId, { $inc: { stock: -stockChange } }).catch(
        () => {}
      );
    }
    logServerEvent('error', 'inventory.movements.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to record stock movement' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

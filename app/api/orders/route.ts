import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel } from '@/server/models/Customer';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
} from '@/server/api/listQuery';
import { createOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IDEMPOTENCY_KEY_RE = /^[a-zA-Z0-9._-]{8,128}$/;

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeOrder(doc: OrderDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    orderCode: doc.orderCode,
    customerName: doc.customerName,
    customerPhone: doc.customerPhone ?? '',
    customerEmail: doc.customerEmail ?? '',
    channel: doc.channel,
    items: doc.items ?? [],
    subtotal: doc.subtotal ?? 0,
    discount: doc.discount ?? 0,
    total: doc.total ?? 0,
    paidAmount:
      typeof doc.paidAmount === 'number'
        ? doc.paidAmount
        : doc.paymentStatus === 'paid'
          ? (doc.total ?? 0)
          : 0,
    paymentStatus: doc.paymentStatus,
    status: doc.status,
    note: doc.note ?? '',
    createdAt: formatDate(doc.createdAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      total: 'total',
      orderCode: 'orderCode',
      status: 'status',
      customerName: 'customerName',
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
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['pending', 'confirmed', 'shipping', 'completed', 'cancelled'])
    );
    const channel = pickAllowedParam(
      searchParams,
      'channel',
      new Set(['pos', 'website', 'wholesale'])
    );
    const paymentStatus = pickAllowedParam(
      searchParams,
      'paymentStatus',
      new Set(['unpaid', 'partial', 'paid', 'refunded'])
    );
    if (status) filter.status = status;
    if (channel) filter.channel = channel;
    if (paymentStatus) filter.paymentStatus = paymentStatus;
    applySearchFilter(filter, query.q, [
      'orderCode',
      'customerName',
      'customerPhone',
      'customerEmail',
      'note',
    ]);

    const Order = getOrderModel(conn);
    const [docs, total] = await Promise.all([
      Order.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Order.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeOrder(d as unknown as OrderDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'orders.list.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load orders' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  const rawIdempotencyKey = req.headers.get('x-idempotency-key')?.trim();

  if (rawIdempotencyKey !== undefined && rawIdempotencyKey !== '' && !IDEMPOTENCY_KEY_RE.test(rawIdempotencyKey)) {
    return NextResponse.json(
      { error: 'Invalid X-Idempotency-Key header format' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
  const idempotencyKey = rawIdempotencyKey || undefined;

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

  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid order payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const Order = getOrderModel(conn);
  const Product = getProductModel(conn);
  const deducted: Array<{
    productId: string;
    sku: string;
    productName: string;
    quantity: number;
    balanceAfter: number;
  }> = [];

  const rollbackStock = async () => {
    for (const prev of deducted) {
      await Product.findByIdAndUpdate(prev.productId, { $inc: { stock: prev.quantity } });
    }
    deducted.length = 0;
  };

  try {
    // Fast-path idempotency replay before touching inventory
    if (idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey }).lean();
      if (existing) {
        return NextResponse.json(
          {
            connected: true,
            replayed: true,
            item: serializeOrder(
              existing as unknown as OrderDoc & { _id: { toString: () => string } }
            ),
          },
          {
            status: 200,
            headers: {
              'Cache-Control': 'no-store', 'X-Idempotency-Replayed': 'true', 'X-Request-Id': requestId,
            },
          }
        );
      }
    }

    // Server-side integer total calculation (never trust client-sent totals)
    const computedItems = parsed.data.items.map((line) => ({
      productId: line.productId,
      sku: line.sku,
      productName: line.productName,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      lineTotal: line.quantity * line.unitPrice,
    }));

    const subtotal = computedItems.reduce((sum, line) => sum + line.lineTotal, 0);
    const discount = Math.min(parsed.data.discount, subtotal);
    const total = Math.max(0, subtotal - discount);

    // Deduct stock atomically for linked MongoDB products
    for (const line of computedItems) {
      if (line.productId && Types.ObjectId.isValid(line.productId)) {
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: line.productId, stock: { $gte: line.quantity } },
          { $inc: { stock: -line.quantity } },
          { new: true }
        );
        if (!updatedProduct) {
          await rollbackStock();
          return NextResponse.json(
            { error: 'Insufficient product inventory' },
            { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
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
    }

    const randomSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const orderCode = `DH-${new Date().getFullYear().toString().slice(-2)}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}-${randomSuffix}`;

    const created = await Order.create({
      orderCode,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      customerEmail: parsed.data.customerEmail,
      channel: parsed.data.channel,
      items: computedItems,
      subtotal,
      discount,
      total,
      paidAmount: parsed.data.paymentStatus === 'paid' ? total : 0,
      paymentStatus: parsed.data.paymentStatus,
      status: parsed.data.status,
      note: parsed.data.note,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    });

    // Write matching stock export ledger entries (best-effort after committed order)
    if (deducted.length > 0) {
      try {
        const Warehouse = getWarehouseModel(conn);
        const StockMovement = getStockMovementModel(conn);
        const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
        const warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
        const warehouseName = defaultWh?.name || 'Kho chính';

        await StockMovement.insertMany(
          deducted.map((entry, idx) => ({
            movementCode: `XK-${orderCode.replace(/^DH-/, '')}-${idx + 1}`,
            type: 'export' as const,
            productId: entry.productId,
            productSku: entry.sku,
            productName: entry.productName,
            warehouseId,
            warehouseName,
            quantityDelta: -entry.quantity,
            balanceAfter: entry.balanceAfter,
            referenceCode: orderCode,
            note: `Xuất bán theo đơn ${orderCode}`,
            actor: 'Hệ thống',
          }))
        );
      } catch (ledgerErr) {
        logServerEvent('warn', 'orders.stock_ledger.sync_failed', requestId, {
          orderCode,
          reason: ledgerErr instanceof Error ? ledgerErr.message : 'unknown',
        });
      }
    }

    // Record matching cashbook income voucher if order is already paid (idempotent by referenceCode)
    if (parsed.data.paymentStatus === 'paid' && total > 0) {
      try {
        const FinanceTx = getFinanceTransactionModel(conn);
        const alreadyRecorded = await FinanceTx.exists({
          type: 'income',
          referenceCode: orderCode,
        });
        if (!alreadyRecorded) {
          await FinanceTx.create({
            txCode: `PT-${orderCode.replace(/^DH-/, '')}`,
            type: 'income',
            category: parsed.data.channel === 'pos' ? 'Doanh thu POS' : 'Doanh thu bán hàng',
            amount: total,
            paymentMethod: parsed.data.channel === 'pos' ? 'cash' : 'bank_transfer',
            referenceCode: orderCode,
            counterparty: parsed.data.customerName,
            status: 'completed',
            note: `Thu tự động từ đơn ${orderCode}`,
            txDate: new Date(),
          });
        }
      } catch (finErr) {
        logServerEvent('warn', 'orders.finance_sync_failed', requestId, {
          orderCode,
          reason: finErr instanceof Error ? finErr.message : 'unknown',
        });
      }
    }

    // Sync matched CRM customer lifetime stats (exact normalized email or phone match)
    const normalizedEmail = parsed.data.customerEmail?.trim().toLowerCase() ?? '';
    const normalizedPhone = parsed.data.customerPhone?.trim() ?? '';
    if (normalizedEmail || normalizedPhone) {
      try {
        const Customer = getCustomerModel(conn);
        const matchConditions: Array<Record<string, string>> = [];
        if (normalizedEmail) matchConditions.push({ email: normalizedEmail });
        if (normalizedPhone) matchConditions.push({ phone: normalizedPhone });
        await Customer.findOneAndUpdate(
          { $or: matchConditions },
          { $inc: { totalOrders: 1, totalSpent: total } }
        );
      } catch (custErr) {
        logServerEvent('warn', 'orders.customer_sync_failed', requestId, {
          orderCode,
          reason: custErr instanceof Error ? custErr.message : 'unknown',
        });
      }
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo đơn hàng',
      summary: `${orderCode} · ${parsed.data.customerName} (${total.toLocaleString('vi-VN')} ₫)`,
      targetCode: orderCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeOrder(
          created.toObject() as unknown as OrderDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    // Always restore deducted stock if order persistence fails
    await rollbackStock();

    // Handle concurrent idempotency race (MongoDB duplicate key E11000)
    const mongoCode = (err as { code?: number })?.code;
    if (mongoCode === 11000 && idempotencyKey) {
      const winner = await Order.findOne({ idempotencyKey }).lean();
      if (winner) {
        return NextResponse.json(
          {
            connected: true,
            replayed: true,
            item: serializeOrder(
              winner as unknown as OrderDoc & { _id: { toString: () => string } }
            ),
          },
          {
            status: 200,
            headers: {
              'Cache-Control': 'no-store', 'X-Idempotency-Replayed': 'true', 'X-Request-Id': requestId,
            },
          }
        );
      }
    }

    logServerEvent('error', 'orders.create.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create order' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

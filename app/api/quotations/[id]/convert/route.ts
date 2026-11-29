import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCustomerModel } from '@/server/models/Customer';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getQuotationModel, serializeQuotation } from '@/server/models/Quotation';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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
    paymentStatus: doc.paymentStatus,
    status: doc.status,
    note: doc.note ?? '',
    createdAt: formatDate(doc.createdAt),
  };
}

/**
 * Atomically converts an eligible Quotation into a confirmed Order.
 * Uses a single atomic claim on quotation.status + unique Order.idempotencyKey
 * and rolls back both quotation status and deducted inventory on any failure.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid quotation ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  const Quotation = getQuotationModel(conn);
  const Order = getOrderModel(conn);
  const Product = getProductModel(conn);

  const existingBeforeClaim = await Quotation.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
  if (!existingBeforeClaim) {
    return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
  }
  if (
    existingBeforeClaim.status === 'converted' ||
    existingBeforeClaim.status === 'rejected' ||
    existingBeforeClaim.status === 'expired'
  ) {
    return NextResponse.json(
      { error: 'Quotation is already converted, rejected, or expired' },
      { status: 409, headers: baseHeaders }
    );
  }
  const previousStatus = existingBeforeClaim.status;

  // Atomic claim prevents concurrent double-conversion
  const claimed = await Quotation.findOneAndUpdate(
    {
      _id: id,
      isDeleted: { $ne: true },
      status: { $nin: ['converted', 'rejected', 'expired'] },
    },
    { $set: { status: 'converted' } },
    { new: true }
  ).lean();

  if (!claimed) {
    return NextResponse.json(
      { error: 'Quotation is already converted or unavailable' },
      { status: 409, headers: baseHeaders }
    );
  }

  const deducted: Array<{
    productId: string;
    sku: string;
    productName: string;
    quantity: number;
    balanceAfter: number;
  }> = [];

  const rollbackAll = async () => {
    for (const prev of deducted) {
      await Product.findByIdAndUpdate(prev.productId, { $inc: { stock: prev.quantity } }).catch(
        () => {}
      );
    }
    deducted.length = 0;
    await Quotation.findByIdAndUpdate(id, {
      $set: { status: previousStatus, convertedOrderId: '', convertedOrderCode: '' },
    }).catch(() => {});
  };

  try {
    const orderItems = (claimed.items ?? []).map((line) => ({
      productId: line.productId ?? '',
      sku: line.sku ?? '',
      productName: line.productName,
      quantity: Math.max(1, line.quantity),
      unitPrice: Math.max(0, line.unitPrice),
      lineTotal: Math.max(1, line.quantity) * Math.max(0, line.unitPrice),
    }));

    if (orderItems.length === 0) {
      await rollbackAll();
      return NextResponse.json(
        { error: 'Quotation has no line items to convert' },
        { status: 400, headers: baseHeaders }
      );
    }

    // Atomically deduct stock for linked products
    for (const line of orderItems) {
      if (line.productId && Types.ObjectId.isValid(line.productId)) {
        const updatedProduct = await Product.findOneAndUpdate(
          { _id: line.productId, stock: { $gte: line.quantity } },
          { $inc: { stock: -line.quantity } },
          { new: true }
        );
        if (!updatedProduct) {
          await rollbackAll();
          return NextResponse.json(
            { error: `Insufficient inventory for ${line.productName}` },
            { status: 409, headers: baseHeaders }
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

    const subtotal = orderItems.reduce((sum, l) => sum + l.lineTotal, 0);
    const discount = Math.min(claimed.discount ?? 0, subtotal);
    const total = Math.max(0, subtotal - discount + (claimed.shippingFee ?? 0));

    const now = new Date();
    const orderCode = `DH-${now.getFullYear().toString().slice(-2)}${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const createdOrder = await Order.create({
      orderCode,
      customerName: claimed.customerName,
      customerPhone: claimed.customerPhone ?? '',
      customerEmail: claimed.customerEmail ?? '',
      channel: 'wholesale',
      items: orderItems,
      subtotal,
      discount,
      total,
      paymentStatus: 'unpaid',
      status: 'confirmed',
      note: [`Chuyển từ báo giá ${claimed.code}`, claimed.customerNote, claimed.adminNote]
        .filter(Boolean)
        .join(' · '),
      idempotencyKey: `quotation-${id}`,
    });

    const updatedQuotation = await Quotation.findByIdAndUpdate(
      id,
      {
        $set: {
          status: 'converted',
          convertedOrderId: createdOrder._id.toString(),
          convertedOrderCode: orderCode,
          convertedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    // Best-effort stock movement ledger
    if (deducted.length > 0) {
      try {
        const Warehouse = getWarehouseModel(conn);
        const StockMovement = getStockMovementModel(conn);
        const targetWh =
          claimed.warehouseId && Types.ObjectId.isValid(claimed.warehouseId)
            ? await Warehouse.findById(claimed.warehouseId).lean()
            : await Warehouse.findOne({ isDefault: true, active: true }).lean();
        const warehouseId = targetWh ? String(targetWh._id) : 'wh-main';
        const warehouseName = targetWh?.name || 'Kho chính';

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
            note: `Xuất bán từ báo giá ${claimed.code} -> đơn ${orderCode}`,
            actor: auth.user.displayName || auth.user.email || 'Hệ thống',
          }))
        );
      } catch (ledgerErr) {
        logServerEvent('warn', 'quotations.convert.stock_ledger_failed', requestId, {
          orderCode,
          reason: ledgerErr instanceof Error ? ledgerErr.message : 'unknown',
        });
      }
    }

    // Best-effort customer lifetime sync
    const normalizedEmail = claimed.customerEmail?.trim().toLowerCase() ?? '';
    const normalizedPhone = claimed.customerPhone?.trim() ?? '';
    if (normalizedEmail || normalizedPhone || claimed.customerId) {
      try {
        const Customer = getCustomerModel(conn);
        const conditions: Array<Record<string, unknown>> = [];
        if (claimed.customerId && Types.ObjectId.isValid(claimed.customerId)) {
          conditions.push({ _id: claimed.customerId });
        }
        if (normalizedEmail) conditions.push({ email: normalizedEmail });
        if (normalizedPhone) conditions.push({ phone: normalizedPhone });
        if (conditions.length > 0) {
          await Customer.findOneAndUpdate(
            { $or: conditions },
            { $inc: { totalOrders: 1, totalSpent: total } }
          );
        }
      } catch {
        // non-blocking
      }
    }

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: 'quotation_converted',
        summary: `Chuyển báo giá ${claimed.code} thành đơn hàng ${orderCode} (${claimed.customerName})`,
        actor: auth.user.displayName || auth.user.email || 'Admin',
        targetCode: orderCode,
        severity: 'info',
      })
      .catch(() => {});

    return NextResponse.json(
      {
        connected: true,
        quotation: serializeQuotation(
          (updatedQuotation ?? claimed) as unknown as Record<string, unknown> & {
            _id: { toString: () => string };
          }
        ),
        order: serializeOrder(
          createdOrder.toObject() as unknown as OrderDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    await rollbackAll();
    logServerEvent('error', 'quotations.convert_failed', requestId, {
      quotationId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to convert quotation to order' },
      { status: 500, headers: baseHeaders }
    );
  }
}

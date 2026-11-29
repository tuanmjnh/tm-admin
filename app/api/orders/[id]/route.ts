import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid order identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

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

  const parsed = updateOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid order update payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const existing = await Order.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    // State-transition invariant: cancelled orders cannot be silently reopened
    if (
      existing.status === 'cancelled' &&
      parsed.data.status !== undefined &&
      parsed.data.status !== 'cancelled'
    ) {
      return NextResponse.json(
        { error: 'Cancelled orders cannot be reopened; create a new order instead' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const isCancelling =
      existing.status !== 'cancelled' && parsed.data.status === 'cancelled';

    const updateDoc: Record<string, unknown> = {};
    if (parsed.data.status !== undefined) updateDoc.status = parsed.data.status;
    if (parsed.data.paymentStatus !== undefined) {
      updateDoc.paymentStatus = parsed.data.paymentStatus;
      if (parsed.data.paymentStatus === 'paid') {
        updateDoc.paidAmount = existing.total ?? 0;
      } else if (parsed.data.paymentStatus === 'unpaid' || parsed.data.paymentStatus === 'refunded') {
        updateDoc.paidAmount = 0;
      }
    }
    if (parsed.data.note !== undefined) updateDoc.note = parsed.data.note;

    const updated = await Order.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    // Restore product inventory & log StockMovement when an order is cancelled
    let restoredItems = 0;
    if (isCancelling && Array.isArray(existing.items) && existing.items.length > 0) {
      const Product = getProductModel(conn);
      const StockMovement = getStockMovementModel(conn);
      const Warehouse = getWarehouseModel(conn);
      const AuditLog = getAuditLogModel(conn);
      const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
      const warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
      const warehouseName = defaultWh?.name || 'Kho chính';

      for (let i = 0; i < existing.items.length; i++) {
        const line = existing.items[i];
        if (!line.productId || !Types.ObjectId.isValid(line.productId) || line.quantity <= 0) {
          continue;
        }
        const restoredProduct = await Product.findByIdAndUpdate(
          line.productId,
          { $inc: { stock: line.quantity } },
          { new: true }
        );
        if (restoredProduct) {
          restoredItems++;
          if (restoredProduct.stock > 0 && restoredProduct.status === 'out_of_stock') {
            restoredProduct.status = 'active';
            await restoredProduct.save();
          }
          await StockMovement.create({
            movementCode: `NK-HUY-${existing.orderCode.replace(/^DH-/, '')}-${i + 1}`,
            type: 'import',
            productId: line.productId,
            productSku: line.sku || restoredProduct.sku || '',
            productName: line.productName,
            warehouseId,
            warehouseName,
            quantityDelta: line.quantity,
            balanceAfter: Math.max(0, restoredProduct.stock),
            referenceCode: existing.orderCode,
            note: `Hoàn kho tự động do hủy đơn ${existing.orderCode}`,
            actor: auth.user?.displayName || 'Hệ thống',
          });
        }
      }

      if (restoredItems > 0) {
        await AuditLog.create({
          module: 'orders',
          action: 'order_cancelled_stock_restored',
          summary: `Hủy đơn ${existing.orderCode} và hoàn kho ${restoredItems} dòng sản phẩm`,
          actor: auth.user?.displayName || 'Hệ thống',
          targetCode: existing.orderCode,
          severity: 'warning',
        });
      }
    }

    const doc = updated as unknown as OrderDoc & { _id: { toString: () => string } };

    // Record matching cashbook income voucher when payment transitions to paid
    const becamePaid =
      existing.paymentStatus !== 'paid' &&
      parsed.data.paymentStatus === 'paid' &&
      doc.status !== 'cancelled' &&
      (doc.total ?? 0) > 0;

    if (becamePaid) {
      try {
        const FinanceTx = getFinanceTransactionModel(conn);
        const previouslyPaid =
          typeof existing.paidAmount === 'number' ? Math.max(0, existing.paidAmount) : 0;
        const remainingDelta = Math.max(0, (doc.total ?? 0) - previouslyPaid);

        if (existing.paymentStatus === 'partial' && remainingDelta > 0) {
          const suffix = String(Date.now()).slice(-4);
          await FinanceTx.create({
            txCode: `PT-${doc.orderCode.replace(/^DH-/, '')}-${suffix}`,
            type: 'income',
            category: doc.channel === 'pos' ? 'Doanh thu POS' : 'Thu công nợ đơn hàng',
            amount: remainingDelta,
            paymentMethod: doc.channel === 'pos' ? 'cash' : 'bank_transfer',
            referenceCode: doc.orderCode,
            counterparty: doc.customerName,
            status: 'completed',
            note: `Tất toán phần còn lại của đơn ${doc.orderCode}`,
            txDate: new Date(),
          });
        } else {
          const alreadyRecorded = await FinanceTx.exists({
            type: 'income',
            referenceCode: doc.orderCode,
          });
          if (!alreadyRecorded) {
            await FinanceTx.create({
              txCode: `PT-${doc.orderCode.replace(/^DH-/, '')}`,
              type: 'income',
              category: doc.channel === 'pos' ? 'Doanh thu POS' : 'Doanh thu bán hàng',
              amount: doc.total,
              paymentMethod: doc.channel === 'pos' ? 'cash' : 'bank_transfer',
              referenceCode: doc.orderCode,
              counterparty: doc.customerName,
              status: 'completed',
              note: `Thu tự động khi xác nhận thanh toán đơn ${doc.orderCode}`,
              txDate: new Date(),
            });
          }
        }
      } catch (finErr) {
        logServerEvent('warn', 'orders.finance_sync_failed', requestId, {
          orderCode: doc.orderCode,
          reason: finErr instanceof Error ? finErr.message : 'unknown',
        });
      }
    }

    return NextResponse.json(
      {
        connected: true,
        stockRestoredCount: restoredItems,
        item: {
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
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'orders.update.failed', requestId, {
      orderId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update order' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'orders', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid order identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const deleted = await Order.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      { connected: true, deletedId: id },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'orders.delete.failed', requestId, {
      orderId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete order' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

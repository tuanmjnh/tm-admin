import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getSupplierModel } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { recordFinancePaymentSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(
    2,
    '0'
  )}/${date.getFullYear()}`;
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = recordFinancePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payment payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const { targetType, targetId, amount, paymentMethod, note } = parsed.data;
  if (!Types.ObjectId.isValid(targetId)) {
    return NextResponse.json({ error: 'Invalid target ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const FinanceTx = getFinanceTransactionModel(conn);
    const suffix = `${String(Date.now()).slice(-5)}${String(Math.floor(10 + Math.random() * 89))}`;

    if (targetType === 'order') {
      const Order = getOrderModel(conn);
      const order = await Order.findById(targetId).lean();
      if (!order) {
        return NextResponse.json({ error: 'Order not found' }, { status: 404, headers });
      }
      if (order.status === 'cancelled') {
        return NextResponse.json({ error: 'Cannot record payment for cancelled order' }, { status: 409, headers });
      }

      const currentPaid =
        typeof order.paidAmount === 'number'
          ? order.paidAmount
          : order.paymentStatus === 'paid'
            ? order.total
            : 0;
      const remaining = Math.max(0, (order.total ?? 0) - currentPaid);

      if (remaining <= 0 || order.paymentStatus === 'paid') {
        return NextResponse.json({ error: 'Order is already fully paid' }, { status: 409, headers });
      }

      // Cap payment amount to exact remaining balance so overpayment is impossible
      const appliedAmount = Math.min(amount, remaining);
      const nextPaidAmount = currentPaid + appliedAmount;
      const nextPaymentStatus = nextPaidAmount >= order.total ? 'paid' : 'partial';

      const updatedOrder = await Order.findByIdAndUpdate(
        targetId,
        { $set: { paidAmount: nextPaidAmount, paymentStatus: nextPaymentStatus } },
        { new: true }
      ).lean();

      const tx = await FinanceTx.create({
        txCode: `PT-${suffix}`,
        type: 'income',
        category: 'Thu công nợ đơn hàng',
        amount: appliedAmount,
        paymentMethod,
        referenceCode: order.orderCode,
        counterparty: order.customerName,
        status: 'completed',
        note: note || `Thanh toán đơn ${order.orderCode} (${nextPaymentStatus === 'paid' ? 'tất toán' : 'từng phần'})`,
        txDate: new Date(),
      });

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'finance',
        action: 'Thu công nợ đơn hàng',
        summary: `${tx.txCode} · ${order.orderCode} (${appliedAmount.toLocaleString('vi-VN')} ₫)`,
        targetCode: tx.txCode,
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          transaction: {
            id: tx._id.toString(),
            txCode: tx.txCode,
            type: tx.type,
            category: tx.category,
            amount: tx.amount,
            paymentMethod: tx.paymentMethod,
            referenceCode: tx.referenceCode,
            counterparty: tx.counterparty,
            status: tx.status,
            note: tx.note,
            txDate: formatDate(tx.txDate),
          },
          order: updatedOrder
            ? {
                id: String(updatedOrder._id),
                orderCode: updatedOrder.orderCode,
                total: updatedOrder.total,
                paidAmount: updatedOrder.paidAmount ?? nextPaidAmount,
                paymentStatus: updatedOrder.paymentStatus,
              }
            : null,
        },
        { status: 201, headers }
      );
    }

    // Supplier payable settlement
    const Supplier = getSupplierModel(conn);
    const supplier = await Supplier.findById(targetId).lean();
    if (!supplier) {
      return NextResponse.json({ error: 'Supplier not found' }, { status: 404, headers });
    }
    const currentDebt = Math.max(0, Number(supplier.debtBalance) || 0);
    if (currentDebt <= 0) {
      return NextResponse.json({ error: 'Supplier has no outstanding debt' }, { status: 409, headers });
    }

    const appliedAmount = Math.min(amount, currentDebt);
    const nextDebt = Math.max(0, currentDebt - appliedAmount);

    const updatedSupplier = await Supplier.findByIdAndUpdate(
      targetId,
      { $set: { debtBalance: nextDebt } },
      { new: true }
    ).lean();

    const tx = await FinanceTx.create({
      txCode: `PC-${suffix}`,
      type: 'expense',
      category: 'Thanh toán công nợ NCC',
      amount: appliedAmount,
      paymentMethod,
      referenceCode: supplier.supplierCode,
      counterparty: supplier.name,
      status: 'completed',
      note: note || `Chi trả công nợ nhà cung cấp ${supplier.name}`,
      txDate: new Date(),
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'finance',
      action: 'Chi công nợ NCC',
      summary: `${tx.txCode} · ${supplier.supplierCode} (${appliedAmount.toLocaleString('vi-VN')} ₫)`,
      targetCode: tx.txCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        transaction: {
          id: tx._id.toString(),
          txCode: tx.txCode,
          type: tx.type,
          category: tx.category,
          amount: tx.amount,
          paymentMethod: tx.paymentMethod,
          referenceCode: tx.referenceCode,
          counterparty: tx.counterparty,
          status: tx.status,
          note: tx.note,
          txDate: formatDate(tx.txDate),
        },
        supplier: updatedSupplier
          ? {
              id: String(updatedSupplier._id),
              supplierCode: updatedSupplier.supplierCode,
              name: updatedSupplier.name,
              debtBalance: updatedSupplier.debtBalance ?? nextDebt,
            }
          : null,
      },
      { status: 201, headers }
    );
  } catch (err) {
    logServerEvent('error', 'finance.payments.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to record payment' }, { status: 500, headers });
  }
}

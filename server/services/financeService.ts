import { Types, type Connection } from 'mongoose';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getAuditLogModel } from '@/server/models/AuditLog';
import {
  getFinanceTransactionModel,
  type FinancePaymentMethod,
  type FinanceTransactionDoc,
} from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getSupplierModel } from '@/server/models/Supplier';
import { logServerEvent } from '@/server/observability/logger';
import {
  ServiceError,
  formatShortDate,
  resolveActorLabel,
  toAuditActor,
  type ServiceActor,
} from '@/server/services/errors';
import { generateNextSequentialCode } from '@/server/services/codeGenerator';
import { roundVnd } from '@/server/models/sharedSchemas';

export function serializeFinanceTx(
  doc: FinanceTransactionDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    txCode: doc.txCode,
    type: doc.type,
    category: doc.category,
    amount: doc.amount ?? 0,
    paymentMethod: doc.paymentMethod,
    referenceCode: doc.referenceCode ?? '',
    counterparty: doc.counterparty ?? '',
    status: doc.status,
    note: doc.note ?? '',
    txDate: formatShortDate(doc.txDate ?? doc.createdAt),
  };
}

export async function recordOrderIncomeVoucher(
  conn: Connection,
  params: {
    orderCode: string;
    channel: string;
    customerName: string;
    amount: number;
    txCode: string;
    category: string;
    note: string;
    paymentMethod?: FinancePaymentMethod;
    dedupeByReference?: boolean;
  }
): Promise<void> {
  const roundedAmount = roundVnd(params.amount);
  if (roundedAmount <= 0) return;
  const FinanceTx = getFinanceTransactionModel(conn);
  if (params.dedupeByReference) {
    const alreadyRecorded = await FinanceTx.exists({
      type: 'income',
      referenceCode: params.orderCode,
    });
    if (alreadyRecorded) return;
  }
  await FinanceTx.create({
    txCode: params.txCode,
    type: 'income',
    category: params.category,
    amount: roundedAmount,
    paymentMethod: params.paymentMethod ?? (params.channel === 'pos' ? 'cash' : 'bank_transfer'),
    referenceCode: params.orderCode,
    counterparty: params.customerName,
    status: 'completed',
    note: params.note,
    txDate: new Date(),
  });
}

export async function recordPurchasePayableAndDebt(
  conn: Connection,
  params: {
    poCode: string;
    supplierId?: string;
    supplierName: string;
    amount: number;
    txCode: string;
    note: string;
    dedupeByReference?: boolean;
  }
): Promise<void> {
  if (params.amount <= 0) return;
  const FinanceTx = getFinanceTransactionModel(conn);
  let shouldCreateVoucher = true;
  if (params.dedupeByReference) {
    const existingVoucher = await FinanceTx.exists({
      type: 'expense',
      referenceCode: params.poCode,
    });
    shouldCreateVoucher = !existingVoucher;
  }

  if (shouldCreateVoucher) {
    await FinanceTx.create({
      txCode: params.txCode,
      type: 'expense',
      category: 'Nhập hàng NCC',
      amount: params.amount,
      paymentMethod: 'bank_transfer',
      referenceCode: params.poCode,
      counterparty: params.supplierName,
      status: 'pending',
      note: params.note,
      txDate: new Date(),
    });
  }

  if (params.supplierId && Types.ObjectId.isValid(params.supplierId)) {
    const Supplier = getSupplierModel(conn);
    await Supplier.findByIdAndUpdate(params.supplierId, {
      $inc: { debtBalance: params.amount },
    });
  }
}

export async function loadDebtReconciliation(conn: Connection) {
  const Order = getOrderModel(conn);
  const Supplier = getSupplierModel(conn);

  const [orders, suppliers] = await Promise.all([
    Order.find({
      status: { $ne: 'cancelled' },
      paymentStatus: { $in: ['unpaid', 'partial'] },
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
    Supplier.find({ debtBalance: { $gt: 0 } }).sort({ debtBalance: -1 }).limit(200).lean(),
  ]);

  const receivables = orders
    .map((o) => {
      const total = Number(o.total) || 0;
      const paidAmount = Number(o.paidAmount) || 0;
      const remaining = Math.max(0, total - paidAmount);
      return {
        id: String(o._id),
        orderCode: o.orderCode,
        customerName: o.customerName,
        customerPhone: o.customerPhone ?? '',
        total,
        paidAmount,
        remaining,
        paymentStatus: o.paymentStatus,
        status: o.status,
        createdAt: formatShortDate(o.createdAt),
      };
    })
    .filter((r) => r.remaining > 0);

  const payables = suppliers.map((s) => ({
    id: String(s._id),
    supplierCode: s.supplierCode,
    name: s.name,
    contactName: s.contactName ?? '',
    phone: s.phone ?? '',
    debtBalance: Math.max(0, Number(s.debtBalance) || 0),
  }));

  const totalReceivables = receivables.reduce((sum, r) => sum + r.remaining, 0);
  const totalPayables = payables.reduce((sum, p) => sum + p.debtBalance, 0);

  return {
    receivables,
    payables,
    summary: {
      totalReceivables,
      totalPayables,
      netPosition: totalReceivables - totalPayables,
      receivableCount: receivables.length,
      payableCount: payables.length,
    },
  };
}

export async function recordDebtSettlement(
  conn: Connection,
  params: {
    targetType: 'order' | 'supplier';
    targetId: string;
    amount: number;
    paymentMethod: FinancePaymentMethod;
    note?: string;
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.targetId)) {
    throw new ServiceError(400, 'Invalid target ID');
  }

  const FinanceTx = getFinanceTransactionModel(conn);

  if (params.targetType === 'order') {
    const Order = getOrderModel(conn);
    const order = await Order.findById(params.targetId).lean();
    if (!order) {
      throw new ServiceError(404, 'Order not found');
    }
    if (order.status === 'cancelled') {
      throw new ServiceError(409, 'Cannot record payment for cancelled order');
    }

    const currentPaid =
      typeof order.paidAmount === 'number'
        ? roundVnd(order.paidAmount)
        : order.paymentStatus === 'paid'
          ? roundVnd(order.total)
          : 0;
    const orderTotal = roundVnd(order.total);
    const remaining = Math.max(0, orderTotal - currentPaid);

    if (remaining <= 0 || order.paymentStatus === 'paid') {
      throw new ServiceError(409, 'Order is already fully paid');
    }

    const appliedAmount = Math.min(roundVnd(params.amount), remaining);
    const nextPaidAmount = currentPaid + appliedAmount;
    const nextPaymentStatus = nextPaidAmount >= orderTotal ? 'paid' : 'partial';

    const updatedOrder = await Order.findByIdAndUpdate(
      params.targetId,
      { $set: { paidAmount: nextPaidAmount, paymentStatus: nextPaymentStatus } },
      { new: true }
    ).lean();

    const txCode = await generateNextSequentialCode(conn, {
      prefix: 'PT-',
      collectionName: 'finance_transactions',
      codeField: 'txCode',
    });

    const tx = await FinanceTx.create({
      txCode,
      type: 'income',
      category: 'Thu công nợ đơn hàng',
      amount: appliedAmount,
      paymentMethod: params.paymentMethod,
      referenceCode: order.orderCode,
      counterparty: order.customerName,
      status: 'completed',
      note:
        params.note ||
        `Thanh toán đơn ${order.orderCode} (${nextPaymentStatus === 'paid' ? 'tất toán' : 'từng phần'})`,
      txDate: new Date(),
    });

    await recordAuditLog(conn, {
      user: toAuditActor(params.user),
      module: 'finance',
      action: 'Thu công nợ đơn hàng',
      summary: `${tx.txCode} · ${order.orderCode} (${appliedAmount.toLocaleString('vi-VN')} ₫)`,
      targetCode: tx.txCode,
      severity: 'info',
      requestId: params.requestId,
    });

    return {
      transaction: serializeFinanceTx(
        tx.toObject() as unknown as FinanceTransactionDoc & { _id: { toString: () => string } }
      ),
      order: updatedOrder
        ? {
            id: String(updatedOrder._id),
            orderCode: updatedOrder.orderCode,
            total: updatedOrder.total,
            paidAmount: updatedOrder.paidAmount ?? nextPaidAmount,
            paymentStatus: updatedOrder.paymentStatus,
          }
        : null,
    };
  }

  const Supplier = getSupplierModel(conn);
  const supplier = await Supplier.findById(params.targetId).lean();
  if (!supplier) {
    throw new ServiceError(404, 'Supplier not found');
  }
  const currentDebt = Math.max(0, Number(supplier.debtBalance) || 0);
  if (currentDebt <= 0) {
    throw new ServiceError(409, 'Supplier has no outstanding debt');
  }

  const appliedAmount = Math.min(roundVnd(params.amount), currentDebt);
  const nextDebt = Math.max(0, currentDebt - appliedAmount);

  const updatedSupplier = await Supplier.findByIdAndUpdate(
    params.targetId,
    { $set: { debtBalance: nextDebt } },
    { new: true }
  ).lean();

  const expenseTxCode = await generateNextSequentialCode(conn, {
    prefix: 'PC-',
    collectionName: 'finance_transactions',
    codeField: 'txCode',
  });

  const tx = await FinanceTx.create({
    txCode: expenseTxCode,
    type: 'expense',
    category: 'Thanh toán công nợ NCC',
    amount: appliedAmount,
    paymentMethod: params.paymentMethod,
    referenceCode: supplier.supplierCode,
    counterparty: supplier.name,
    status: 'completed',
    note: params.note || `Chi trả công nợ nhà cung cấp ${supplier.name}`,
    txDate: new Date(),
  });

  await recordAuditLog(conn, {
    user: toAuditActor(params.user),
    module: 'finance',
    action: 'Chi công nợ NCC',
    summary: `${tx.txCode} · ${supplier.supplierCode} (${appliedAmount.toLocaleString('vi-VN')} ₫)`,
    targetCode: tx.txCode,
    severity: 'info',
    requestId: params.requestId,
  });

  return {
    transaction: serializeFinanceTx(
      tx.toObject() as unknown as FinanceTransactionDoc & { _id: { toString: () => string } }
    ),
    supplier: updatedSupplier
      ? {
          id: String(updatedSupplier._id),
          supplierCode: updatedSupplier.supplierCode,
          name: updatedSupplier.name,
          debtBalance: updatedSupplier.debtBalance ?? nextDebt,
        }
      : null,
  };
}

export async function updateFinanceTransaction(
  conn: Connection,
  params: {
    id: string;
    patch: Record<string, unknown> & { status?: 'pending' | 'completed' | 'cancelled' };
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid transaction ID');
  }

  const FinanceTx = getFinanceTransactionModel(conn);
  const existing = await FinanceTx.findById(params.id).lean();
  if (!existing) {
    throw new ServiceError(404, 'Transaction not found');
  }

  if (existing.status === 'completed' && params.patch.status === 'pending') {
    throw new ServiceError(409, 'Completed vouchers cannot be reverted to pending');
  }

  if (existing.status === 'pending' && params.patch.status === 'completed') {
    const settled = await FinanceTx.findOneAndUpdate(
      { _id: params.id, status: 'pending' },
      { $set: params.patch },
      { new: true, runValidators: true }
    ).lean();

    if (!settled) {
      throw new ServiceError(409, 'Voucher has already been settled');
    }

    const settledDoc = settled as unknown as FinanceTransactionDoc & {
      _id: { toString: () => string };
    };
    const isSupplierPayable =
      settledDoc.type === 'expense' &&
      (settledDoc.amount ?? 0) > 0 &&
      (/^PN-/i.test(settledDoc.referenceCode ?? '') ||
        settledDoc.category === 'Nhập hàng NCC');

    if (isSupplierPayable) {
      try {
        const Supplier = getSupplierModel(conn);
        let supplierId: string | null = null;

        if (/^PN-/i.test(settledDoc.referenceCode ?? '')) {
          const PurchaseOrder = getPurchaseOrderModel(conn);
          const linkedPo = await PurchaseOrder.findOne({
            poCode: settledDoc.referenceCode.toUpperCase(),
          }).lean();
          if (linkedPo?.supplierId && Types.ObjectId.isValid(linkedPo.supplierId)) {
            supplierId = linkedPo.supplierId;
          }
        }

        if (!supplierId && settledDoc.counterparty) {
          const matchedSupplier = await Supplier.findOne({
            name: settledDoc.counterparty,
          }).lean();
          if (matchedSupplier?._id) {
            supplierId = String(matchedSupplier._id);
          }
        }

        if (supplierId && Types.ObjectId.isValid(supplierId)) {
          await Supplier.updateOne(
            { _id: supplierId },
            [
              {
                $set: {
                  debtBalance: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          { $ifNull: ['$debtBalance', 0] },
                          settledDoc.amount,
                        ],
                      },
                    ],
                  },
                },
              },
            ]
          );
        }

        await getAuditLogModel(conn)
          .create({
            module: 'finance',
            action: 'supplier_payable_settled',
            summary: `Thanh toán công nợ NCC (${settledDoc.counterparty || 'NCC'}) · ${settledDoc.txCode} (${settledDoc.amount.toLocaleString('vi-VN')} ₫)`,
            actor: resolveActorLabel(params.user),
            targetCode: settledDoc.referenceCode || settledDoc.txCode,
            severity: 'info',
          })
          .catch(() => {});
      } catch (syncErr) {
        logServerEvent('warn', 'finance.supplier_debt_sync_failed', params.requestId, {
          txCode: settledDoc.txCode,
          reason: syncErr instanceof Error ? syncErr.message : 'unknown',
        });
      }
    }

    return serializeFinanceTx(settledDoc);
  }

  const updated = await FinanceTx.findByIdAndUpdate(
    params.id,
    { $set: params.patch },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) {
    throw new ServiceError(404, 'Transaction not found');
  }
  return serializeFinanceTx(
    updated as unknown as FinanceTransactionDoc & { _id: { toString: () => string } }
  );
}

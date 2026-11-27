import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import {
  getFinanceTransactionModel,
  type FinanceTransactionDoc,
} from '@/server/models/FinanceTransaction';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getSupplierModel } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateFinanceTxSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeTx(doc: FinanceTransactionDoc & { _id: { toString: () => string } }) {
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
    txDate: formatDate(doc.txDate ?? doc.createdAt),
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'finance', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid transaction ID' },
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

  const parsed = updateFinanceTxSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid transaction payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const FinanceTx = getFinanceTransactionModel(conn);
    const existing = await FinanceTx.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Transaction not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    // Prevent reverting already-settled vouchers back to pending (protects ledger & supplier debt consistency)
    if (existing.status === 'completed' && parsed.data.status === 'pending') {
      return NextResponse.json(
        { error: 'Completed vouchers cannot be reverted to pending' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    // Atomic settlement transition: pending -> completed executes supplier debt sync at most once
    if (existing.status === 'pending' && parsed.data.status === 'completed') {
      const settled = await FinanceTx.findOneAndUpdate(
        { _id: id, status: 'pending' },
        { $set: parsed.data },
        { new: true, runValidators: true }
      ).lean();

      if (!settled) {
        return NextResponse.json(
          { error: 'Voucher has already been settled' },
          { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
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
              actor: auth.user?.displayName || 'Hệ thống',
              targetCode: settledDoc.referenceCode || settledDoc.txCode,
              severity: 'info',
            })
            .catch(() => {});
        } catch (syncErr) {
          logServerEvent('warn', 'finance.supplier_debt_sync_failed', requestId, {
            txCode: settledDoc.txCode,
            reason: syncErr instanceof Error ? syncErr.message : 'unknown',
          });
        }
      }

      return NextResponse.json(
        {
          connected: true,
          item: serializeTx(settledDoc),
        },
        { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const updated = await FinanceTx.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Transaction not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      {
        connected: true,
        item: serializeTx(
          updated as unknown as FinanceTransactionDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'finance.update_failed', requestId, {
      txId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update transaction' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'finance', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid transaction ID' },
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
    const FinanceTx = getFinanceTransactionModel(conn);
    const deleted = await FinanceTx.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Transaction not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      { connected: true, deleted: true },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'finance.delete_failed', requestId, {
      txId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete transaction' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import {
  computeNetSalary,
  getPayrollModel,
  serializePayroll,
  type PayrollDoc,
} from '@/server/models/Payroll';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updatePayrollSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid payroll ID' }, { status: 400, headers });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updatePayrollSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid payroll update payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Payroll = getPayrollModel(conn);
    const existing = await Payroll.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Payroll record not found' }, { status: 404, headers });
    }

    if (existing.status === 'paid') {
      return NextResponse.json(
        { error: 'Paid payroll cannot be modified' },
        { status: 409, headers }
      );
    }

    const nextStatus = parsed.data.status ?? existing.status;

    // Locked payroll can only transition to paid or back to draft; numeric edits only in draft
    const numericEditRequested =
      parsed.data.actualWorkDays !== undefined ||
      parsed.data.standardWorkDays !== undefined ||
      parsed.data.allowancesTotal !== undefined ||
      parsed.data.bonus !== undefined ||
      parsed.data.deduction !== undefined;

    if (existing.status === 'locked' && numericEditRequested) {
      return NextResponse.json(
        { error: 'Unlock payroll before modifying salary figures' },
        { status: 409, headers }
      );
    }

    const actualWorkDays = parsed.data.actualWorkDays ?? existing.actualWorkDays;
    const standardWorkDays = parsed.data.standardWorkDays ?? existing.standardWorkDays;
    const allowancesTotal = parsed.data.allowancesTotal ?? existing.allowancesTotal;
    const bonus = parsed.data.bonus ?? existing.bonus;
    const deduction = parsed.data.deduction ?? existing.deduction;
    const netSalary = computeNetSalary({
      baseSalary: existing.baseSalary,
      standardWorkDays,
      actualWorkDays,
      allowancesTotal,
      bonus,
      deduction,
    });

    const updateSet: Record<string, unknown> = {
      actualWorkDays,
      standardWorkDays,
      allowancesTotal,
      bonus,
      deduction,
      netSalary,
      status: nextStatus,
    };
    if (parsed.data.note !== undefined) updateSet.note = parsed.data.note;

    let createdFinanceTx: Record<string, unknown> | null = null;

    if (nextStatus === 'paid') {
      updateSet.paidAt = new Date();
      // Atomically claim paid state & create Finance expense voucher idempotently
      const FinanceTx = getFinanceTransactionModel(conn);
      const existingTx = await FinanceTx.findOne({
        type: 'expense',
        referenceCode: existing.code,
      }).lean();

      if (existingTx) {
        updateSet.financeTxId = String(existingTx._id);
        updateSet.financeTxCode = existingTx.txCode;
      } else if (netSalary > 0) {
        const suffix = `${String(Date.now()).slice(-5)}${String(Math.floor(10 + Math.random() * 89))}`;
        const tx = await FinanceTx.create({
          txCode: `PC-LG-${suffix}`,
          type: 'expense',
          category: 'Chi lương nhân sự',
          amount: netSalary,
          paymentMethod: parsed.data.paymentMethod ?? 'bank_transfer',
          referenceCode: existing.code,
          counterparty: existing.staffName,
          status: 'completed',
          note: `Thanh toán lương tháng ${String(existing.month).padStart(2, '0')}/${existing.year} (${existing.code})`,
          txDate: new Date(),
        });
        updateSet.financeTxId = tx._id.toString();
        updateSet.financeTxCode = tx.txCode;
        const d = new Date(tx.txDate);
        createdFinanceTx = {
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
          txDate: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
            2,
            '0'
          )}/${d.getFullYear()}`,
        };
      }
    }

    const updated = await Payroll.findOneAndUpdate(
      { _id: id, status: { $ne: 'paid' } },
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Payroll already paid or not found' },
        { status: 409, headers }
      );
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'finance',
      action: 'Cập nhật bảng lương',
      summary: `${updated.staffCode ?? id} (${updated.status})`,
      targetCode: updated.staffCode ?? id,
      severity: updated.status === 'paid' ? 'warning' : 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializePayroll(
          updated as unknown as PayrollDoc & { _id: { toString: () => string } }
        ),
        financeTransaction: createdFinanceTx,
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'hr.payrolls.update_failed', requestId, {
      payrollId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update payroll record' }, { status: 500, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'staff', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid payroll ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database not configured' }, { status: 503, headers });
  }

  try {
    const Payroll = getPayrollModel(conn);
    const existing = await Payroll.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Payroll record not found' }, { status: 404, headers });
    }
    if (existing.status !== 'draft') {
      return NextResponse.json(
        { error: 'Only draft payroll records can be deleted' },
        { status: 409, headers }
      );
    }

    await Payroll.findByIdAndDelete(id);
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'finance',
      action: 'Xóa bảng lương nháp',
      summary: `${existing.staffCode ?? id}`,
      targetCode: existing.staffCode ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'hr.payrolls.delete_failed', requestId, {
      payrollId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete payroll record' }, { status: 500, headers });
  }
}

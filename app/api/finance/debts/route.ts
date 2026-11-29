import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getOrderModel } from '@/server/models/Order';
import { getSupplierModel } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(
    2,
    '0'
  )}/${date.getFullYear()}`;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        receivables: [],
        payables: [],
        summary: {
          totalReceivables: 0,
          totalPayables: 0,
          netPosition: 0,
          receivableCount: 0,
          payableCount: 0,
        },
      },
      { status: 200, headers }
    );
  }

  try {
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
          createdAt: formatDate(o.createdAt),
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

    return NextResponse.json(
      {
        connected: true,
        receivables,
        payables,
        summary: {
          totalReceivables,
          totalPayables,
          netPosition: totalReceivables - totalPayables,
          receivableCount: receivables.length,
          payableCount: payables.length,
        },
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'finance.debts.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load debt reconciliation data' }, { status: 500, headers });
  }
}

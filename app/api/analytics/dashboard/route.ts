import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getShipmentModel } from '@/server/models/Shipment';
import { getSupplierModel } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayLabel(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        series7d: [],
        series30d: [],
        summary: {
          revenue7d: 0,
          revenue30d: 0,
          orders7d: 0,
          orders30d: 0,
          income30d: 0,
          expense30d: 0,
          netCashflow30d: 0,
          receivablesTotal: 0,
          payablesTotal: 0,
          activeShipments: 0,
        },
      },
      { status: 200, headers }
    );
  }

  try {
    const Order = getOrderModel(conn);
    const FinanceTx = getFinanceTransactionModel(conn);
    const Supplier = getSupplierModel(conn);
    const Shipment = getShipmentModel(conn);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start30d = new Date(startOfToday);
    start30d.setDate(start30d.getDate() - 29);

    const [recentOrders, unpaidOrders, recentTxs, suppliers, activeShipments] = await Promise.all([
      Order.find({ createdAt: { $gte: start30d }, status: { $ne: 'cancelled' } })
        .select({ total: 1, createdAt: 1 })
        .lean(),
      Order.find({
        status: { $ne: 'cancelled' },
        paymentStatus: { $in: ['unpaid', 'partial'] },
      })
        .select({ total: 1, paidAmount: 1 })
        .lean(),
      FinanceTx.find({ txDate: { $gte: start30d }, status: 'completed' })
        .select({ type: 1, amount: 1 })
        .lean(),
      Supplier.find({ debtBalance: { $gt: 0 } }).select({ debtBalance: 1 }).lean(),
      Shipment.countDocuments({
        status: { $in: ['ready_to_pick', 'picking', 'picked', 'delivering', 'returning'] },
      }),
    ]);

    const dayBuckets = new Map<string, { revenue: number; orders: number }>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(start30d);
      d.setDate(start30d.getDate() + i);
      dayBuckets.set(formatDayKey(d), { revenue: 0, orders: 0 });
    }

    for (const o of recentOrders) {
      const key = formatDayKey(new Date(o.createdAt));
      const bucket = dayBuckets.get(key);
      if (bucket) {
        bucket.revenue += Number(o.total) || 0;
        bucket.orders += 1;
      }
    }

    // 7-day daily series (in millions VND for chart readability + exact revenue)
    const series7d: Array<{ label: string; revenue: number; revenueMillions: number; orders: number }> = [];
    let revenue7d = 0;
    let orders7d = 0;
    for (let i = 23; i < 30; i++) {
      const d = new Date(start30d);
      d.setDate(start30d.getDate() + i);
      const b = dayBuckets.get(formatDayKey(d)) ?? { revenue: 0, orders: 0 };
      revenue7d += b.revenue;
      orders7d += b.orders;
      series7d.push({
        label: formatDayLabel(d),
        revenue: b.revenue,
        revenueMillions: Number((b.revenue / 1_000_000).toFixed(2)),
        orders: b.orders,
      });
    }

    // 30-day grouped into 6 x 5-day intervals
    const series30d: Array<{ label: string; revenue: number; revenueMillions: number; orders: number }> = [];
    let revenue30d = 0;
    let orders30d = 0;
    for (let chunk = 0; chunk < 6; chunk++) {
      let chunkRev = 0;
      let chunkOrd = 0;
      const chunkStart = new Date(start30d);
      chunkStart.setDate(start30d.getDate() + chunk * 5);
      const chunkEnd = new Date(start30d);
      chunkEnd.setDate(start30d.getDate() + chunk * 5 + 4);
      for (let offset = 0; offset < 5; offset++) {
        const d = new Date(start30d);
        d.setDate(start30d.getDate() + chunk * 5 + offset);
        const b = dayBuckets.get(formatDayKey(d)) ?? { revenue: 0, orders: 0 };
        chunkRev += b.revenue;
        chunkOrd += b.orders;
      }
      revenue30d += chunkRev;
      orders30d += chunkOrd;
      series30d.push({
        label: `${formatDayLabel(chunkStart)}-${formatDayLabel(chunkEnd)}`,
        revenue: chunkRev,
        revenueMillions: Number((chunkRev / 1_000_000).toFixed(2)),
        orders: chunkOrd,
      });
    }

    let income30d = 0;
    let expense30d = 0;
    for (const tx of recentTxs) {
      const amt = Number(tx.amount) || 0;
      if (tx.type === 'income') income30d += amt;
      else expense30d += amt;
    }

    const receivablesTotal = unpaidOrders.reduce((sum, o) => {
      const total = Number(o.total) || 0;
      const paid = Number(o.paidAmount) || 0;
      return sum + Math.max(0, total - paid);
    }, 0);

    const payablesTotal = suppliers.reduce((sum, s) => sum + Math.max(0, Number(s.debtBalance) || 0), 0);

    return NextResponse.json(
      {
        connected: true,
        series7d,
        series30d,
        summary: {
          revenue7d,
          revenue30d,
          orders7d,
          orders30d,
          income30d,
          expense30d,
          netCashflow30d: income30d - expense30d,
          receivablesTotal,
          payablesTotal,
          activeShipments,
        },
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'analytics.dashboard.failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to aggregate dashboard analytics' }, { status: 500, headers });
  }
}

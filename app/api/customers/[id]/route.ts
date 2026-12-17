import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCustomerModel, type CustomerDoc } from '@/server/models/Customer';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { getQuotationModel, serializeQuotation } from '@/server/models/Quotation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  derivePrimaryAddressText,
  serializeCustomer,
} from '@/server/services/customerSerialization';
import { serializeOrder } from '@/server/services/orderService';
import { updateCustomerSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid customer ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Customer = getCustomerModel(conn);
    const doc = await Customer.findById(id).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404, headers });
    }

    const serialized = serializeCustomer(
      doc as unknown as CustomerDoc & { _id: { toString: () => string } }
    );

    const Order = getOrderModel(conn);
    const Quotation = getQuotationModel(conn);

    const orderMatchConditions: Array<Record<string, unknown>> = [{ customerId: id }];
    if (serialized.phone) orderMatchConditions.push({ customerPhone: serialized.phone });
    if (serialized.email) orderMatchConditions.push({ customerEmail: serialized.email });

    const quotationMatchConditions: Array<Record<string, unknown>> = [{ customerId: id }];
    if (serialized.phone) quotationMatchConditions.push({ customerPhone: serialized.phone });
    if (serialized.email) quotationMatchConditions.push({ customerEmail: serialized.email });

    const [orderDocs, quotationDocs, orderAgg, totalQuotationsCount, convertedQuotationsCount] =
      await Promise.all([
        Order.find({ $or: orderMatchConditions }).sort({ createdAt: -1 }).limit(20).lean(),
        Quotation.find({
          isDeleted: { $ne: true },
          $or: quotationMatchConditions,
        })
          .sort({ createdAt: -1 })
          .limit(20)
          .lean(),
        Order.aggregate([
          { $match: { $or: orderMatchConditions } },
          {
            $group: {
              _id: null,
              totalOrdersCount: { $sum: 1 },
              activeOrdersCount: {
                $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, 1, 0] },
              },
              cancelledOrdersCount: {
                $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] },
              },
              totalSpent: {
                $sum: {
                  $cond: [{ $ne: ['$status', 'cancelled'] }, { $ifNull: ['$total', 0] }, 0],
                },
              },
              paidTotal: {
                $sum: {
                  $cond: [
                    { $ne: ['$status', 'cancelled'] },
                    {
                      $cond: [
                        { $eq: ['$paymentStatus', 'paid'] },
                        { $ifNull: ['$total', 0] },
                        { $ifNull: ['$paidAmount', 0] },
                      ],
                    },
                    0,
                  ],
                },
              },
              unpaidOrdersCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $ne: ['$status', 'cancelled'] },
                        { $in: ['$paymentStatus', ['unpaid', 'partial']] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              lastOrderAt: { $max: '$createdAt' },
            },
          },
        ]),
        Quotation.countDocuments({
          isDeleted: { $ne: true },
          $or: quotationMatchConditions,
        }),
        Quotation.countDocuments({
          isDeleted: { $ne: true },
          status: 'converted',
          $or: quotationMatchConditions,
        }),
      ]);

    const aggRow = (orderAgg[0] ?? {}) as Record<string, unknown>;
    const activeOrdersCount = Number(aggRow.activeOrdersCount ?? 0) || 0;
    const totalSpentAgg = Math.max(0, Number(aggRow.totalSpent ?? 0) || 0);
    const paidTotal = Math.min(totalSpentAgg, Math.max(0, Number(aggRow.paidTotal ?? 0) || 0));
    const unpaidTotal = Math.max(0, totalSpentAgg - paidTotal);
    const lastOrderAtRaw = aggRow.lastOrderAt;
    const lastOrderAt =
      lastOrderAtRaw instanceof Date
        ? lastOrderAtRaw.toISOString()
        : typeof lastOrderAtRaw === 'string'
          ? lastOrderAtRaw
          : null;

    const recentOrders = orderDocs.map((o) =>
      serializeOrder(o as unknown as OrderDoc & { _id: { toString: () => string } })
    );
    const recentQuotations = quotationDocs.map((q) =>
      serializeQuotation(q as unknown as Record<string, unknown> & { _id: { toString: () => string } })
    );

    return NextResponse.json(
      {
        connected: true,
        item: serialized,
        recentOrders,
        recentQuotations,
        summary: {
          ordersCount: activeOrdersCount,
          cancelledOrdersCount: Number(aggRow.cancelledOrdersCount ?? 0) || 0,
          totalSpent: totalSpentAgg,
          paidTotal,
          unpaidTotal,
          unpaidOrdersCount: Number(aggRow.unpaidOrdersCount ?? 0) || 0,
          avgOrderValue: activeOrdersCount > 0 ? Math.round(totalSpentAgg / activeOrdersCount) : 0,
          quotationsCount: totalQuotationsCount,
          convertedQuotationsCount,
          lastOrderAt,
        },
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'customers.get_one_failed', requestId, {
      customerId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load customer' }, { status: 500, headers });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid customer ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = updateCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid customer payload' }, { status: 400, headers });
  }

  try {
    const Customer = getCustomerModel(conn);
    const updatePayload: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.addresses !== undefined) {
      updatePayload.address = derivePrimaryAddressText(
        parsed.data.addresses,
        parsed.data.address
      );
    }

    const updated = await Customer.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404, headers });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Cập nhật khách hàng',
      summary: `${updated.customerCode ?? id} · ${updated.name}`,
      targetCode: updated.customerCode ?? id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeCustomer(
          updated as unknown as CustomerDoc & { _id: { toString: () => string } }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'customers.update_failed', requestId, {
      customerId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to update customer' }, { status: 500, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid customer ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const Customer = getCustomerModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Customer.findByIdAndDelete(id).lean()
      : await Customer.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Customer not found' }, { status: 404, headers });
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: permanent ? 'Xóa vĩnh viễn khách hàng' : 'Chuyển khách hàng vào thùng rác',
      summary: `${deleted.customerCode ?? id} · ${deleted.name ?? id}`,
      targetCode: deleted.customerCode ?? id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'customers.delete_failed', requestId, {
      customerId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete customer' }, { status: 500, headers });
  }
}

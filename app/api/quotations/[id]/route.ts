import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getProductModel } from '@/server/models/Product';
import { getQuotationModel, serializeQuotation } from '@/server/models/Quotation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateQuotationSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseValidUntil(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid quotation ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateQuotationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid quotation payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Quotation = getQuotationModel(conn);
    const existing = await Quotation.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
    }
    if (existing.status === 'converted') {
      return NextResponse.json(
        { error: 'Converted quotations cannot be modified' },
        { status: 409, headers: baseHeaders }
      );
    }

    const updateSet: Record<string, unknown> = {};
    const data = parsed.data;

    if (data.title !== undefined) updateSet.title = data.title;
    if (data.customerId !== undefined) updateSet.customerId = data.customerId;
    if (data.customerName !== undefined) updateSet.customerName = data.customerName;
    if (data.customerPhone !== undefined) updateSet.customerPhone = data.customerPhone;
    if (data.customerEmail !== undefined) updateSet.customerEmail = data.customerEmail.toLowerCase();
    if (data.hubUserId !== undefined) updateSet.hubUserId = data.hubUserId;
    if (data.status !== undefined) updateSet.status = data.status;
    if (data.validUntil !== undefined) updateSet.validUntil = parseValidUntil(data.validUntil);
    if (data.warehouseId !== undefined) updateSet.warehouseId = data.warehouseId;
    if (data.customerNote !== undefined) {
      updateSet.customerNote = data.customerNote;
    } else if (data.note !== undefined) {
      updateSet.customerNote = data.note;
    }
    if (data.adminNote !== undefined) updateSet.adminNote = data.adminNote;
    if (data.internalNote !== undefined) updateSet.internalNote = data.internalNote;

    const shouldRecomputeTotals =
      data.items !== undefined || data.discount !== undefined || data.shippingFee !== undefined;

    if (shouldRecomputeTotals) {
      let computedItems = existing.items ?? [];
      if (data.items !== undefined) {
        const Product = getProductModel(conn);
        const productIds = Array.from(
          new Set(
            data.items
              .map((it) => it.productId)
              .filter((pid) => Boolean(pid && Types.ObjectId.isValid(pid)))
          )
        );
        const productMap = new Map<string, { costPrice: number; uom: string; thumbnail: string; sku: string }>();
        if (productIds.length > 0) {
          const products = await Product.find({ _id: { $in: productIds } })
            .select('costPrice uom thumbnail sku')
            .lean();
          for (const p of products) {
            productMap.set(String(p._id), {
              costPrice: Number(p.costPrice ?? 0) || 0,
              uom: String(p.uom ?? ''),
              thumbnail: String(p.thumbnail ?? ''),
              sku: String(p.sku ?? ''),
            });
          }
        }
        computedItems = data.items.map((line) => {
          const catalog = line.productId ? productMap.get(line.productId) : undefined;
          const costPrice = line.costPrice > 0 ? line.costPrice : (catalog?.costPrice ?? 0);
          return {
            productId: line.productId,
            sku: line.sku || catalog?.sku || '',
            productName: line.productName,
            uom: line.uom || catalog?.uom || '',
            thumbnail: line.thumbnail || catalog?.thumbnail || '',
            costPrice,
            unitPrice: line.unitPrice,
            quantity: line.quantity,
            lineTotal: line.quantity * line.unitPrice,
            note: line.note,
          };
        });
        updateSet.items = computedItems;
      }

      const subtotal = computedItems.reduce((sum, item) => sum + item.lineTotal, 0);
      const rawDiscount = data.discount !== undefined ? data.discount : (existing.discount ?? 0);
      const discount = Math.min(rawDiscount, subtotal);
      const shippingFee = data.shippingFee !== undefined ? data.shippingFee : (existing.shippingFee ?? 0);
      const total = Math.max(0, subtotal - discount + shippingFee);
      const estimatedCost = computedItems.reduce(
        (sum, item) => sum + (item.costPrice ?? 0) * item.quantity,
        0
      );
      updateSet.subtotal = subtotal;
      updateSet.discount = discount;
      updateSet.shippingFee = shippingFee;
      updateSet.total = total;
      updateSet.estimatedCost = estimatedCost;
      updateSet.estimatedProfit = total - estimatedCost;
      updateSet.version = (existing.version ?? 1) + 1;
    }

    const updated = await Quotation.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
    }

    return NextResponse.json(
      {
        connected: true,
        item: serializeQuotation(
          updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'quotations.update_failed', requestId, {
      quotationId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update quotation' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'delete', requestId);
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

  try {
    const Quotation = getQuotationModel(conn);
    const existing = await Quotation.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
    }
    if (existing.status === 'converted') {
      return NextResponse.json(
        { error: 'Converted quotations cannot be deleted' },
        { status: 409, headers: baseHeaders }
      );
    }

    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    if (permanent) {
      await Quotation.findByIdAndDelete(id);
    } else {
      await Quotation.findByIdAndUpdate(id, {
        $set: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: auth.user.displayName || auth.user.email || '',
        },
      });
    }

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: permanent ? 'quotation_deleted' : 'quotation_trashed',
        summary: `${permanent ? 'Xóa vĩnh viễn' : 'Chuyển thùng rác'} báo giá ${existing.code} (${existing.customerName})`,
        actor: auth.user.displayName || auth.user.email || 'Admin',
        targetCode: existing.code,
        severity: 'warning',
      })
      .catch(() => {});

    return NextResponse.json({ connected: true, deleted: true, softDeleted: !permanent }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'quotations.delete_failed', requestId, {
      quotationId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete quotation' },
      { status: 500, headers: baseHeaders }
    );
  }
}

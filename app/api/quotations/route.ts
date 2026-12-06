import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getProductModel } from '@/server/models/Product';
import {
  getQuotationModel,
  serializeQuotation,
} from '@/server/models/Quotation';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createQuotationSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseValidUntil(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      total: 'total',
      quoteCode: 'quoteCode',
      status: 'status',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'])
    );
    const channel = pickAllowedParam(searchParams, 'channel', new Set(['admin', 'portal']));
    const customerId = pickTrimmedParam(searchParams, 'customerId', 64);
    if (status) filter.status = status;
    if (channel) filter.channel = channel;
    if (customerId) filter.customerId = customerId;
    applySearchFilter(filter, query.q, [
      'quoteCode',
      'customerName',
      'customerPhone',
      'customerEmail',
      'customerNote',
    ]);

    const Quotation = getQuotationModel(conn);
    const [docs, total] = await Promise.all([
      Quotation.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Quotation.countDocuments(filter),
    ]);

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((doc) =>
          serializeQuotation(
            doc as unknown as Record<string, unknown> & { _id: { toString: () => string } }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'quotations.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load quotations' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'orders', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createQuotationSchema.safeParse(body);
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
    const Product = getProductModel(conn);

    // Enrich costPrice / uom / thumbnail from Product catalog when linked and costPrice not provided
    const productIds = Array.from(
      new Set(
        parsed.data.items
          .map((it) => it.productId)
          .filter((id) => Boolean(id && Types.ObjectId.isValid(id)))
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

    const computedItems = parsed.data.items.map((line) => {
      const catalog = line.productId ? productMap.get(line.productId) : undefined;
      const costPrice = line.costPrice > 0 ? line.costPrice : (catalog?.costPrice ?? 0);
      const lineTotal = line.quantity * line.unitPrice;
      return {
        productId: line.productId,
        sku: line.sku || catalog?.sku || '',
        productName: line.productName,
        uom: line.uom || catalog?.uom || '',
        thumbnail: line.thumbnail || catalog?.thumbnail || '',
        costPrice,
        unitPrice: line.unitPrice,
        quantity: line.quantity,
        lineTotal,
        note: line.note,
      };
    });

    const subtotal = computedItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const discount = Math.min(parsed.data.discount, subtotal);
    const shippingFee = parsed.data.shippingFee;
    const total = Math.max(0, subtotal - discount + shippingFee);
    const estimatedCost = computedItems.reduce(
      (sum, item) => sum + item.costPrice * item.quantity,
      0
    );
    const estimatedProfit = total - estimatedCost;

    const now = new Date();
    const code = `BG-${now.getFullYear().toString().slice(-2)}${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const created = await Quotation.create({
      code,
      title: parsed.data.title,
      version: 1,
      customerId: parsed.data.customerId,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      customerEmail: parsed.data.customerEmail.toLowerCase(),
      hubUserId: parsed.data.hubUserId,
      channel: parsed.data.channel,
      status: parsed.data.status,
      validUntil: parseValidUntil(parsed.data.validUntil),
      warehouseId: parsed.data.warehouseId,
      items: computedItems,
      subtotal,
      discount,
      shippingFee,
      total,
      estimatedCost,
      estimatedProfit,
      customerNote: parsed.data.customerNote || parsed.data.note,
      adminNote: parsed.data.adminNote,
      internalNote: parsed.data.internalNote,
      createdBy: auth.user.displayName || auth.user.email || 'Admin',
      isDeleted: false,
    });

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: 'quotation_created',
        summary: `Tạo báo giá ${code} cho ${parsed.data.customerName} (${computedItems.length} dòng · ${total.toLocaleString('vi-VN')}đ)`,
        actor: auth.user.displayName || auth.user.email || 'Admin',
        targetCode: code,
        severity: 'info',
      })
      .catch(() => {});

    return NextResponse.json(
      {
        connected: true,
        item: serializeQuotation(
          created.toObject() as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate quotation code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'quotations.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create quotation' },
      { status: 500, headers: baseHeaders }
    );
  }
}

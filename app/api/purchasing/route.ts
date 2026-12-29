import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import {
  getPurchaseOrderModel,
  type PurchaseOrderDoc,
} from '@/server/models/PurchaseOrder';
import { getSupplierModel } from '@/server/models/Supplier';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { requirePurchasingEnabled } from '@/server/auth/inventoryGuard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { handleServiceRouteError } from '@/server/api/serviceError';
import {
  createPurchaseOrder,
  serializePurchaseOrder,
} from '@/server/services/purchasingService';
import { createPurchaseOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      total: 'total',
      poCode: 'poCode',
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

  const poGuard = await requirePurchasingEnabled(conn, baseHeaders);
  if (!poGuard.ok) return poGuard.response;

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['draft', 'ordered', 'partial', 'received', 'cancelled'])
    );
    const supplierId = pickTrimmedParam(searchParams, 'supplierId', 64);
    const warehouseId = pickTrimmedParam(searchParams, 'warehouseId', 64);
    const linkedOrderId = pickTrimmedParam(searchParams, 'linkedOrderId', 64);
    if (status) filter.status = status;
    if (supplierId) filter.supplierId = supplierId;
    if (warehouseId) filter.warehouseId = warehouseId;
    if (linkedOrderId) filter.linkedOrderId = linkedOrderId;
    applySearchFilter(filter, query.q, [
      'poCode',
      'supplierName',
      'warehouseName',
      'linkedOrderCode',
      'packageCode',
      'note',
    ]);

    const PurchaseOrder = getPurchaseOrderModel(conn);
    const Supplier = getSupplierModel(conn);
    const [docs, total] = await Promise.all([
      PurchaseOrder.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      PurchaseOrder.countDocuments(filter),
    ]);

    const supplierObjectIds = Array.from(
      new Set(
        docs
          .map((d) => {
            const raw = d as unknown as Record<string, unknown>;
            return raw.supplierId ? String(raw.supplierId) : '';
          })
          .filter((id) => Types.ObjectId.isValid(id))
      )
    );

    const supplierNameById = new Map<string, string>();
    if (supplierObjectIds.length > 0) {
      const supplierDocs = await Supplier.find({ _id: { $in: supplierObjectIds } })
        .select('name title companyName')
        .lean();
      for (const s of supplierDocs) {
        const sRaw = s as unknown as Record<string, unknown>;
        const sName = extractLocalizedString(sRaw.name ?? sRaw.title ?? sRaw.companyName);
        if (sName) supplierNameById.set(String(s._id), sName);
      }
    }

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializePurchaseOrder(
            d as unknown as PurchaseOrderDoc & { _id: { toString: () => string } },
            supplierNameById
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load purchase orders' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createPurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid purchase order payload' },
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

  const poGuard = await requirePurchasingEnabled(conn, baseHeaders);
  if (!poGuard.ok) return poGuard.response;

  try {
    const item = await createPurchaseOrder(conn, {
      ...parsed.data,
      user: auth.user,
      requestId,
    });
    return NextResponse.json({ connected: true, item }, { status: 201, headers: baseHeaders });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'purchasing.post_failed',
      fallbackMessage: 'Unable to create purchase order',
      headers: baseHeaders,
    });
  }
}

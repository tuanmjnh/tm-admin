import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getProductModel } from '@/server/models/Product';
import {
  getPurchaseOrderModel,
  type PurchaseOrderDoc,
} from '@/server/models/PurchaseOrder';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getSupplierModel } from '@/server/models/Supplier';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createPurchaseOrderSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function formatDate(d: Date | string | undefined | null): string {
  if (!d) return '';
  const date = new Date(d);
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function normalizePoStatus(
  rawStatus: unknown
): 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled' {
  const s = typeof rawStatus === 'string' ? rawStatus.toLowerCase() : '';
  if (s === 'received' || s === 'completed' || s === 'done') return 'received';
  if (s === 'partial' || s === 'partially_received') return 'partial';
  if (s === 'ordered' || s === 'pending' || s === 'confirmed' || s === 'shipping') return 'ordered';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'draft';
}

function serializePO(
  doc: PurchaseOrderDoc & { _id: { toString: () => string } },
  supplierNameById?: Map<string, string>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const poCode = String(raw.poCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase());
  const status = normalizePoStatus(raw.status);
  const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => {
    const sku = String(it.sku ?? it.code ?? '');
    const productName = extractLocalizedString(
      it.productName ?? it.title ?? it.name,
      'vi',
      sku || 'Sản phẩm'
    );
    const quantity =
      Number(it.quantity ?? it.orderedQuantity ?? it.orderedQty ?? it.receivedQuantity ?? 0) || 0;
    const rawReceived =
      it.receivedQuantity !== undefined
        ? Number(it.receivedQuantity) || 0
        : status === 'received'
          ? quantity
          : 0;
    const receivedQuantity = Math.min(quantity, Math.max(0, rawReceived));
    const unitCost =
      Number(it.unitCost ?? it.purchasePrice ?? it.importPrice ?? it.costPrice ?? it.price ?? 0) ||
      0;
    const explicitLineTotal = Number(it.lineTotal ?? it.total ?? it.subtotal ?? 0) || 0;
    const lineTotal = explicitLineTotal > 0 ? explicitLineTotal : quantity * unitCost;
    return {
      productId: String(it.productId ?? it.itemId ?? ''),
      sku,
      productName,
      quantity,
      receivedQuantity,
      unitCost,
      lineTotal,
    };
  });

  const supplierId = raw.supplierId ? String(raw.supplierId) : '';
  const resolvedSupplierName =
    extractLocalizedString(raw.supplierName ?? raw.supplierTitle) ||
    (supplierId ? supplierNameById?.get(supplierId) : undefined) ||
    'Nhà cung cấp';

  const itemsSum = items.reduce((sum, it) => sum + it.lineTotal, 0);
  const total =
    Number(raw.total ?? raw.totalAmount ?? raw.orderedTotalAmount ?? 0) || itemsSum;

  return {
    id: doc._id.toString(),
    poCode,
    supplierId,
    supplierName: resolvedSupplierName,
    warehouseId: raw.warehouseId ? String(raw.warehouseId) : '',
    warehouseName: extractLocalizedString(raw.warehouseName),
    items,
    total,
    status,
    receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
    note: extractLocalizedString(raw.note ?? raw.reconcileNote),
    createdAt: formatDate(doc.createdAt),
  };
}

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
    if (status) filter.status = status;
    if (supplierId) filter.supplierId = supplierId;
    if (warehouseId) filter.warehouseId = warehouseId;
    applySearchFilter(filter, query.q, ['poCode', 'supplierName', 'warehouseName', 'note']);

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
          serializePO(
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

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const Product = getProductModel(conn);

    const isReceived = parsed.data.status === 'received';

    // Server-side integer total computation
    const computedItems = parsed.data.items.map((line) => ({
      productId: line.productId,
      sku: line.sku,
      productName: line.productName,
      quantity: line.quantity,
      receivedQuantity: isReceived ? line.quantity : 0,
      unitCost: line.unitCost,
      lineTotal: line.quantity * line.unitCost,
    }));
    const total = computedItems.reduce((sum, l) => sum + l.lineTotal, 0);

    const poCode = `PN-${new Date().getFullYear().toString().slice(-2)}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const Warehouse = getWarehouseModel(conn);
    let warehouseId = parsed.data.warehouseId || '';
    let warehouseName = parsed.data.warehouseName || '';
    if (warehouseId && Types.ObjectId.isValid(warehouseId)) {
      const wh = await Warehouse.findById(warehouseId).lean();
      if (wh) warehouseName = wh.name;
    } else if (!warehouseId) {
      const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
      warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
      warehouseName = defaultWh?.name || 'Kho chính';
    }

    const created = await PurchaseOrder.create({
      poCode,
      supplierId: parsed.data.supplierId,
      supplierName: parsed.data.supplierName,
      warehouseId,
      warehouseName,
      items: computedItems,
      total,
      status: parsed.data.status,
      receivedAt: isReceived ? new Date() : null,
      note: parsed.data.note,
    });

    if (isReceived) {
      const StockMovement = getStockMovementModel(conn);

      for (let i = 0; i < computedItems.length; i++) {
        const line = computedItems[i];
        if (line.productId && Types.ObjectId.isValid(line.productId)) {
          const updated = await Product.findByIdAndUpdate(
            line.productId,
            { $inc: { stock: line.quantity } },
            { new: true }
          );
          if (updated) {
            if (updated.stock > 0 && updated.status === 'out_of_stock') {
              updated.status = 'active';
              await updated.save();
            }
            await StockMovement.create({
              movementCode: `NK-${poCode.replace(/^PN-/, '')}-${i + 1}`,
              type: 'import',
              productId: line.productId,
              productSku: line.sku || updated.sku || '',
              productName: line.productName,
              warehouseId,
              warehouseName,
              quantityDelta: line.quantity,
              balanceAfter: Math.max(0, updated.stock),
              referenceCode: poCode,
              note: `Nhập kho theo phiếu mua ${poCode}`,
              actor: auth.user.displayName || auth.user.email || 'Hệ thống',
            }).catch(() => {});
          }
        }
      }

      if (total > 0) {
        try {
          const FinanceTx = getFinanceTransactionModel(conn);
          const existingVoucher = await FinanceTx.exists({
            type: 'expense',
            referenceCode: poCode,
          });
          if (!existingVoucher) {
            await FinanceTx.create({
              txCode: `PC-${poCode.replace(/^PN-/, '')}`,
              type: 'expense',
              category: 'Nhập hàng NCC',
              amount: total,
              paymentMethod: 'bank_transfer',
              referenceCode: poCode,
              counterparty: parsed.data.supplierName,
              status: 'pending',
              note: `Công nợ nhập hàng từ phiếu ${poCode}`,
              txDate: new Date(),
            });
          }
          if (parsed.data.supplierId && Types.ObjectId.isValid(parsed.data.supplierId)) {
            const Supplier = getSupplierModel(conn);
            await Supplier.findByIdAndUpdate(parsed.data.supplierId, {
              $inc: { debtBalance: total },
            });
          }
        } catch (finErr) {
          logServerEvent('warn', 'purchasing.post_finance_sync_failed', requestId, {
            poCode,
            error: finErr instanceof Error ? finErr.message : 'unknown',
          });
        }
      }

      await getAuditLogModel(conn)
        .create({
          module: 'products',
          action: 'po_received',
          summary: `Nhập kho phiếu ${poCode} (${parsed.data.supplierName}) · ${computedItems.length} dòng hàng`,
          actor: 'Hệ thống',
          targetCode: poCode,
          severity: 'info',
        })
        .catch(() => {});
    }

    return NextResponse.json(
      {
        connected: true,
        item: serializePO(
          created.toObject() as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate purchase order code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'purchasing.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create purchase order' },
      { status: 500, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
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

function normalizePoStatus(rawStatus: unknown): 'draft' | 'ordered' | 'received' | 'cancelled' {
  const s = typeof rawStatus === 'string' ? rawStatus.toLowerCase() : '';
  if (s === 'received' || s === 'completed' || s === 'done') return 'received';
  if (s === 'ordered' || s === 'pending' || s === 'confirmed' || s === 'shipping') return 'ordered';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'draft';
}

function serializePO(doc: PurchaseOrderDoc & { _id: { toString: () => string } }) {
  const raw = doc as unknown as Record<string, unknown>;
  const poCode = String(raw.poCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase());
  const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => ({
    productId: String(it.productId ?? it.itemId ?? ''),
    sku: String(it.sku ?? ''),
    productName: String(it.productName ?? it.title ?? it.sku ?? 'Sản phẩm'),
    quantity: Number(it.quantity ?? it.orderedQty ?? 0) || 0,
    unitCost: Number(it.unitCost ?? it.importPrice ?? it.price ?? 0) || 0,
    lineTotal: Number(it.lineTotal ?? it.total ?? (Number(it.quantity ?? 0) * Number(it.unitCost ?? it.importPrice ?? 0))) || 0,
  }));

  return {
    id: doc._id.toString(),
    poCode,
    supplierId: raw.supplierId ? String(raw.supplierId) : '',
    supplierName: String(raw.supplierName ?? raw.supplierTitle ?? 'Nhà cung cấp'),
    items,
    total: Number(raw.total ?? raw.totalAmount ?? raw.orderedTotalAmount ?? 0) || 0,
    status: normalizePoStatus(raw.status),
    receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
    note: String(raw.note ?? raw.reconcileNote ?? ''),
    createdAt: formatDate(doc.createdAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const docs = await PurchaseOrder.find().sort({ createdAt: -1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializePO(d as unknown as PurchaseOrderDoc & { _id: { toString: () => string } })
        ),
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

    // Server-side integer total computation
    const computedItems = parsed.data.items.map((line) => ({
      productId: line.productId,
      sku: line.sku,
      productName: line.productName,
      quantity: line.quantity,
      unitCost: line.unitCost,
      lineTotal: line.quantity * line.unitCost,
    }));
    const total = computedItems.reduce((sum, l) => sum + l.lineTotal, 0);

    const poCode = `PN-${new Date().getFullYear().toString().slice(-2)}${String(
      new Date().getMonth() + 1
    ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const isReceived = parsed.data.status === 'received';

    const created = await PurchaseOrder.create({
      poCode,
      supplierId: parsed.data.supplierId,
      supplierName: parsed.data.supplierName,
      items: computedItems,
      total,
      status: parsed.data.status,
      receivedAt: isReceived ? new Date() : null,
      note: parsed.data.note,
    });

    if (isReceived) {
      const Warehouse = getWarehouseModel(conn);
      const StockMovement = getStockMovementModel(conn);
      const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
      const warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
      const warehouseName = defaultWh?.name || 'Kho chính';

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
              actor: 'Hệ thống',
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

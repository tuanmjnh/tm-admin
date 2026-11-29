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
import { receivePurchaseOrderSchema } from '@/server/validation/schemas';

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

function serializePO(doc: PurchaseOrderDoc & { _id: { toString: () => string } }) {
  const raw = doc as unknown as Record<string, unknown>;
  const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => {
    const sku = String(it.sku ?? it.code ?? '');
    const quantity = Number(it.quantity ?? 0) || 0;
    const receivedQuantity = Math.min(
      quantity,
      Math.max(0, Number(it.receivedQuantity ?? 0) || 0)
    );
    const unitCost = Number(it.unitCost ?? 0) || 0;
    return {
      productId: String(it.productId ?? ''),
      sku,
      productName: extractLocalizedString(it.productName ?? it.title, 'vi', sku || 'Sản phẩm'),
      quantity,
      receivedQuantity,
      unitCost,
      lineTotal: Number(it.lineTotal ?? 0) || quantity * unitCost,
    };
  });
  return {
    id: doc._id.toString(),
    poCode: String(raw.poCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase()),
    supplierId: raw.supplierId ? String(raw.supplierId) : '',
    supplierName: extractLocalizedString(raw.supplierName ?? raw.supplierTitle, 'vi', 'Nhà cung cấp'),
    warehouseId: raw.warehouseId ? String(raw.warehouseId) : '',
    warehouseName: extractLocalizedString(raw.warehouseName),
    items,
    total: Number(raw.total ?? 0) || items.reduce((s, it) => s + it.lineTotal, 0),
    status: doc.status,
    receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
    note: extractLocalizedString(raw.note),
    createdAt: formatDate(doc.createdAt),
  };
}

/**
 * Partial or full goods receipt for a Purchase Order.
 * Increments per-line receivedQuantity, transitions PO to 'partial' or 'received',
 * updates Product.stock, writes StockMovement import entries to the selected warehouse,
 * records proportional payable voucher & supplier debt, and logs an AuditLog entry.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'purchasing', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid purchase order ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = receivePurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid receive payload', details: parsed.error.flatten().fieldErrors },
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
    const Warehouse = getWarehouseModel(conn);
    const StockMovement = getStockMovementModel(conn);

    const existing = await PurchaseOrder.findById(id).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Purchase order not found' }, { status: 404, headers: baseHeaders });
    }
    if (existing.status === 'received' || existing.status === 'cancelled') {
      return NextResponse.json(
        { error: 'Purchase order is already received or cancelled' },
        { status: 409, headers: baseHeaders }
      );
    }

    // Deduplicate indices & validate quantities against remaining amounts
    const receiveByIndex = new Map<number, number>();
    for (const entry of parsed.data.items) {
      const idx = entry.index ?? entry.lineIndex ?? -1;
      if (idx < 0) continue;
      receiveByIndex.set(idx, (receiveByIndex.get(idx) ?? 0) + entry.receiveQty);
    }

    const updatedItems = (existing.items ?? []).map((item) => ({
      productId: item.productId ?? '',
      sku: item.sku ?? '',
      productName: item.productName,
      quantity: Math.max(1, Number(item.quantity ?? 1) || 1),
      receivedQuantity: Math.max(0, Number(item.receivedQuantity ?? 0) || 0),
      unitCost: Math.max(0, Number(item.unitCost ?? 0) || 0),
      lineTotal: Number(item.lineTotal ?? 0) || item.quantity * item.unitCost,
    }));

    const appliedLines: Array<{
      index: number;
      productId: string;
      sku: string;
      productName: string;
      receiveQty: number;
      unitCost: number;
    }> = [];

    for (const [idx, qty] of receiveByIndex.entries()) {
      const target = updatedItems[idx];
      if (!target) {
        return NextResponse.json(
          { error: `Line item index ${idx} does not exist` },
          { status: 400, headers: baseHeaders }
        );
      }
      const remaining = Math.max(0, target.quantity - target.receivedQuantity);
      if (qty <= 0 || qty > remaining) {
        return NextResponse.json(
          {
            error: `Receive quantity (${qty}) exceeds remaining (${remaining}) for ${target.productName}`,
          },
          { status: 409, headers: baseHeaders }
        );
      }
      target.receivedQuantity += qty;
      appliedLines.push({
        index: idx,
        productId: target.productId,
        sku: target.sku,
        productName: target.productName,
        receiveQty: qty,
        unitCost: target.unitCost,
      });
    }

    const allReceived = updatedItems.every((it) => it.receivedQuantity >= it.quantity);
    const nextStatus = allReceived ? 'received' : 'partial';

    // Resolve target warehouse
    let warehouseId = parsed.data.warehouseId || existing.warehouseId || '';
    let warehouseName = parsed.data.warehouseName || existing.warehouseName || '';
    if (warehouseId && Types.ObjectId.isValid(warehouseId)) {
      const wh = await Warehouse.findById(warehouseId).lean();
      if (wh) warehouseName = wh.name;
    } else if (!warehouseId) {
      const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
      warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
      warehouseName = defaultWh?.name || 'Kho chính';
    }

    const updatedPo = await PurchaseOrder.findOneAndUpdate(
      { _id: id, status: { $nin: ['received', 'cancelled'] } },
      {
        $set: {
          items: updatedItems,
          status: nextStatus,
          warehouseId,
          warehouseName,
          ...(allReceived ? { receivedAt: new Date() } : {}),
        },
      },
      { new: true }
    ).lean();

    if (!updatedPo) {
      return NextResponse.json(
        { error: 'Purchase order status changed concurrently, please refresh' },
        { status: 409, headers: baseHeaders }
      );
    }

    const actor = auth.user.displayName || auth.user.email || 'Hệ thống';
    const batchSuffix = String(Date.now()).slice(-4);
    let receivedValue = 0;

    for (let i = 0; i < appliedLines.length; i++) {
      const line = appliedLines[i];
      receivedValue += line.receiveQty * line.unitCost;
      if (line.productId && Types.ObjectId.isValid(line.productId)) {
        const updatedProduct = await Product.findByIdAndUpdate(
          line.productId,
          { $inc: { stock: line.receiveQty } },
          { new: true }
        );
        if (updatedProduct) {
          if (updatedProduct.stock > 0 && updatedProduct.status === 'out_of_stock') {
            updatedProduct.status = 'active';
            await updatedProduct.save();
          }
          await StockMovement.create({
            movementCode: `NK-${existing.poCode.replace(/^PN-/, '')}-${batchSuffix}-${i + 1}`,
            type: 'import',
            productId: line.productId,
            productSku: line.sku || updatedProduct.sku || '',
            productName: line.productName,
            warehouseId,
            warehouseName,
            quantityDelta: line.receiveQty,
            balanceAfter: Math.max(0, updatedProduct.stock),
            referenceCode: existing.poCode,
            note:
              parsed.data.note ||
              `Nhập kho (${nextStatus === 'received' ? 'hoàn tất' : 'từng phần'}) phiếu ${existing.poCode}`,
            actor,
          }).catch(() => {});
        }
      }
    }

    // Proportional finance payable voucher & supplier debt increment
    if (receivedValue > 0) {
      try {
        const FinanceTx = getFinanceTransactionModel(conn);
        await FinanceTx.create({
          txCode: `PC-${existing.poCode.replace(/^PN-/, '')}-${batchSuffix}`,
          type: 'expense',
          category: 'Nhập hàng NCC',
          amount: receivedValue,
          paymentMethod: 'bank_transfer',
          referenceCode: existing.poCode,
          counterparty: existing.supplierName,
          status: 'pending',
          note: `Công nợ nhập hàng (${nextStatus === 'received' ? 'hoàn tất' : 'đợt nhận'}) từ phiếu ${existing.poCode}`,
          txDate: new Date(),
        });
        if (existing.supplierId && Types.ObjectId.isValid(existing.supplierId)) {
          const Supplier = getSupplierModel(conn);
          await Supplier.findByIdAndUpdate(existing.supplierId, {
            $inc: { debtBalance: receivedValue },
          });
        }
      } catch (finErr) {
        logServerEvent('warn', 'purchasing.receive_finance_sync_failed', requestId, {
          poCode: existing.poCode,
          reason: finErr instanceof Error ? finErr.message : 'unknown',
        });
      }
    }

    const totalQtyReceived = appliedLines.reduce((sum, l) => sum + l.receiveQty, 0);
    await getAuditLogModel(conn)
      .create({
        module: 'products',
        action: nextStatus === 'received' ? 'po_received' : 'po_partial_received',
        summary: `Nhận ${totalQtyReceived} SP vào ${warehouseName} cho phiếu ${existing.poCode} (${existing.supplierName}) -> ${nextStatus}`,
        actor,
        targetCode: existing.poCode,
        severity: 'info',
      })
      .catch(() => {});

    return NextResponse.json(
      {
        connected: true,
        item: serializePO(
          updatedPo as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
        ),
        receivedQuantity: totalQtyReceived,
        receivedValue,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.receive_failed', requestId, {
      poId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to receive purchase order items' },
      { status: 500, headers: baseHeaders }
    );
  }
}

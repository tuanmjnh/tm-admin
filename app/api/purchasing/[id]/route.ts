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
import { updatePurchaseOrderSchema } from '@/server/validation/schemas';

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
  const status = doc.status;
  const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => {
    const sku = String(it.sku ?? it.code ?? '');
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
    return {
      productId: String(it.productId ?? it.itemId ?? ''),
      sku,
      productName: extractLocalizedString(
        it.productName ?? it.title ?? it.name,
        'vi',
        sku || 'Sản phẩm'
      ),
      quantity,
      receivedQuantity,
      unitCost,
      lineTotal: explicitLineTotal > 0 ? explicitLineTotal : quantity * unitCost,
    };
  });
  const itemsSum = items.reduce((sum, it) => sum + it.lineTotal, 0);

  return {
    id: doc._id.toString(),
    poCode: String(raw.poCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase()),
    supplierId: raw.supplierId ? String(raw.supplierId) : '',
    supplierName: extractLocalizedString(raw.supplierName ?? raw.supplierTitle, 'vi', 'Nhà cung cấp'),
    warehouseId: raw.warehouseId ? String(raw.warehouseId) : '',
    warehouseName: extractLocalizedString(raw.warehouseName),
    items,
    total: Number(raw.total ?? raw.totalAmount ?? raw.orderedTotalAmount ?? 0) || itemsSum,
    status,
    receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
    note: extractLocalizedString(raw.note ?? raw.reconcileNote),
    createdAt: formatDate(doc.createdAt),
  };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'purchasing', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid purchase order ID' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updatePurchaseOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid purchase order payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const Product = getProductModel(conn);

    // Idempotent goods-receipt transition: atomically claim transition to 'received' once
    if (parsed.data.status === 'received') {
      const before = await PurchaseOrder.findOne({
        _id: id,
        status: { $nin: ['received', 'cancelled'] },
      }).lean();

      if (!before) {
        return NextResponse.json(
          { error: 'Purchase order already received or cannot be received' },
          { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }

      const preItems = before.items ?? [];
      const remainingPerLine = preItems.map((line) =>
        Math.max(0, (line.quantity ?? 0) - (line.receivedQuantity ?? 0))
      );
      const completedItems = preItems.map((line) => ({
        ...line,
        receivedQuantity: line.quantity,
      }));

      const updated = await PurchaseOrder.findOneAndUpdate(
        { _id: id, status: { $nin: ['received', 'cancelled'] } },
        {
          $set: {
            status: 'received',
            receivedAt: new Date(),
            items: completedItems,
            ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
            ...(parsed.data.warehouseId !== undefined ? { warehouseId: parsed.data.warehouseId } : {}),
            ...(parsed.data.warehouseName !== undefined ? { warehouseName: parsed.data.warehouseName } : {}),
          },
        },
        { new: true }
      ).lean();

      if (!updated) {
        return NextResponse.json(
          { error: 'Purchase order already received or cannot be received' },
          { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }

      const poDoc = updated as unknown as PurchaseOrderDoc & { _id: { toString: () => string } };
      const items = poDoc.items ?? [];

      const Warehouse = getWarehouseModel(conn);
      const StockMovement = getStockMovementModel(conn);
      let warehouseId = parsed.data.warehouseId || poDoc.warehouseId || '';
      let warehouseName = parsed.data.warehouseName || poDoc.warehouseName || '';
      if (warehouseId && Types.ObjectId.isValid(warehouseId)) {
        const wh = await Warehouse.findById(warehouseId).lean();
        if (wh) warehouseName = wh.name;
      } else if (!warehouseId) {
        const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
        warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
        warehouseName = defaultWh?.name || 'Kho chính';
      }

      let remainingValue = 0;
      const batchSuffix = String(Date.now()).slice(-4);
      for (let i = 0; i < items.length; i++) {
        const line = items[i];
        const deltaQty = remainingPerLine[i] ?? 0;
        if (deltaQty <= 0) continue;
        remainingValue += deltaQty * (line.unitCost ?? 0);

        if (line.productId && Types.ObjectId.isValid(line.productId)) {
          const updatedProduct = await Product.findByIdAndUpdate(
            line.productId,
            { $inc: { stock: deltaQty } },
            { new: true }
          );
          if (updatedProduct) {
            if (updatedProduct.stock > 0 && updatedProduct.status === 'out_of_stock') {
              updatedProduct.status = 'active';
              await updatedProduct.save();
            }
            await StockMovement.create({
              movementCode: `NK-${poDoc.poCode.replace(/^PN-/, '')}-${batchSuffix}-${i + 1}`,
              type: 'import',
              productId: line.productId,
              productSku: line.sku || updatedProduct.sku || '',
              productName: line.productName,
              warehouseId,
              warehouseName,
              quantityDelta: deltaQty,
              balanceAfter: Math.max(0, updatedProduct.stock),
              referenceCode: poDoc.poCode,
              note: `Nhập kho hoàn tất phiếu mua ${poDoc.poCode}`,
              actor: auth.user?.displayName || 'Hệ thống',
            }).catch(() => {});
          }
        }
      }

      // Sync remaining supplier payable voucher & supplier debt balance
      if (remainingValue > 0) {
        try {
          const FinanceTx = getFinanceTransactionModel(conn);
          await FinanceTx.create({
            txCode: `PC-${poDoc.poCode.replace(/^PN-/, '')}-${batchSuffix}`,
            type: 'expense',
            category: 'Nhập hàng NCC',
            amount: remainingValue,
            paymentMethod: 'bank_transfer',
            referenceCode: poDoc.poCode,
            counterparty: poDoc.supplierName,
            status: 'pending',
            note: `Công nợ nhập hàng từ phiếu ${poDoc.poCode}`,
            txDate: new Date(),
          });
          if (poDoc.supplierId && Types.ObjectId.isValid(poDoc.supplierId)) {
            const Supplier = getSupplierModel(conn);
            await Supplier.findByIdAndUpdate(poDoc.supplierId, {
              $inc: { debtBalance: remainingValue },
            });
          }
        } catch (finErr) {
          logServerEvent('warn', 'purchasing.finance_sync_failed', requestId, {
            poCode: poDoc.poCode,
            reason: finErr instanceof Error ? finErr.message : 'unknown',
          });
        }
      }

      await getAuditLogModel(conn)
        .create({
          module: 'products',
          action: 'po_received',
          summary: `Nhập kho hoàn tất phiếu ${poDoc.poCode} (${poDoc.supplierName}) · ${items.length} dòng hàng`,
          actor: auth.user?.displayName || 'Hệ thống',
          targetCode: poDoc.poCode,
          severity: 'info',
        })
        .catch(() => {});

      return NextResponse.json(
        {
          connected: true,
          item: serializePO(poDoc),
        },
        { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    // Prevent reverting terminal PO states ('received' or 'cancelled') back to active states
    const existing = await PurchaseOrder.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Purchase order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (
      (existing.status === 'received' || existing.status === 'cancelled') &&
      parsed.data.status !== undefined &&
      parsed.data.status !== existing.status
    ) {
      return NextResponse.json(
        { error: 'Received or cancelled purchase orders cannot change status' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const updated = await PurchaseOrder.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Purchase order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      {
        connected: true,
        item: serializePO(
          updated as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.update_failed', requestId, {
      poId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update purchase order' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'purchasing', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid purchase order ID' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const PurchaseOrder = getPurchaseOrderModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await PurchaseOrder.findByIdAndDelete(id).lean()
      : await PurchaseOrder.findOneAndUpdate(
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
      return NextResponse.json(
        { error: 'Purchase order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    await getAuditLogModel(conn)
      .create({
        module: 'products',
        action: permanent ? 'po_purged' : 'po_trashed',
        summary: `${permanent ? 'Xóa vĩnh viễn' : 'Chuyển thùng rác'} phiếu nhập ${deleted.poCode ?? id}`,
        actor: auth.user?.displayName || auth.user?.email || 'Hệ thống',
        targetCode: deleted.poCode ?? id,
        severity: 'warning',
      })
      .catch(() => {});
    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'purchasing.delete_failed', requestId, {
      poId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete purchase order' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

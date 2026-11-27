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
  return {
    id: doc._id.toString(),
    poCode: doc.poCode,
    supplierId: doc.supplierId ?? '',
    supplierName: doc.supplierName,
    items: doc.items ?? [],
    total: doc.total ?? 0,
    status: doc.status,
    receivedAt: doc.receivedAt ? formatDate(doc.receivedAt) : null,
    note: doc.note ?? '',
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
      const updated = await PurchaseOrder.findOneAndUpdate(
        { _id: id, status: { $nin: ['received', 'cancelled'] } },
        {
          $set: {
            status: 'received',
            receivedAt: new Date(),
            ...(parsed.data.note !== undefined ? { note: parsed.data.note } : {}),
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
      const defaultWh = await Warehouse.findOne({ isDefault: true, active: true }).lean();
      const warehouseId = defaultWh ? String(defaultWh._id) : 'wh-main';
      const warehouseName = defaultWh?.name || 'Kho chính';

      for (let i = 0; i < items.length; i++) {
        const line = items[i];
        if (line.productId && Types.ObjectId.isValid(line.productId)) {
          const updatedProduct = await Product.findByIdAndUpdate(
            line.productId,
            { $inc: { stock: line.quantity } },
            { new: true }
          );
          if (updatedProduct) {
            if (updatedProduct.stock > 0 && updatedProduct.status === 'out_of_stock') {
              updatedProduct.status = 'active';
              await updatedProduct.save();
            }
            await StockMovement.create({
              movementCode: `NK-${poDoc.poCode.replace(/^PN-/, '')}-${i + 1}`,
              type: 'import',
              productId: line.productId,
              productSku: line.sku || updatedProduct.sku || '',
              productName: line.productName,
              warehouseId,
              warehouseName,
              quantityDelta: line.quantity,
              balanceAfter: Math.max(0, updatedProduct.stock),
              referenceCode: poDoc.poCode,
              note: `Nhập kho theo phiếu mua ${poDoc.poCode}`,
              actor: auth.user?.displayName || 'Hệ thống',
            }).catch(() => {});
          }
        }
      }

      // Sync supplier payable voucher (idempotent by referenceCode) & supplier debt balance
      if (poDoc.total > 0) {
        try {
          const FinanceTx = getFinanceTransactionModel(conn);
          const existingVoucher = await FinanceTx.exists({
            type: 'expense',
            referenceCode: poDoc.poCode,
          });
          if (!existingVoucher) {
            await FinanceTx.create({
              txCode: `PC-${poDoc.poCode.replace(/^PN-/, '')}`,
              type: 'expense',
              category: 'Nhập hàng NCC',
              amount: poDoc.total,
              paymentMethod: 'bank_transfer',
              referenceCode: poDoc.poCode,
              counterparty: poDoc.supplierName,
              status: 'pending',
              note: `Công nợ nhập hàng từ phiếu ${poDoc.poCode}`,
              txDate: new Date(),
            });
          }
          if (poDoc.supplierId && Types.ObjectId.isValid(poDoc.supplierId)) {
            const Supplier = getSupplierModel(conn);
            await Supplier.findByIdAndUpdate(poDoc.supplierId, {
              $inc: { debtBalance: poDoc.total },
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
          summary: `Nhập kho phiếu ${poDoc.poCode} (${poDoc.supplierName}) · ${items.length} dòng hàng`,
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
    const deleted = await PurchaseOrder.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Purchase order not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      { connected: true, deleted: true },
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

import { Types, type Connection } from 'mongoose';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getOrderModel } from '@/server/models/Order';
import {
  getPurchaseOrderModel,
  type PurchaseOrderDoc,
} from '@/server/models/PurchaseOrder';
import { logServerEvent } from '@/server/observability/logger';
import {
  ServiceError,
  formatShortDate,
  resolveActorLabel,
  type ServiceActor,
} from '@/server/services/errors';
import { recordPurchasePayableAndDebt } from '@/server/services/financeService';
import {
  incrementStockAndLogMovement,
  resolveWarehouse,
  syncProductImportCost,
} from '@/server/services/inventoryService';
import {
  generateNextSequentialCode,
  getConfiguredPrefixes,
} from '@/server/services/codeGenerator';
import { roundVnd } from '@/server/models/sharedSchemas';

export function normalizePoStatus(
  rawStatus: unknown
): 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled' {
  const s = typeof rawStatus === 'string' ? rawStatus.toLowerCase() : '';
  if (s === 'received' || s === 'completed' || s === 'done') return 'received';
  if (s === 'partial' || s === 'partially_received') return 'partial';
  if (s === 'ordered' || s === 'pending' || s === 'confirmed' || s === 'shipping') return 'ordered';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  return 'draft';
}

export function serializePurchaseOrder(
  doc: PurchaseOrderDoc & { _id: { toString: () => string } },
  supplierNameById?: Map<string, string>
) {
  const raw = doc as unknown as Record<string, unknown>;
  const poCode = String(raw.poCode ?? raw.code ?? doc._id.toString().slice(-6).toUpperCase());
  const status = normalizePoStatus(raw.status);
  const rawItems = Array.isArray(raw.items) ? (raw.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => {
    const sku = String(it.sku ?? it.code ?? '');
    const variantSku = String(it.variantSku ?? '').trim().toUpperCase();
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
    const rejectedQuantity = Math.min(
      Math.max(0, quantity - receivedQuantity),
      Math.max(0, Number(it.rejectedQuantity ?? 0) || 0)
    );
    const rejectNote = typeof it.rejectNote === 'string' ? it.rejectNote.trim() : '';
    const unitCost =
      Number(it.unitCost ?? it.purchasePrice ?? it.importPrice ?? it.costPrice ?? it.price ?? 0) ||
      0;
    const explicitLineTotal = Number(it.lineTotal ?? it.total ?? it.subtotal ?? 0) || 0;
    return {
      productId: String(it.productId ?? it.itemId ?? ''),
      sku,
      variantSku,
      productName,
      quantity,
      receivedQuantity,
      rejectedQuantity,
      rejectNote,
      unitCost,
      lineTotal: explicitLineTotal > 0 ? explicitLineTotal : quantity * unitCost,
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
    linkedOrderId: typeof raw.linkedOrderId === 'string' ? raw.linkedOrderId.trim() : '',
    linkedOrderCode: typeof raw.linkedOrderCode === 'string' ? raw.linkedOrderCode.trim() : '',
    packageCode: typeof raw.packageCode === 'string' ? raw.packageCode.trim() : '',
    orderedDate: typeof raw.orderedDate === 'string' ? raw.orderedDate.trim() : '',
    expectedDeliveryDate:
      typeof raw.expectedDeliveryDate === 'string' ? raw.expectedDeliveryDate.trim() : '',
    items,
    total,
    status,
    receivedAt: doc.receivedAt ? formatShortDate(doc.receivedAt, true) : null,
    note: extractLocalizedString(raw.note ?? raw.reconcileNote),
    createdAt: formatShortDate(doc.createdAt, true),
  };
}

interface ReceiptSideEffectsLine {
  productId?: string;
  sku?: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  unitCost: number;
}

async function applyPurchaseReceiptSideEffects(
  conn: Connection,
  params: {
    poCode: string;
    supplierId?: string;
    supplierName: string;
    warehouseId: string;
    warehouseName: string;
    lines: ReceiptSideEffectsLine[];
    batchSuffix?: string;
    txCode: string;
    movementNoteBuilder: () => string;
    financeNote: string;
    auditAction: string;
    auditSummary: string;
    auditActor: string;
    movementActor: string;
    dedupeFinanceByReference?: boolean;
    financeLogEvent: string;
    requestId: string;
  }
): Promise<number> {
  const poCodeBody = params.poCode.replace(/^[A-Z0-9]+-/, '');
  let receivedValue = 0;

  for (let i = 0; i < params.lines.length; i++) {
    const line = params.lines[i];
    if (line.quantity <= 0) continue;
    receivedValue += line.quantity * (line.unitCost ?? 0);

    const movementCode = params.batchSuffix
      ? `NK-${poCodeBody}-${params.batchSuffix}-${i + 1}`
      : `NK-${poCodeBody}-${i + 1}`;

    await incrementStockAndLogMovement(conn, {
      productId: line.productId,
      sku: line.sku,
      variantSku: line.variantSku,
      productName: line.productName,
      quantity: line.quantity,
      movementCode,
      warehouseId: params.warehouseId,
      warehouseName: params.warehouseName,
      referenceCode: params.poCode,
      note: params.movementNoteBuilder(),
      actor: params.movementActor,
      swallowMovementError: true,
    });

    if ((line.unitCost ?? 0) > 0 && line.productId) {
      await syncProductImportCost(conn, {
        productId: line.productId,
        variantSku: line.variantSku,
        unitCost: line.unitCost,
      }).catch(() => {});
    }
  }

  if (receivedValue > 0) {
    try {
      await recordPurchasePayableAndDebt(conn, {
        poCode: params.poCode,
        supplierId: params.supplierId,
        supplierName: params.supplierName,
        amount: receivedValue,
        txCode: params.txCode,
        note: params.financeNote,
        dedupeByReference: params.dedupeFinanceByReference,
      });
    } catch (finErr) {
      logServerEvent('warn', params.financeLogEvent, params.requestId, {
        poCode: params.poCode,
        error: finErr instanceof Error ? finErr.message : 'unknown',
      });
    }
  }

  await getAuditLogModel(conn)
    .create({
      module: 'products',
      action: params.auditAction,
      summary: params.auditSummary,
      actor: params.auditActor,
      targetCode: params.poCode,
      severity: 'info',
    })
    .catch(() => {});

  return receivedValue;
}

export interface CreatePurchaseOrderInput {
  supplierId?: string;
  supplierName: string;
  warehouseId?: string;
  warehouseName?: string;
  linkedOrderId?: string;
  linkedOrderCode?: string;
  packageCode?: string;
  orderedDate?: string;
  expectedDeliveryDate?: string;
  status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
  note?: string;
  items: Array<{
    productId?: string;
    sku?: string;
    variantSku?: string;
    productName: string;
    quantity: number;
    unitCost: number;
  }>;
  user: ServiceActor;
  requestId: string;
}

export async function createPurchaseOrder(
  conn: Connection,
  data: CreatePurchaseOrderInput
) {
  const PurchaseOrder = getPurchaseOrderModel(conn);
  const isReceived = data.status === 'received';

  const computedItems = data.items.map((line) => {
    const unitCost = roundVnd(line.unitCost);
    const quantity = Math.max(1, Math.round(line.quantity));
    return {
      productId: line.productId ?? '',
      sku: line.sku ?? '',
      variantSku: (line.variantSku ?? '').trim().toUpperCase(),
      productName: line.productName,
      quantity,
      receivedQuantity: isReceived ? quantity : 0,
      unitCost,
      lineTotal: quantity * unitCost,
    };
  });
  const total = computedItems.reduce((sum, l) => sum + l.lineTotal, 0);

  const { purchasePrefix } = await getConfiguredPrefixes(conn);
  const poCode = await generateNextSequentialCode(conn, {
    prefix: purchasePrefix,
    collectionName: 'purchase_orders',
    codeField: 'poCode',
  });

  const { warehouseId, warehouseName } = await resolveWarehouse(conn, {
    warehouseId: data.warehouseId,
    warehouseName: data.warehouseName,
  });

  let linkedOrderCode = (data.linkedOrderCode ?? '').trim().toUpperCase();
  let packageCode = (data.packageCode ?? '').trim();
  const linkedOrderId = (data.linkedOrderId ?? '').trim();

  if (linkedOrderId && Types.ObjectId.isValid(linkedOrderId) && (!linkedOrderCode || !packageCode)) {
    try {
      const Order = getOrderModel(conn);
      const orderDoc = await Order.findById(linkedOrderId)
        .select({ orderCode: 1, packageCode: 1 })
        .lean();
      if (orderDoc) {
        if (!linkedOrderCode) linkedOrderCode = orderDoc.orderCode ?? '';
        if (!packageCode && orderDoc.packageCode) packageCode = orderDoc.packageCode;
      }
    } catch {
      // ignore optional lookup errors in isolated stubs
    }
  }

  let created;
  try {
    created = await PurchaseOrder.create({
      poCode,
      supplierId: data.supplierId,
      supplierName: data.supplierName,
      warehouseId,
      warehouseName,
      linkedOrderId,
      linkedOrderCode,
      packageCode,
      orderedDate: data.orderedDate ?? '',
      expectedDeliveryDate: data.expectedDeliveryDate ?? '',
      items: computedItems,
      total,
      status: data.status,
      receivedAt: isReceived ? new Date() : null,
      note: data.note,
    });
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      throw new ServiceError(409, 'Duplicate purchase order code');
    }
    throw err;
  }

  if (linkedOrderId && Types.ObjectId.isValid(linkedOrderId)) {
    try {
      const Order = getOrderModel(conn);
      await Order.updateOne(
        { _id: linkedOrderId },
        { $addToSet: { linkedPurchaseOrderIds: String(created._id) } }
      );
    } catch {
      // ignore optional bidirectional sync failures
    }
  }

  if (isReceived) {
    const actor = resolveActorLabel(data.user);
    await applyPurchaseReceiptSideEffects(conn, {
      poCode,
      supplierId: data.supplierId,
      supplierName: data.supplierName,
      warehouseId,
      warehouseName,
      lines: computedItems.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        variantSku: l.variantSku,
        productName: l.productName,
        quantity: l.quantity,
        unitCost: l.unitCost,
      })),
      txCode: `PC-${poCode.replace(/^[A-Z0-9]+-/, '')}`,
      movementNoteBuilder: () => `Nhập kho theo phiếu mua ${poCode}`,
      financeNote: `Công nợ nhập hàng từ phiếu ${poCode}`,
      auditAction: 'po_received',
      auditSummary: `Nhập kho phiếu ${poCode} (${data.supplierName}) · ${computedItems.length} dòng hàng`,
      auditActor: 'Hệ thống',
      movementActor: actor,
      dedupeFinanceByReference: true,
      financeLogEvent: 'purchasing.post_finance_sync_failed',
      requestId: data.requestId,
    });
  }

  return serializePurchaseOrder(
    created.toObject() as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
  );
}

export async function updatePurchaseOrder(
  conn: Connection,
  params: {
    id: string;
    patch: {
      status?: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
      note?: string;
      warehouseId?: string;
      warehouseName?: string;
      linkedOrderId?: string;
      linkedOrderCode?: string;
      packageCode?: string;
      orderedDate?: string;
      expectedDeliveryDate?: string;
    };
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid purchase order ID');
  }

  const PurchaseOrder = getPurchaseOrderModel(conn);

  if (params.patch.status === 'received') {
    const before = await PurchaseOrder.findOne({
      _id: params.id,
      status: { $nin: ['received', 'cancelled'] },
    }).lean();

    if (!before) {
      throw new ServiceError(409, 'Purchase order already received or cannot be received');
    }

    const preItems = before.items ?? [];
    const remainingPerLine = preItems.map((line) =>
      Math.max(0, (line.quantity ?? 0) - (line.receivedQuantity ?? 0) - (line.rejectedQuantity ?? 0))
    );
    const completedItems = preItems.map((line) => ({
      ...line,
      receivedQuantity: Math.max(0, (line.quantity ?? 0) - (line.rejectedQuantity ?? 0)),
    }));

    const updated = await PurchaseOrder.findOneAndUpdate(
      { _id: params.id, status: { $nin: ['received', 'cancelled'] } },
      {
        $set: {
          status: 'received',
          receivedAt: new Date(),
          items: completedItems,
          ...(params.patch.note !== undefined ? { note: params.patch.note } : {}),
          ...(params.patch.warehouseId !== undefined ? { warehouseId: params.patch.warehouseId } : {}),
          ...(params.patch.warehouseName !== undefined ? { warehouseName: params.patch.warehouseName } : {}),
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      throw new ServiceError(409, 'Purchase order already received or cannot be received');
    }

    const poDoc = updated as unknown as PurchaseOrderDoc & { _id: { toString: () => string } };
    const items = poDoc.items ?? [];
    const { warehouseId, warehouseName } = await resolveWarehouse(conn, {
      warehouseId: params.patch.warehouseId || poDoc.warehouseId || '',
      warehouseName: params.patch.warehouseName || poDoc.warehouseName || '',
    });

    const batchSuffix = `${String(Date.now()).slice(-6)}${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
    const actor = resolveActorLabel(params.user);
    await applyPurchaseReceiptSideEffects(conn, {
      poCode: poDoc.poCode,
      supplierId: poDoc.supplierId,
      supplierName: poDoc.supplierName,
      warehouseId,
      warehouseName,
      lines: items.map((line, idx) => ({
        productId: line.productId,
        sku: line.sku,
        variantSku: line.variantSku,
        productName: line.productName,
        quantity: remainingPerLine[idx] ?? 0,
        unitCost: line.unitCost ?? 0,
      })),
      batchSuffix,
      txCode: `PC-${poDoc.poCode.replace(/^[A-Z0-9]+-/, '')}-${batchSuffix}`,
      movementNoteBuilder: () => `Nhập kho hoàn tất phiếu mua ${poDoc.poCode}`,
      financeNote: `Công nợ nhập hàng từ phiếu ${poDoc.poCode}`,
      auditAction: 'po_received',
      auditSummary: `Nhập kho hoàn tất phiếu ${poDoc.poCode} (${poDoc.supplierName}) · ${items.length} dòng hàng`,
      auditActor: actor,
      movementActor: actor,
      financeLogEvent: 'purchasing.finance_sync_failed',
      requestId: params.requestId,
    });

    return serializePurchaseOrder(poDoc);
  }

  const existing = await PurchaseOrder.findById(params.id).lean();
  if (!existing) {
    throw new ServiceError(404, 'Purchase order not found');
  }
  if (
    (existing.status === 'received' || existing.status === 'cancelled') &&
    params.patch.status !== undefined &&
    params.patch.status !== existing.status
  ) {
    throw new ServiceError(409, 'Received or cancelled purchase orders cannot change status');
  }

  const updated = await PurchaseOrder.findByIdAndUpdate(
    params.id,
    { $set: params.patch },
    { new: true, runValidators: true }
  ).lean();
  if (!updated) {
    throw new ServiceError(404, 'Purchase order not found');
  }

  return serializePurchaseOrder(
    updated as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
  );
}

export async function receivePurchaseOrderItems(
  conn: Connection,
  params: {
    id: string;
    items: Array<{
      index?: number;
      lineIndex?: number;
      receiveQty: number;
      rejectQty?: number;
      rejectNote?: string;
    }>;
    warehouseId?: string;
    warehouseName?: string;
    note?: string;
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid purchase order ID');
  }

  const PurchaseOrder = getPurchaseOrderModel(conn);
  const existing = await PurchaseOrder.findById(params.id).lean();
  if (!existing) {
    throw new ServiceError(404, 'Purchase order not found');
  }
  if (existing.status === 'received' || existing.status === 'cancelled') {
    throw new ServiceError(409, 'Purchase order is already received or cancelled');
  }

  const actionByIndex = new Map<
    number,
    { receiveQty: number; rejectQty: number; rejectNotes: string[] }
  >();
  for (const entry of params.items) {
    const idx = entry.index ?? entry.lineIndex ?? -1;
    if (idx < 0) continue;
    const prev = actionByIndex.get(idx) ?? { receiveQty: 0, rejectQty: 0, rejectNotes: [] };
    prev.receiveQty += Math.max(0, entry.receiveQty ?? 0);
    prev.rejectQty += Math.max(0, entry.rejectQty ?? 0);
    if (entry.rejectNote?.trim()) prev.rejectNotes.push(entry.rejectNote.trim());
    actionByIndex.set(idx, prev);
  }

  const updatedItems = (existing.items ?? []).map((item) => ({
    productId: item.productId ?? '',
    sku: item.sku ?? '',
    variantSku: (item.variantSku ?? '').trim().toUpperCase(),
    productName: item.productName,
    quantity: Math.max(1, Number(item.quantity ?? 1) || 1),
    receivedQuantity: Math.max(0, Number(item.receivedQuantity ?? 0) || 0),
    rejectedQuantity: Math.max(0, Number(item.rejectedQuantity ?? 0) || 0),
    rejectNote: typeof item.rejectNote === 'string' ? item.rejectNote.trim() : '',
    unitCost: Math.max(0, Number(item.unitCost ?? 0) || 0),
    lineTotal: Number(item.lineTotal ?? 0) || item.quantity * item.unitCost,
  }));

  const appliedLines: ReceiptSideEffectsLine[] = [];
  let totalQtyRejected = 0;

  for (const [idx, action] of actionByIndex.entries()) {
    const target = updatedItems[idx];
    if (!target) {
      throw new ServiceError(400, `Line item index ${idx} does not exist`);
    }
    const remaining = Math.max(
      0,
      target.quantity - target.receivedQuantity - target.rejectedQuantity
    );
    const totalHandled = action.receiveQty + action.rejectQty;
    if (totalHandled <= 0 || totalHandled > remaining) {
      throw new ServiceError(
        409,
        `Receive quantity (${totalHandled}) exceeds remaining (${remaining}) for ${target.productName}`
      );
    }
    target.receivedQuantity += action.receiveQty;
    target.rejectedQuantity += action.rejectQty;
    totalQtyRejected += action.rejectQty;
    if (action.rejectNotes.length > 0) {
      const mergedNote = [target.rejectNote, ...action.rejectNotes].filter(Boolean).join('; ');
      target.rejectNote = mergedNote.slice(0, 400);
    }
    if (action.receiveQty > 0) {
      appliedLines.push({
        productId: target.productId,
        sku: target.sku,
        variantSku: target.variantSku,
        productName: target.productName,
        quantity: action.receiveQty,
        unitCost: target.unitCost,
      });
    }
  }

  const allResolved = updatedItems.every(
    (it) => it.receivedQuantity + it.rejectedQuantity >= it.quantity
  );
  const nextStatus = allResolved ? 'received' : 'partial';

  const { warehouseId, warehouseName } = await resolveWarehouse(conn, {
    warehouseId: params.warehouseId || existing.warehouseId || '',
    warehouseName: params.warehouseName || existing.warehouseName || '',
  });

  const updatedPo = await PurchaseOrder.findOneAndUpdate(
    { _id: params.id, status: { $nin: ['received', 'cancelled'] } },
    {
      $set: {
        items: updatedItems,
        status: nextStatus,
        warehouseId,
        warehouseName,
        ...(allResolved ? { receivedAt: new Date() } : {}),
      },
    },
    { new: true }
  ).lean();

  if (!updatedPo) {
    throw new ServiceError(409, 'Purchase order status changed concurrently, please refresh');
  }

  const actor = resolveActorLabel(params.user);
  const batchSuffix = `${String(Date.now()).slice(-6)}${Math.random().toString(36).slice(2, 4).toUpperCase()}`;
  const totalQtyReceived = appliedLines.reduce((sum, l) => sum + l.quantity, 0);

  let receivedValue = 0;
  if (appliedLines.length > 0) {
    receivedValue = await applyPurchaseReceiptSideEffects(conn, {
      poCode: existing.poCode,
      supplierId: existing.supplierId,
      supplierName: existing.supplierName,
      warehouseId,
      warehouseName,
      lines: appliedLines,
      batchSuffix,
      txCode: `PC-${existing.poCode.replace(/^[A-Z0-9]+-/, '')}-${batchSuffix}`,
      movementNoteBuilder: () =>
        params.note ||
        `Nhập kho (${nextStatus === 'received' ? 'hoàn tất' : 'từng phần'}) phiếu ${existing.poCode}`,
      financeNote: `Công nợ nhập hàng (${nextStatus === 'received' ? 'hoàn tất' : 'đợt nhận'}) từ phiếu ${existing.poCode}`,
      auditAction: nextStatus === 'received' ? 'po_received' : 'po_partial_received',
      auditSummary: `Nhận ${totalQtyReceived} SP${totalQtyRejected > 0 ? ` · Loại/Lỗi ${totalQtyRejected} SP` : ''} vào ${warehouseName} cho phiếu ${existing.poCode} (${existing.supplierName}) -> ${nextStatus}`,
      auditActor: actor,
      movementActor: actor,
      financeLogEvent: 'purchasing.receive_finance_sync_failed',
      requestId: params.requestId,
    });
  } else if (totalQtyRejected > 0) {
    await getAuditLogModel(conn)
      .create({
        module: 'products',
        action: nextStatus === 'received' ? 'po_received' : 'po_partial_received',
        summary: `Ghi nhận loại/lỗi ${totalQtyRejected} SP cho phiếu ${existing.poCode} (${existing.supplierName}) -> ${nextStatus}`,
        actor,
        targetCode: existing.poCode,
        severity: 'warning',
      })
      .catch(() => {});
  }

  return {
    item: serializePurchaseOrder(
      updatedPo as unknown as PurchaseOrderDoc & { _id: { toString: () => string } }
    ),
    receivedQuantity: totalQtyReceived,
    rejectedQuantity: totalQtyRejected,
    receivedValue,
  };
}

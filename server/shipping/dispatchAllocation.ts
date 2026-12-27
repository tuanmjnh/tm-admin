/**
 * Pure helper for order-to-dispatch quantity allocation & over-allocation guards.
 * Intentionally free of `server-only` so unit tests can exercise it directly under Node.
 */

export interface OrderLineInput {
  productId?: string;
  sku?: string;
  variantSku?: string;
  productName: string;
  quantity: number;
}

export interface DispatchLineInput {
  productId?: string;
  sku?: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  deliveredQuantity?: number;
}

export interface ExistingDispatchInput {
  _id?: { toString: () => string } | string;
  id?: string;
  status: string;
  items: DispatchLineInput[];
}

export interface OrderLineAllocation {
  key: string;
  productId: string;
  sku: string;
  variantSku: string;
  productName: string;
  orderedQty: number;
  allocatedQty: number;
  deliveredQty: number;
  remainingQty: number;
  undeliveredQty: number;
}

export function buildAllocationLineKey(line: {
  productId?: string;
  sku?: string;
  variantSku?: string;
  productName: string;
}): string {
  const variantSku = (line.variantSku ?? '').trim().toUpperCase();
  const pid = (line.productId ?? '').trim();
  if (pid) return variantSku ? `pid:${pid}|v:${variantSku}` : `pid:${pid}`;
  const sku = (line.sku ?? '').trim().toUpperCase();
  if (sku) return variantSku ? `sku:${sku}|v:${variantSku}` : `sku:${sku}`;
  return variantSku
    ? `name:${line.productName.trim().toLowerCase()}|v:${variantSku}`
    : `name:${line.productName.trim().toLowerCase()}`;
}

export function computeOrderAllocationSummary(
  orderItems: ReadonlyArray<OrderLineInput>,
  existingDispatches: ReadonlyArray<ExistingDispatchInput>,
  excludeDispatchId?: string
): OrderLineAllocation[] {
  const map = new Map<string, OrderLineAllocation>();

  for (const item of orderItems) {
    const key = buildAllocationLineKey(item);
    const existing = map.get(key);
    const qty = Math.max(0, Number(item.quantity ?? 0));
    if (existing) {
      existing.orderedQty += qty;
      existing.remainingQty = Math.max(0, existing.orderedQty - existing.allocatedQty);
      existing.undeliveredQty = Math.max(0, existing.orderedQty - existing.deliveredQty);
    } else {
      map.set(key, {
        key,
        productId: (item.productId ?? '').trim(),
        sku: (item.sku ?? '').trim().toUpperCase(),
        variantSku: (item.variantSku ?? '').trim().toUpperCase(),
        productName: item.productName.trim(),
        orderedQty: qty,
        allocatedQty: 0,
        deliveredQty: 0,
        remainingQty: qty,
        undeliveredQty: qty,
      });
    }
  }

  for (const dispatch of existingDispatches) {
    if (dispatch.status === 'cancelled') continue;
    const dId = dispatch.id ?? (dispatch._id ? String(dispatch._id) : '');
    if (excludeDispatchId && dId && dId === excludeDispatchId) continue;

    const isCompletedStop = dispatch.status === 'delivered' || dispatch.status === 'accepted';
    for (const line of dispatch.items ?? []) {
      const key = buildAllocationLineKey(line);
      const target = map.get(key);
      if (!target) continue;
      const qty = Math.max(0, Number(line.quantity ?? 0));
      const rawDelivered = Math.max(0, Number(line.deliveredQuantity ?? 0));
      const delivered = isCompletedStop
        ? rawDelivered > 0
          ? Math.min(rawDelivered, qty)
          : qty
        : Math.min(rawDelivered, qty);
      // On completed stops, only the actually delivered units consume allocation so
      // shortfalls (e.g. planned 10, customer accepted 7) release 3 units back to remainingQty.
      const effectiveAllocated = isCompletedStop ? delivered : qty;
      target.allocatedQty += effectiveAllocated;
      target.deliveredQty += delivered;
      target.remainingQty = Math.max(0, target.orderedQty - target.allocatedQty);
      target.undeliveredQty = Math.max(0, target.orderedQty - target.deliveredQty);
    }
  }

  return Array.from(map.values());
}

export interface AllocationValidationResult {
  ok: boolean;
  error?: string;
  overAllocated?: Array<{
    productName: string;
    sku: string;
    requested: number;
    remaining: number;
    ordered: number;
  }>;
}

/**
 * Ensures requested quantities in a delivery stop do not exceed remaining unallocated
 * quantities on the linked order.
 */
export function validateDispatchItemAllocation(
  orderItems: ReadonlyArray<OrderLineInput>,
  requestedItems: ReadonlyArray<DispatchLineInput>,
  existingDispatches: ReadonlyArray<ExistingDispatchInput>,
  excludeDispatchId?: string
): AllocationValidationResult {
  if (!orderItems || orderItems.length === 0) {
    return { ok: true };
  }

  const summary = computeOrderAllocationSummary(orderItems, existingDispatches, excludeDispatchId);
  const byKey = new Map(summary.map((s) => [s.key, s]));

  // Aggregate requested quantities per line key (handles duplicate lines in same request)
  const reqTotals = new Map<string, { qty: number; name: string; sku: string }>();
  for (const line of requestedItems) {
    const key = buildAllocationLineKey(line);
    const prev = reqTotals.get(key);
    const qty = Math.max(0, Number(line.quantity ?? 0));
    if (prev) {
      prev.qty += qty;
    } else {
      reqTotals.set(key, {
        qty,
        name: line.productName.trim(),
        sku: (line.sku ?? '').trim().toUpperCase(),
      });
    }
  }

  const overAllocated: NonNullable<AllocationValidationResult['overAllocated']> = [];
  for (const [key, req] of reqTotals.entries()) {
    const orderEntry = byKey.get(key);
    if (!orderEntry) {
      // Allow extra installation accessories not originally in Order.items? Only check matched order items
      continue;
    }
    if (req.qty > orderEntry.remainingQty) {
      overAllocated.push({
        productName: orderEntry.productName,
        sku: orderEntry.sku,
        requested: req.qty,
        remaining: orderEntry.remainingQty,
        ordered: orderEntry.orderedQty,
      });
    }
  }

  if (overAllocated.length > 0) {
    const first = overAllocated[0];
    return {
      ok: false,
      error: `Số lượng phân giao cho "${first.productName}" (${first.requested}) vượt quá số lượng còn lại của đơn (${first.remaining}/${first.ordered}).`,
      overAllocated,
    };
  }

  return { ok: true };
}

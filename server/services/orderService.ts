import { Types, type Connection } from 'mongoose';
import { calculateOrderLineTotal } from '@tuanmjnh/tm-core';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { loadCompatSystemConfig } from '@/server/db/legacyCompat';
import { emitRealtimeEvent } from '@/server/events/realtimeBus';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCustomerModel } from '@/server/models/Customer';
import { getOrderModel, type OrderDoc } from '@/server/models/Order';
import { logServerEvent } from '@/server/observability/logger';
import { pushAdminNotification } from '@/server/services/notificationService';
import {
  ServiceError,
  formatShortDate,
  resolveActorLabel,
  toAuditActor,
  type ServiceActor,
} from '@/server/services/errors';
import { recordOrderIncomeVoucher } from '@/server/services/financeService';
import {
  deductStockBatch,
  incrementStockAndLogMovement,
  resolveWarehouse,
  rollbackDeductedStock,
  writeOrderExportMovements,
  type DeductedStockEntry,
} from '@/server/services/inventoryService';
import {
  generateNextSequentialCode,
  getConfiguredPrefixes,
} from '@/server/services/codeGenerator';
import { roundVnd } from '@/server/models/sharedSchemas';

export function normalizeCompatOrderStatus(raw: unknown): OrderDoc['status'] {
  if (raw === 'delivered') return 'completed';
  if (
    raw === 'pending' ||
    raw === 'confirmed' ||
    raw === 'shipping' ||
    raw === 'completed' ||
    raw === 'cancelled'
  ) {
    return raw;
  }
  return 'pending';
}

export function normalizeCompatOrderChannel(
  rawChannel: unknown,
  rawSource?: unknown
): OrderDoc['channel'] {
  if (rawChannel === 'pos' || rawChannel === 'website' || rawChannel === 'wholesale') {
    return rawChannel;
  }
  if (rawSource === 'tm-site' || rawSource === 'website') {
    return 'website';
  }
  return 'website';
}

export function normalizeCompatOrderItems(rawItems: unknown): OrderDoc['items'] {
  if (!Array.isArray(rawItems)) return [];
  return rawItems.map((entry) => {
    const it = (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>;
    const quantity = Math.max(1, Math.round(Number(it.quantity ?? 1) || 1));
    const unitPrice = Math.max(0, Number(it.unitPrice ?? 0) || 0);
    const baseName =
      typeof it.productName === 'string' && it.productName.trim()
        ? it.productName.trim()
        : typeof it.name === 'string' && it.name.trim()
          ? it.name.trim()
          : typeof it.sku === 'string'
            ? it.sku
            : '';
    const variantLabel =
      typeof it.variantLabel === 'string' ? it.variantLabel.trim() : '';
    const productName =
      typeof it.productName === 'string' && it.productName.trim()
        ? baseName
        : variantLabel && baseName
          ? `${baseName} (${variantLabel})`
          : baseName;
    const variantSku =
      typeof it.variantSku === 'string' ? it.variantSku.trim().toUpperCase() : '';
    const lineTotal =
      typeof it.lineTotal === 'number' && Number.isFinite(it.lineTotal)
        ? roundVnd(it.lineTotal)
        : calculateOrderLineTotal(quantity, unitPrice);
    return {
      productId: typeof it.productId === 'string' ? it.productId : '',
      sku: typeof it.sku === 'string' ? it.sku : '',
      variantSku,
      productName,
      quantity,
      unitPrice,
      lineTotal,
    };
  });
}

export function serializeOrder(doc: OrderDoc & { _id: { toString: () => string } }) {
  const raw = doc as unknown as Record<string, unknown>;
  const shippingAddr =
    raw.shippingAddress && typeof raw.shippingAddress === 'object'
      ? (raw.shippingAddress as Record<string, unknown>)
      : null;
  const items = normalizeCompatOrderItems(raw.items);
  const subtotal =
    typeof raw.subtotal === 'number' && Number.isFinite(raw.subtotal)
      ? raw.subtotal
      : items.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount =
    typeof raw.discount === 'number' && Number.isFinite(raw.discount)
      ? raw.discount
      : typeof raw.discountAmount === 'number' && Number.isFinite(raw.discountAmount)
        ? raw.discountAmount
        : 0;
  const total =
    typeof raw.total === 'number' && Number.isFinite(raw.total)
      ? raw.total
      : typeof raw.grandTotal === 'number' && Number.isFinite(raw.grandTotal)
        ? raw.grandTotal
        : Math.max(0, subtotal - discount);
  const paymentStatus: OrderDoc['paymentStatus'] =
    raw.paymentStatus === 'paid' ||
    raw.paymentStatus === 'partial' ||
    raw.paymentStatus === 'refunded' ||
    raw.paymentStatus === 'unpaid'
      ? raw.paymentStatus
      : 'unpaid';
  const customerPhone =
    typeof raw.customerPhone === 'string' && raw.customerPhone.trim()
      ? raw.customerPhone.trim()
      : typeof raw.phone === 'string' && raw.phone.trim()
        ? raw.phone.trim()
        : typeof shippingAddr?.phone === 'string'
          ? shippingAddr.phone.trim()
          : '';
  const orderCode =
    typeof raw.orderCode === 'string' && raw.orderCode.trim()
      ? raw.orderCode.trim()
      : typeof raw.code === 'string'
        ? raw.code.trim()
        : '';

  const orderType: OrderDoc['orderType'] =
    raw.orderType === 'wholesale' || raw.orderType === 'project_tender'
      ? raw.orderType
      : 'retail';
  const linkedPurchaseOrderIds = Array.isArray(raw.linkedPurchaseOrderIds)
    ? raw.linkedPurchaseOrderIds
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean)
    : [];
  const vatRate =
    typeof raw.vatRate === 'number' && Number.isFinite(raw.vatRate)
      ? Math.min(100, Math.max(0, raw.vatRate))
      : 0;

  const deliveryMode: 'delivery' | 'at_counter' =
    raw.deliveryMode === 'at_counter' ? 'at_counter' : 'delivery';
  const shippingFee =
    typeof raw.shippingFee === 'number' && Number.isFinite(raw.shippingFee)
      ? Math.max(0, raw.shippingFee)
      : 0;
  const paymentMethod: 'cash' | 'bank_transfer' | 'card' | 'cod' =
    raw.paymentMethod === 'bank_transfer' ||
    raw.paymentMethod === 'card' ||
    raw.paymentMethod === 'cod'
      ? raw.paymentMethod
      : 'cash';

  const normalizedShippingAddress = shippingAddr
    ? {
        recipientName:
          typeof shippingAddr.recipientName === 'string' && shippingAddr.recipientName.trim()
            ? shippingAddr.recipientName.trim()
            : typeof shippingAddr.fullName === 'string'
              ? shippingAddr.fullName.trim()
              : '',
        phone: typeof shippingAddr.phone === 'string' ? shippingAddr.phone.trim() : '',
        street: typeof shippingAddr.street === 'string' ? shippingAddr.street.trim() : '',
        ward: typeof shippingAddr.ward === 'string' ? shippingAddr.ward.trim() : '',
        district: typeof shippingAddr.district === 'string' ? shippingAddr.district.trim() : '',
        city:
          typeof shippingAddr.city === 'string' && shippingAddr.city.trim()
            ? shippingAddr.city.trim()
            : typeof shippingAddr.province === 'string'
              ? shippingAddr.province.trim()
              : '',
        country:
          typeof shippingAddr.country === 'string' && shippingAddr.country.trim()
            ? shippingAddr.country.trim()
            : 'Vietnam',
      }
    : undefined;

  return {
    id: doc._id.toString(),
    orderCode,
    customerId: typeof raw.customerId === 'string' ? raw.customerId.trim() : '',
    customerName:
      typeof raw.customerName === 'string' && raw.customerName.trim()
        ? raw.customerName.trim()
        : typeof shippingAddr?.fullName === 'string'
          ? shippingAddr.fullName.trim()
          : '',
    customerPhone,
    customerEmail: typeof raw.customerEmail === 'string' ? raw.customerEmail : '',
    channel: normalizeCompatOrderChannel(raw.channel, raw.source),
    orderType,
    packageCode: typeof raw.packageCode === 'string' ? raw.packageCode.trim() : '',
    investorName: typeof raw.investorName === 'string' ? raw.investorName.trim() : '',
    receivingUnit: typeof raw.receivingUnit === 'string' ? raw.receivingUnit.trim() : '',
    dueDate: typeof raw.dueDate === 'string' ? raw.dueDate.trim() : '',
    vatRate,
    linkedPurchaseOrderIds,
    warehouseId: typeof raw.warehouseId === 'string' ? raw.warehouseId.trim() : '',
    warehouseName: typeof raw.warehouseName === 'string' ? raw.warehouseName.trim() : '',
    deliveryMode,
    shippingFee,
    shippingAddress: normalizedShippingAddress,
    paymentMethod,
    bankInfo: typeof raw.bankInfo === 'string' ? raw.bankInfo.trim() : '',
    items,
    subtotal,
    discount,
    loyaltyPointsUsed:
      typeof raw.loyaltyPointsUsed === 'number' && Number.isFinite(raw.loyaltyPointsUsed)
        ? Math.max(0, Math.round(raw.loyaltyPointsUsed))
        : 0,
    loyaltyPointsEarned:
      typeof raw.loyaltyPointsEarned === 'number' && Number.isFinite(raw.loyaltyPointsEarned)
        ? Math.max(0, Math.round(raw.loyaltyPointsEarned))
        : 0,
    total,
    paidAmount:
      typeof raw.paidAmount === 'number'
        ? raw.paidAmount
        : paymentStatus === 'paid'
          ? total
          : 0,
    paymentStatus,
    status: normalizeCompatOrderStatus(raw.status),
    note: typeof raw.note === 'string' ? raw.note : '',
    createdAt: formatShortDate(doc.createdAt),
  };
}

export const LOYALTY_EARN_VND_PER_POINT = 50_000;
export const LOYALTY_REDEEM_VND_PER_POINT = 500;

export interface CreateOrderInput {
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  channel: 'pos' | 'website' | 'wholesale';
  orderType?: 'retail' | 'wholesale' | 'project_tender';
  packageCode?: string;
  investorName?: string;
  receivingUnit?: string;
  dueDate?: string;
  vatRate?: number;
  linkedPurchaseOrderIds?: string[];
  items: Array<{
    productId?: string;
    sku?: string;
    variantSku?: string;
    productName: string;
    quantity: number;
    unitPrice: number;
  }>;
  discount: number;
  redeemPoints?: number;
  shippingFee?: number;
  deliveryMode?: 'delivery' | 'at_counter';
  shippingAddress?: {
    recipientName?: string;
    phone?: string;
    street?: string;
    ward?: string;
    district?: string;
    city?: string;
    country?: string;
  };
  paymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'cod';
  bankInfo?: string;
  paidAmount?: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  note?: string;
  warehouseId?: string;
  warehouseName?: string;
  idempotencyKey?: string;
  skipIdempotencyReplay?: boolean;
  movementActor?: string;
  movementNotePrefix?: string;
  skipAuditLog?: boolean;
  formatInsufficientStock?: (productName: string) => string;
  user: ServiceActor;
  requestId: string;
}

export async function createOrder(conn: Connection, input: CreateOrderInput) {
  const Order = getOrderModel(conn);
  const deducted: DeductedStockEntry[] = [];
  let redeemedPoints = 0;
  let redeemedCustomerId: string | null = null;

  try {
    if (input.idempotencyKey && !input.skipIdempotencyReplay) {
      const existing = await Order.findOne({ idempotencyKey: input.idempotencyKey }).lean();
      if (existing) {
        return {
          replayed: true,
          item: serializeOrder(
            existing as unknown as OrderDoc & { _id: { toString: () => string } }
          ),
          orderCode: existing.orderCode,
        };
      }
    }

    const computedItems = input.items.map((line) => {
      const unitPrice = roundVnd(line.unitPrice);
      const quantity = Math.max(1, Math.round(line.quantity));
      return {
        productId: line.productId ?? '',
        sku: line.sku ?? '',
        variantSku: (line.variantSku ?? '').trim().toUpperCase(),
        productName: line.productName,
        quantity,
        unitPrice,
        lineTotal: quantity * unitPrice,
      };
    });

    const subtotal = computedItems.reduce((sum, line) => sum + line.lineTotal, 0);
    const baseDiscount = Math.min(roundVnd(input.discount), subtotal);
    const shippingFee = roundVnd(input.shippingFee ?? 0);
    const vatRate = Math.min(100, Math.max(0, Number(input.vatRate ?? 0) || 0));

    const normalizedEmail = input.customerEmail?.trim().toLowerCase() ?? '';
    const normalizedPhone = input.customerPhone?.trim() ?? '';
    const customerMatchConditions: Array<Record<string, unknown>> = [];
    if (input.customerId && Types.ObjectId.isValid(input.customerId)) {
      customerMatchConditions.push({ _id: input.customerId });
    }
    if (normalizedEmail) customerMatchConditions.push({ email: normalizedEmail });
    if (normalizedPhone) customerMatchConditions.push({ phone: normalizedPhone });

    const requestedRedeem = Math.max(0, Math.round(Number(input.redeemPoints ?? 0) || 0));
    if (requestedRedeem > 0 && customerMatchConditions.length > 0) {
      const Customer = getCustomerModel(conn);
      const maxPointsBySubtotal = Math.floor(
        Math.max(0, subtotal - baseDiscount) / LOYALTY_REDEEM_VND_PER_POINT
      );
      if (maxPointsBySubtotal > 0 && typeof Customer.findOne === 'function') {
        const custDoc = await Customer.findOne({ $or: customerMatchConditions })
          .select('_id loyaltyPoints')
          .lean();
        if (custDoc) {
          const availablePoints = Math.max(
            0,
            Number((custDoc as { loyaltyPoints?: number }).loyaltyPoints ?? 0) || 0
          );
          const targetRedeem = Math.min(requestedRedeem, availablePoints, maxPointsBySubtotal);
          if (targetRedeem > 0 && typeof Customer.findOneAndUpdate === 'function') {
            const reservedCust = await Customer.findOneAndUpdate(
              { _id: custDoc._id, loyaltyPoints: { $gte: targetRedeem } },
              { $inc: { loyaltyPoints: -targetRedeem } },
              { new: true }
            ).lean();
            if (!reservedCust) {
              throw new ServiceError(409, 'Insufficient customer loyalty points');
            }
            redeemedPoints = targetRedeem;
            redeemedCustomerId = String(custDoc._id);
          }
        }
      }
    }

    const loyaltyDiscount = redeemedPoints * LOYALTY_REDEEM_VND_PER_POINT;
    const discount = Math.min(subtotal, baseDiscount + loyaltyDiscount);
    const taxableBase = Math.max(0, subtotal - discount);
    const vatAmount = vatRate > 0 ? Math.round((taxableBase * vatRate) / 100) : 0;
    const total = Math.max(0, taxableBase + vatAmount + shippingFee);
    const loyaltyPointsEarned =
      customerMatchConditions.length > 0 && input.status !== 'cancelled'
        ? Math.floor(total / LOYALTY_EARN_VND_PER_POINT)
        : 0;

    let invPolicy = {
      mode: 'full' as 'off' | 'simple' | 'full',
      allowNegativeStock: false,
      autoOutOfStockStatus: true,
      defaultWarehouseId: '',
    };
    try {
      const cfg = await loadCompatSystemConfig(conn);
      if (cfg?.config?.inventory) {
        invPolicy = {
          mode: cfg.config.inventory.mode,
          allowNegativeStock: Boolean(cfg.config.inventory.allowNegativeStock),
          autoOutOfStockStatus: cfg.config.inventory.autoOutOfStockStatus !== false,
          defaultWarehouseId: cfg.config.inventory.defaultWarehouseId || '',
        };
      }
    } catch {
      // Keep safe default full mode when config helper is mocked or unavailable
    }

    let resolvedWarehouseId = input.warehouseId ?? '';
    let resolvedWarehouseName = input.warehouseName ?? '';
    if (invPolicy.mode !== 'off') {
      if (!resolvedWarehouseId && invPolicy.defaultWarehouseId) {
        resolvedWarehouseId = invPolicy.defaultWarehouseId;
      }
      if (!resolvedWarehouseId || !resolvedWarehouseName) {
        try {
          const wh = await resolveWarehouse(conn, {
            warehouseId: resolvedWarehouseId || undefined,
            warehouseName: resolvedWarehouseName || undefined,
          });
          resolvedWarehouseId = wh.warehouseId;
          resolvedWarehouseName = wh.warehouseName;
        } catch {
          // Optional warehouse name lookup
        }
      }

      const batchDeducted = await deductStockBatch(
        conn,
        computedItems,
        input.formatInsufficientStock
          ? (line) => input.formatInsufficientStock!(line.productName)
          : undefined,
        {
          warehouseId: resolvedWarehouseId || undefined,
          warehouseName: resolvedWarehouseName || undefined,
          autoOutOfStockStatus: invPolicy.autoOutOfStockStatus,
          allowNegativeStock: invPolicy.allowNegativeStock,
        }
      );
      deducted.push(...batchDeducted);
    }

    const { orderPrefix } = await getConfiguredPrefixes(conn);
    const orderCode = await generateNextSequentialCode(conn, {
      prefix: orderPrefix,
      collectionName: 'orders',
      codeField: 'orderCode',
    });

    const resolvedPaidAmount =
      typeof input.paidAmount === 'number' && Number.isFinite(input.paidAmount)
        ? Math.min(total, roundVnd(input.paidAmount))
        : input.paymentStatus === 'paid'
          ? total
          : 0;
    const resolvedPaymentStatus: OrderDoc['paymentStatus'] =
      typeof input.paidAmount === 'number' && Number.isFinite(input.paidAmount)
        ? resolvedPaidAmount >= total && total > 0
          ? 'paid'
          : resolvedPaidAmount > 0
            ? 'partial'
            : input.paymentStatus === 'refunded'
              ? 'refunded'
              : 'unpaid'
        : input.paymentStatus;

    const created = await Order.create({
      orderCode,
      customerId: input.customerId ?? '',
      customerName: input.customerName,
      customerPhone: input.customerPhone ?? '',
      customerEmail: input.customerEmail ?? '',
      channel: input.channel,
      orderType: input.orderType ?? 'retail',
      packageCode: input.packageCode ?? '',
      investorName: input.investorName ?? '',
      receivingUnit: input.receivingUnit ?? '',
      dueDate: input.dueDate ?? '',
      vatRate,
      linkedPurchaseOrderIds: input.linkedPurchaseOrderIds ?? [],
      warehouseId: resolvedWarehouseId,
      warehouseName: resolvedWarehouseName,
      deliveryMode: input.deliveryMode ?? 'delivery',
      shippingFee,
      ...(input.shippingAddress ? { shippingAddress: input.shippingAddress } : {}),
      paymentMethod: input.paymentMethod ?? (input.channel === 'pos' ? 'cash' : 'bank_transfer'),
      bankInfo: input.bankInfo ?? '',
      items: computedItems,
      subtotal,
      discount,
      loyaltyPointsUsed: redeemedPoints,
      loyaltyPointsEarned,
      total,
      paidAmount: resolvedPaidAmount,
      paymentStatus: resolvedPaymentStatus,
      status: input.status,
      note: input.note ?? '',
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    });

    if (deducted.length > 0) {
      try {
        await writeOrderExportMovements(conn, {
          deducted,
          orderCode,
          warehouseId: resolvedWarehouseId || undefined,
          actor: input.movementActor || 'Hệ thống',
          noteBuilder: input.movementNotePrefix
            ? () => `${input.movementNotePrefix}${orderCode}`
            : undefined,
        });
      } catch (ledgerErr) {
        logServerEvent('warn', 'orders.stock_ledger.sync_failed', input.requestId, {
          orderCode,
          reason: ledgerErr instanceof Error ? ledgerErr.message : 'unknown',
        });
      }
    }

    if (resolvedPaidAmount > 0) {
      try {
        const voucherMethod =
          input.paymentMethod === 'bank_transfer' || input.paymentMethod === 'card'
            ? input.paymentMethod
            : input.paymentMethod === 'cash'
              ? 'cash'
              : input.channel === 'pos'
                ? 'cash'
                : 'bank_transfer';
        const bankSuffix = input.bankInfo?.trim() ? ` · ${input.bankInfo.trim()}` : '';
        await recordOrderIncomeVoucher(conn, {
          orderCode,
          channel: input.channel,
          customerName: input.customerName,
          amount: resolvedPaidAmount,
          txCode: `PT-${orderCode.replace(/^[A-Z0-9]+-/, '')}`,
          category:
            input.channel === 'pos'
              ? 'Doanh thu POS'
              : resolvedPaymentStatus === 'partial'
                ? 'Thu cọc / từng phần đơn hàng'
                : 'Doanh thu bán hàng',
          paymentMethod: voucherMethod,
          note: `Thu từ đơn ${orderCode}${resolvedPaymentStatus === 'partial' ? ' (thanh toán một phần)' : ''}${bankSuffix}`,
          dedupeByReference: true,
        });
      } catch (finErr) {
        logServerEvent('warn', 'orders.finance_sync_failed', input.requestId, {
          orderCode,
          reason: finErr instanceof Error ? finErr.message : 'unknown',
        });
      }
    }

    if (customerMatchConditions.length > 0) {
      try {
        const Customer = getCustomerModel(conn);
        const incDoc: Record<string, number> = { totalOrders: 1, totalSpent: total };
        if (loyaltyPointsEarned > 0) {
          incDoc.loyaltyPoints = loyaltyPointsEarned;
        }
        await Customer.findOneAndUpdate(
          redeemedCustomerId ? { _id: redeemedCustomerId } : { $or: customerMatchConditions },
          { $inc: incDoc }
        );
      } catch (custErr) {
        logServerEvent('warn', 'orders.customer_sync_failed', input.requestId, {
          orderCode,
          reason: custErr instanceof Error ? custErr.message : 'unknown',
        });
      }
    }

    if (!input.skipAuditLog) {
      await recordAuditLog(conn, {
        user: toAuditActor(input.user),
        module: 'orders',
        action: 'Tạo đơn hàng',
        summary: `${orderCode} · ${input.customerName} (${total.toLocaleString('vi-VN')} ₫)`,
        targetCode: orderCode,
        severity: 'info',
        requestId: input.requestId,
      });
    }

    const serializedOrder = serializeOrder(
      created.toObject() as unknown as OrderDoc & { _id: { toString: () => string } }
    );

    emitRealtimeEvent({
      type: 'order.created',
      payload: {
        id: serializedOrder.id,
        orderCode: serializedOrder.orderCode,
        customerName: serializedOrder.customerName,
        channel: serializedOrder.channel,
        total: serializedOrder.total,
        paymentStatus: serializedOrder.paymentStatus,
        status: serializedOrder.status,
        createdAt: serializedOrder.createdAt,
      },
    });

    await pushAdminNotification(conn, {
      title: `Đơn hàng mới ${orderCode}`,
      message: `${input.customerName} (${input.channel.toUpperCase()}) · ${total.toLocaleString('vi-VN')} ₫`,
      category: 'order',
      severity: 'info',
      actor: resolveActorLabel(input.user),
    });

    for (const entry of deducted) {
      const outOfStock = entry.balanceAfter === 0;
      emitRealtimeEvent({
        type: 'stock.updated',
        payload: {
          productId: entry.productId,
          sku: entry.sku,
          productName: entry.productName,
          quantityDelta: -entry.quantity,
          balanceAfter: entry.balanceAfter,
          outOfStock,
          movementType: 'export',
          referenceCode: orderCode,
        },
      });
      if (outOfStock) {
        emitRealtimeEvent({
          type: 'stock.out_of_stock',
          payload: {
            productId: entry.productId,
            sku: entry.sku,
            productName: entry.productName,
            balanceAfter: 0,
            referenceCode: orderCode,
          },
        });
        await pushAdminNotification(conn, {
          title: `Cảnh báo hết hàng: ${entry.productName}`,
          message: `Sản phẩm ${entry.sku || entry.productName} đã hết tồn kho sau đơn ${orderCode}.`,
          category: 'inventory',
          severity: 'warning',
          actor: resolveActorLabel(input.user),
        });
      }
    }

    return {
      replayed: false,
      item: serializedOrder,
      orderId: created._id.toString(),
      orderCode,
    };
  } catch (err) {
    await rollbackDeductedStock(conn, deducted);
    try {
      if (typeof redeemedPoints === 'number' && redeemedPoints > 0 && redeemedCustomerId) {
        const Customer = getCustomerModel(conn);
        await Customer.findOneAndUpdate(
          { _id: redeemedCustomerId },
          { $inc: { loyaltyPoints: redeemedPoints } }
        );
      }
    } catch {
      // Best-effort rollback
    }

    const mongoCode = (err as { code?: number })?.code;
    if (mongoCode === 11000 && input.idempotencyKey && !input.skipIdempotencyReplay) {
      const winner = await Order.findOne({ idempotencyKey: input.idempotencyKey }).lean();
      if (winner) {
        return {
          replayed: true,
          item: serializeOrder(
            winner as unknown as OrderDoc & { _id: { toString: () => string } }
          ),
          orderCode: winner.orderCode,
        };
      }
    }

    throw err;
  }
}

export async function updateOrder(
  conn: Connection,
  params: {
    id: string;
    patch: {
      status?: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
      paymentStatus?: 'unpaid' | 'partial' | 'paid' | 'refunded';
      orderType?: 'retail' | 'wholesale' | 'project_tender';
      packageCode?: string;
      investorName?: string;
      receivingUnit?: string;
      dueDate?: string;
      vatRate?: number;
      linkedPurchaseOrderIds?: string[];
      deliveryMode?: 'delivery' | 'at_counter';
      shippingFee?: number;
      shippingAddress?: {
        recipientName?: string;
        phone?: string;
        street?: string;
        ward?: string;
        district?: string;
        city?: string;
        country?: string;
      };
      paymentMethod?: 'cash' | 'bank_transfer' | 'card' | 'cod';
      bankInfo?: string;
      note?: string;
    };
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid order identifier');
  }

  const Order = getOrderModel(conn);
  const existing = await Order.findById(params.id).lean();
  if (!existing) {
    throw new ServiceError(404, 'Order not found');
  }

  if (
    existing.status === 'cancelled' &&
    params.patch.status !== undefined &&
    params.patch.status !== 'cancelled'
  ) {
    throw new ServiceError(
      409,
      'Cancelled orders cannot be reopened; create a new order instead'
    );
  }

  const isCancelling =
    existing.status !== 'cancelled' && params.patch.status === 'cancelled';

  const updateDoc: Record<string, unknown> = {};
  if (params.patch.status !== undefined) updateDoc.status = params.patch.status;
  if (params.patch.paymentStatus !== undefined) {
    updateDoc.paymentStatus = params.patch.paymentStatus;
    if (params.patch.paymentStatus === 'paid') {
      updateDoc.paidAmount = existing.total ?? 0;
    } else if (
      params.patch.paymentStatus === 'unpaid' ||
      params.patch.paymentStatus === 'refunded'
    ) {
      updateDoc.paidAmount = 0;
    }
  }
  if (params.patch.orderType !== undefined) updateDoc.orderType = params.patch.orderType;
  if (params.patch.packageCode !== undefined) updateDoc.packageCode = params.patch.packageCode;
  if (params.patch.investorName !== undefined) updateDoc.investorName = params.patch.investorName;
  if (params.patch.receivingUnit !== undefined) updateDoc.receivingUnit = params.patch.receivingUnit;
  if (params.patch.dueDate !== undefined) updateDoc.dueDate = params.patch.dueDate;
  if (params.patch.vatRate !== undefined) {
    updateDoc.vatRate = Math.min(100, Math.max(0, params.patch.vatRate));
  }
  if (params.patch.linkedPurchaseOrderIds !== undefined) {
    updateDoc.linkedPurchaseOrderIds = params.patch.linkedPurchaseOrderIds;
  }
  if (params.patch.deliveryMode !== undefined) updateDoc.deliveryMode = params.patch.deliveryMode;
  if (params.patch.shippingFee !== undefined) updateDoc.shippingFee = params.patch.shippingFee;
  if (params.patch.shippingAddress !== undefined) {
    updateDoc.shippingAddress = params.patch.shippingAddress;
  }
  if (params.patch.paymentMethod !== undefined) updateDoc.paymentMethod = params.patch.paymentMethod;
  if (params.patch.bankInfo !== undefined) updateDoc.bankInfo = params.patch.bankInfo;
  if (params.patch.note !== undefined) updateDoc.note = params.patch.note;

  const updated = await Order.findByIdAndUpdate(
    params.id,
    { $set: updateDoc },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new ServiceError(404, 'Order not found');
  }

  let restoredItems = 0;
  let invModeOnCancel: 'off' | 'simple' | 'full' = 'full';
  if (isCancelling) {
    try {
      const cfg = await loadCompatSystemConfig(conn);
      if (cfg?.config?.inventory?.mode) {
        invModeOnCancel = cfg.config.inventory.mode;
      }
    } catch {
      // Keep default full mode when mocked
    }
  }
  if (isCancelling && invModeOnCancel !== 'off' && Array.isArray(existing.items) && existing.items.length > 0) {
    const { warehouseId, warehouseName } = await resolveWarehouse(conn, {
      warehouseId: existing.warehouseId || undefined,
      warehouseName: existing.warehouseName || undefined,
    });
    const actor = resolveActorLabel(params.user);
    const orderCodeBody = existing.orderCode.replace(/^[A-Z0-9]+-/, '');

    for (let i = 0; i < existing.items.length; i++) {
      const line = existing.items[i];
      if (!line.productId || !Types.ObjectId.isValid(line.productId) || line.quantity <= 0) {
        continue;
      }
      const restored = await incrementStockAndLogMovement(conn, {
        productId: line.productId,
        sku: line.sku,
        variantSku: line.variantSku,
        productName: line.productName,
        quantity: line.quantity,
        movementCode: `NK-HUY-${orderCodeBody}-${i + 1}`,
        warehouseId,
        warehouseName,
        referenceCode: existing.orderCode,
        note: `Hoàn kho tự động do hủy đơn ${existing.orderCode}`,
        actor,
      });
      if (restored) restoredItems++;
    }

    if (restoredItems > 0) {
      await getAuditLogModel(conn).create({
        module: 'orders',
        action: 'order_cancelled_stock_restored',
        summary: `Hủy đơn ${existing.orderCode} và hoàn kho ${restoredItems} dòng sản phẩm`,
        actor,
        targetCode: existing.orderCode,
        severity: 'warning',
      });
    }
  }

  if (isCancelling) {
    try {
      const matchConds: Array<Record<string, unknown>> = [];
      if (existing.customerId && Types.ObjectId.isValid(existing.customerId)) {
        matchConds.push({ _id: existing.customerId });
      }
      if (existing.customerEmail?.trim()) {
        matchConds.push({ email: existing.customerEmail.trim().toLowerCase() });
      }
      if (existing.customerPhone?.trim()) {
        matchConds.push({ phone: existing.customerPhone.trim() });
      }
      if (matchConds.length > 0) {
        const Customer = getCustomerModel(conn);
        if (typeof Customer.findOne === 'function' && typeof Customer.findOneAndUpdate === 'function') {
          const cust = await Customer.findOne({ $or: matchConds })
            .select('_id totalOrders totalSpent loyaltyPoints')
            .lean();
          if (cust) {
            const c = cust as unknown as {
              _id: unknown;
              totalOrders?: number;
              totalSpent?: number;
              loyaltyPoints?: number;
            };
            const usedPts = Math.max(0, Number(existing.loyaltyPointsUsed ?? 0) || 0);
            const earnedPts = Math.max(0, Number(existing.loyaltyPointsEarned ?? 0) || 0);
            const nextOrders = Math.max(0, (c.totalOrders ?? 0) - 1);
            const nextSpent = Math.max(0, (c.totalSpent ?? 0) - (existing.total ?? 0));
            const nextPoints = Math.max(0, (c.loyaltyPoints ?? 0) + usedPts - earnedPts);
            await Customer.findOneAndUpdate(
              { _id: String(c._id) },
              {
                $set: {
                  totalOrders: nextOrders,
                  totalSpent: nextSpent,
                  loyaltyPoints: nextPoints,
                },
              }
            );
          }
        }
      }
    } catch (custErr) {
      logServerEvent('warn', 'orders.customer_cancel_sync_failed', params.requestId, {
        orderCode: existing.orderCode,
        reason: custErr instanceof Error ? custErr.message : 'unknown',
      });
    }
  }

  const doc = updated as unknown as OrderDoc & { _id: { toString: () => string } };
  const becamePaid =
    existing.paymentStatus !== 'paid' &&
    params.patch.paymentStatus === 'paid' &&
    doc.status !== 'cancelled' &&
    (doc.total ?? 0) > 0;

  if (becamePaid) {
    try {
      const previouslyPaid =
        typeof existing.paidAmount === 'number' ? Math.max(0, existing.paidAmount) : 0;
      const remainingDelta = Math.max(0, (doc.total ?? 0) - previouslyPaid);
      const orderCodeBody = doc.orderCode.replace(/^DH-/, '');

      if (existing.paymentStatus === 'partial' && remainingDelta > 0) {
        const suffix = String(Date.now()).slice(-4);
        await recordOrderIncomeVoucher(conn, {
          orderCode: doc.orderCode,
          channel: doc.channel,
          customerName: doc.customerName,
          amount: remainingDelta,
          txCode: `PT-${orderCodeBody}-${suffix}`,
          category: doc.channel === 'pos' ? 'Doanh thu POS' : 'Thu công nợ đơn hàng',
          note: `Tất toán phần còn lại của đơn ${doc.orderCode}`,
        });
      } else {
        await recordOrderIncomeVoucher(conn, {
          orderCode: doc.orderCode,
          channel: doc.channel,
          customerName: doc.customerName,
          amount: doc.total,
          txCode: `PT-${orderCodeBody}`,
          category: doc.channel === 'pos' ? 'Doanh thu POS' : 'Doanh thu bán hàng',
          note: `Thu tự động khi xác nhận thanh toán đơn ${doc.orderCode}`,
          dedupeByReference: true,
        });
      }
    } catch (finErr) {
      logServerEvent('warn', 'orders.finance_sync_failed', params.requestId, {
        orderCode: doc.orderCode,
        reason: finErr instanceof Error ? finErr.message : 'unknown',
      });
    }
  }

  const serializedUpdated = serializeOrder(doc);
  emitRealtimeEvent({
    type: 'order.updated',
    payload: {
      id: serializedUpdated.id,
      orderCode: serializedUpdated.orderCode,
      status: serializedUpdated.status,
      paymentStatus: serializedUpdated.paymentStatus,
      stockRestoredCount: restoredItems,
    },
  });

  return {
    stockRestoredCount: restoredItems,
    item: serializedUpdated,
  };
}

export async function bulkUpdateOrders(
  conn: Connection,
  params: {
    action: 'set_status' | 'set_payment';
    ids: string[];
    status?: 'pending' | 'confirmed' | 'shipping' | 'completed';
    paymentStatus?: 'unpaid' | 'partial' | 'paid' | 'refunded';
    user: ServiceActor;
  }
) {
  const Order = getOrderModel(conn);
  const AuditLog = getAuditLogModel(conn);
  const uniqueIds = Array.from(new Set(params.ids));
  const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));

  const filter = {
    _id: { $in: objectIds },
    status: { $ne: 'cancelled' as const },
  };

  const updateDoc =
    params.action === 'set_status'
      ? params.status === 'completed'
        ? { $set: { status: 'completed', paymentStatus: 'paid' } }
        : { $set: { status: params.status } }
      : { $set: { paymentStatus: params.paymentStatus } };

  const res = await Order.updateMany(filter, updateDoc);
  const updatedDocs = await Order.find({ _id: { $in: objectIds } }).lean();

  try {
    await AuditLog.create({
      actor: resolveActorLabel(params.user),
      module: 'orders',
      action:
        params.action === 'set_status' ? 'bulk_set_order_status' : 'bulk_set_order_payment',
      targetCode: `BULK-${res.modifiedCount}`,
      summary:
        params.action === 'set_status'
          ? `Updated order status to "${params.status}" for ${res.modifiedCount} orders`
          : `Updated payment status to "${params.paymentStatus}" for ${res.modifiedCount} orders`,
      severity: 'info',
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    action: params.action,
    affectedCount: res.modifiedCount,
    items: updatedDocs.map((d) =>
      serializeOrder(d as unknown as OrderDoc & { _id: { toString: () => string } })
    ),
  };
}

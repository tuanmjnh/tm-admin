import { Types, type Connection } from 'mongoose';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getProductModel } from '@/server/models/Product';
import { getQuotationModel, serializeQuotation } from '@/server/models/Quotation';
import {
  ServiceError,
  resolveActorLabel,
  type ServiceActor,
} from '@/server/services/errors';
import { createOrder } from '@/server/services/orderService';

export interface QuotationLineInput {
  productId?: string;
  sku?: string;
  productName: string;
  uom?: string;
  thumbnail?: string;
  costPrice: number;
  unitPrice: number;
  quantity: number;
  note?: string;
}

function parseValidUntil(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function enrichQuotationItemsFromCatalog(
  conn: Connection,
  items: QuotationLineInput[]
) {
  const Product = getProductModel(conn);
  const productIds = Array.from(
    new Set(
      items
        .map((it) => it.productId)
        .filter((pid): pid is string => Boolean(pid && Types.ObjectId.isValid(pid)))
    )
  );
  const productMap = new Map<
    string,
    { costPrice: number; uom: string; thumbnail: string; sku: string }
  >();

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

  return items.map((line) => {
    const catalog = line.productId ? productMap.get(line.productId) : undefined;
    const costPrice = line.costPrice > 0 ? line.costPrice : (catalog?.costPrice ?? 0);
    return {
      productId: line.productId ?? '',
      sku: line.sku || catalog?.sku || '',
      productName: line.productName,
      uom: line.uom || catalog?.uom || '',
      thumbnail: line.thumbnail || catalog?.thumbnail || '',
      costPrice,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.quantity * line.unitPrice,
      note: line.note ?? '',
    };
  });
}

function computeQuotationTotals(
  items: Array<{ lineTotal: number; costPrice?: number; quantity: number }>,
  rawDiscount: number,
  shippingFee: number
) {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const discount = Math.min(rawDiscount, subtotal);
  const total = Math.max(0, subtotal - discount + shippingFee);
  const estimatedCost = items.reduce(
    (sum, item) => sum + (item.costPrice ?? 0) * item.quantity,
    0
  );
  const estimatedProfit = total - estimatedCost;
  return { subtotal, discount, shippingFee, total, estimatedCost, estimatedProfit };
}

export async function createQuotation(
  conn: Connection,
  params: {
    data: {
      title?: string;
      customerId?: string;
      customerName: string;
      customerPhone?: string;
      customerEmail: string;
      hubUserId?: string;
      channel: 'admin' | 'portal';
      status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
      validUntil?: string | null;
      warehouseId?: string;
      items: QuotationLineInput[];
      discount: number;
      shippingFee: number;
      customerNote?: string;
      note?: string;
      adminNote?: string;
      internalNote?: string;
    };
    user: ServiceActor;
  }
) {
  const Quotation = getQuotationModel(conn);
  const data = params.data;
  const computedItems = await enrichQuotationItemsFromCatalog(conn, data.items);
  const totals = computeQuotationTotals(computedItems, data.discount, data.shippingFee);

  const now = new Date();
  const code = `BG-${now.getFullYear().toString().slice(-2)}${String(
    now.getMonth() + 1
  ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const actor = resolveActorLabel(params.user, 'Admin');

  let created;
  try {
    created = await Quotation.create({
      code,
      title: data.title,
      version: 1,
      customerId: data.customerId,
      customerName: data.customerName,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail.toLowerCase(),
      hubUserId: data.hubUserId,
      channel: data.channel,
      status: data.status,
      validUntil: parseValidUntil(data.validUntil),
      warehouseId: data.warehouseId,
      items: computedItems,
      ...totals,
      customerNote: data.customerNote || data.note,
      adminNote: data.adminNote,
      internalNote: data.internalNote,
      createdBy: actor,
      isDeleted: false,
    });
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      throw new ServiceError(409, 'Duplicate quotation code');
    }
    throw err;
  }

  await getAuditLogModel(conn)
    .create({
      module: 'orders',
      action: 'quotation_created',
      summary: `Tạo báo giá ${code} cho ${data.customerName} (${computedItems.length} dòng · ${totals.total.toLocaleString('vi-VN')}đ)`,
      actor,
      targetCode: code,
      severity: 'info',
    })
    .catch(() => {});

  return serializeQuotation(
    created.toObject() as unknown as Record<string, unknown> & { _id: { toString: () => string } }
  );
}

export async function updateQuotation(
  conn: Connection,
  params: {
    id: string;
    data: {
      title?: string;
      customerId?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
      hubUserId?: string;
      status?: 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired' | 'converted';
      validUntil?: string | null;
      warehouseId?: string;
      items?: QuotationLineInput[];
      discount?: number;
      shippingFee?: number;
      customerNote?: string;
      note?: string;
      adminNote?: string;
      internalNote?: string;
    };
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid quotation ID');
  }

  const Quotation = getQuotationModel(conn);
  const existing = await Quotation.findOne({ _id: params.id, isDeleted: { $ne: true } }).lean();
  if (!existing) {
    throw new ServiceError(404, 'Quotation not found');
  }
  if (existing.status === 'converted') {
    throw new ServiceError(409, 'Converted quotations cannot be modified');
  }

  const data = params.data;
  const updateSet: Record<string, unknown> = {};

  if (data.title !== undefined) updateSet.title = data.title;
  if (data.customerId !== undefined) updateSet.customerId = data.customerId;
  if (data.customerName !== undefined) updateSet.customerName = data.customerName;
  if (data.customerPhone !== undefined) updateSet.customerPhone = data.customerPhone;
  if (data.customerEmail !== undefined) updateSet.customerEmail = data.customerEmail.toLowerCase();
  if (data.hubUserId !== undefined) updateSet.hubUserId = data.hubUserId;
  if (data.status !== undefined) updateSet.status = data.status;
  if (data.validUntil !== undefined) updateSet.validUntil = parseValidUntil(data.validUntil);
  if (data.warehouseId !== undefined) updateSet.warehouseId = data.warehouseId;
  if (data.customerNote !== undefined) {
    updateSet.customerNote = data.customerNote;
  } else if (data.note !== undefined) {
    updateSet.customerNote = data.note;
  }
  if (data.adminNote !== undefined) updateSet.adminNote = data.adminNote;
  if (data.internalNote !== undefined) updateSet.internalNote = data.internalNote;

  const shouldRecomputeTotals =
    data.items !== undefined || data.discount !== undefined || data.shippingFee !== undefined;

  if (shouldRecomputeTotals) {
    const computedItems =
      data.items !== undefined
        ? await enrichQuotationItemsFromCatalog(conn, data.items)
        : (existing.items ?? []);
    if (data.items !== undefined) {
      updateSet.items = computedItems;
    }

    const rawDiscount = data.discount !== undefined ? data.discount : (existing.discount ?? 0);
    const shippingFee =
      data.shippingFee !== undefined ? data.shippingFee : (existing.shippingFee ?? 0);
    const totals = computeQuotationTotals(computedItems, rawDiscount, shippingFee);

    updateSet.subtotal = totals.subtotal;
    updateSet.discount = totals.discount;
    updateSet.shippingFee = totals.shippingFee;
    updateSet.total = totals.total;
    updateSet.estimatedCost = totals.estimatedCost;
    updateSet.estimatedProfit = totals.estimatedProfit;
    updateSet.version = (existing.version ?? 1) + 1;
  }

  const updated = await Quotation.findByIdAndUpdate(
    params.id,
    { $set: updateSet },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new ServiceError(404, 'Quotation not found');
  }

  return serializeQuotation(
    updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
  );
}

export async function convertQuotationToOrder(
  conn: Connection,
  params: {
    id: string;
    user: ServiceActor;
    requestId: string;
  }
) {
  if (!Types.ObjectId.isValid(params.id)) {
    throw new ServiceError(400, 'Invalid quotation ID');
  }

  const Quotation = getQuotationModel(conn);
  const existingBeforeClaim = await Quotation.findOne({
    _id: params.id,
    isDeleted: { $ne: true },
  }).lean();

  if (!existingBeforeClaim) {
    throw new ServiceError(404, 'Quotation not found');
  }
  if (
    existingBeforeClaim.status === 'converted' ||
    existingBeforeClaim.status === 'rejected' ||
    existingBeforeClaim.status === 'expired'
  ) {
    throw new ServiceError(409, 'Quotation is already converted, rejected, or expired');
  }

  const previousStatus = existingBeforeClaim.status;
  const claimed = await Quotation.findOneAndUpdate(
    {
      _id: params.id,
      isDeleted: { $ne: true },
      status: { $nin: ['converted', 'rejected', 'expired'] },
    },
    { $set: { status: 'converted' } },
    { new: true }
  ).lean();

  if (!claimed) {
    throw new ServiceError(409, 'Quotation is already converted or unavailable');
  }

  const rollbackQuotationClaim = async () => {
    await Quotation.findByIdAndUpdate(params.id, {
      $set: { status: previousStatus, convertedOrderId: '', convertedOrderCode: '' },
    }).catch(() => {});
  };

  try {
    const orderItems = (claimed.items ?? []).map((line) => ({
      productId: line.productId ?? '',
      sku: line.sku ?? '',
      productName: line.productName,
      quantity: Math.max(1, line.quantity),
      unitPrice: Math.max(0, line.unitPrice),
    }));

    if (orderItems.length === 0) {
      throw new ServiceError(400, 'Quotation has no line items to convert');
    }

    const actor = resolveActorLabel(params.user, 'Admin');
    const orderResult = await createOrder(conn, {
      customerId: claimed.customerId,
      customerName: claimed.customerName,
      customerPhone: claimed.customerPhone ?? '',
      customerEmail: claimed.customerEmail ?? '',
      channel: 'wholesale',
      items: orderItems,
      discount: claimed.discount ?? 0,
      shippingFee: claimed.shippingFee ?? 0,
      paymentStatus: 'unpaid',
      status: 'confirmed',
      note: [`Chuyển từ báo giá ${claimed.code}`, claimed.customerNote, claimed.adminNote]
        .filter(Boolean)
        .join(' · '),
      warehouseId: claimed.warehouseId,
      idempotencyKey: `quotation-${params.id}`,
      skipIdempotencyReplay: true,
      movementActor: actor,
      movementNotePrefix: `Xuất bán từ báo giá ${claimed.code} -> đơn `,
      skipAuditLog: true,
      formatInsufficientStock: (name) => `Insufficient inventory for ${name}`,
      user: params.user,
      requestId: params.requestId,
    });

    const updatedQuotation = await Quotation.findByIdAndUpdate(
      params.id,
      {
        $set: {
          status: 'converted',
          convertedOrderId: orderResult.orderId ?? orderResult.item.id,
          convertedOrderCode: orderResult.orderCode,
          convertedAt: new Date(),
        },
      },
      { new: true }
    ).lean();

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: 'quotation_converted',
        summary: `Chuyển báo giá ${claimed.code} thành đơn hàng ${orderResult.orderCode} (${claimed.customerName})`,
        actor,
        targetCode: orderResult.orderCode,
        severity: 'info',
      })
      .catch(() => {});

    return {
      quotation: serializeQuotation(
        (updatedQuotation ?? claimed) as unknown as Record<string, unknown> & {
          _id: { toString: () => string };
        }
      ),
      order: orderResult.item,
    };
  } catch (err) {
    await rollbackQuotationClaim();
    throw err;
  }
}

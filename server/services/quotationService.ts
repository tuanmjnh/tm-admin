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
import { generateNextSequentialCode } from '@/server/services/codeGenerator';
import { roundVnd } from '@/server/models/sharedSchemas';

export interface QuotationLineInput {
  productId?: string;
  sku?: string;
  variantSku?: string;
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
    const costPrice = line.costPrice > 0 ? roundVnd(line.costPrice) : roundVnd(catalog?.costPrice ?? 0);
    const unitPrice = roundVnd(line.unitPrice);
    const quantity = Math.max(1, Math.round(line.quantity));
    return {
      productId: line.productId ?? '',
      sku: line.sku || catalog?.sku || '',
      variantSku: (line.variantSku ?? '').trim().toUpperCase(),
      productName: line.productName,
      uom: line.uom || catalog?.uom || '',
      thumbnail: line.thumbnail || catalog?.thumbnail || '',
      costPrice,
      unitPrice,
      quantity,
      lineTotal: quantity * unitPrice,
      note: line.note ?? '',
    };
  });
}

function computeQuotationTotals(
  items: Array<{ lineTotal: number; costPrice?: number; quantity: number }>,
  rawDiscount: number,
  rawShippingFee: number,
  rawVatRate = 0
) {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const discount = Math.min(roundVnd(rawDiscount), subtotal);
  const shippingFee = roundVnd(rawShippingFee);
  const vatRate = Math.min(100, Math.max(0, Number(rawVatRate ?? 0) || 0));
  const taxableBase = Math.max(0, subtotal - discount);
  const vatAmount = vatRate > 0 ? Math.round((taxableBase * vatRate) / 100) : 0;
  const total = Math.max(0, taxableBase + vatAmount + shippingFee);
  const estimatedCost = items.reduce(
    (sum, item) => sum + roundVnd(item.costPrice ?? 0) * item.quantity,
    0
  );
  const estimatedProfit = taxableBase - estimatedCost;
  return { subtotal, discount, shippingFee, vatRate, total, estimatedCost, estimatedProfit };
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
      orderType?: 'retail' | 'wholesale' | 'project_tender';
      packageCode?: string;
      investorName?: string;
      receivingUnit?: string;
      vatRate?: number;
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
  const totals = computeQuotationTotals(
    computedItems,
    data.discount,
    data.shippingFee,
    data.vatRate ?? 0
  );

  const code = await generateNextSequentialCode(conn, {
    prefix: 'BG-',
    collectionName: 'quotations',
    codeField: 'code',
  });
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
      orderType: data.orderType ?? 'wholesale',
      packageCode: data.packageCode ?? '',
      investorName: data.investorName ?? '',
      receivingUnit: data.receivingUnit ?? '',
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
      orderType?: 'retail' | 'wholesale' | 'project_tender';
      packageCode?: string;
      investorName?: string;
      receivingUnit?: string;
      vatRate?: number;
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
  if (data.orderType !== undefined) updateSet.orderType = data.orderType;
  if (data.packageCode !== undefined) updateSet.packageCode = data.packageCode;
  if (data.investorName !== undefined) updateSet.investorName = data.investorName;
  if (data.receivingUnit !== undefined) updateSet.receivingUnit = data.receivingUnit;
  if (data.vatRate !== undefined) updateSet.vatRate = data.vatRate;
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
    data.items !== undefined ||
    data.discount !== undefined ||
    data.shippingFee !== undefined ||
    data.vatRate !== undefined;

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
    const vatRate =
      data.vatRate !== undefined ? data.vatRate : (existing.vatRate ?? 0);
    const totals = computeQuotationTotals(computedItems, rawDiscount, shippingFee, vatRate);

    updateSet.subtotal = totals.subtotal;
    updateSet.discount = totals.discount;
    updateSet.shippingFee = totals.shippingFee;
    updateSet.vatRate = totals.vatRate;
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
      variantSku: line.variantSku ?? '',
      productName: line.productName,
      quantity: Math.max(1, line.quantity),
      unitPrice: Math.max(0, line.unitPrice),
    }));

    if (orderItems.length === 0) {
      throw new ServiceError(400, 'Quotation has no line items to convert');
    }

    const actor = resolveActorLabel(params.user, 'Admin');
    const resolvedOrderType =
      claimed.orderType === 'retail' || claimed.orderType === 'project_tender'
        ? claimed.orderType
        : 'wholesale';
    const orderResult = await createOrder(conn, {
      customerId: claimed.customerId,
      customerName: claimed.customerName,
      customerPhone: claimed.customerPhone ?? '',
      customerEmail: claimed.customerEmail ?? '',
      channel: resolvedOrderType === 'retail' ? 'pos' : 'wholesale',
      orderType: resolvedOrderType,
      packageCode: claimed.packageCode ?? '',
      investorName: claimed.investorName ?? '',
      receivingUnit: claimed.receivingUnit ?? '',
      vatRate: claimed.vatRate ?? 0,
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

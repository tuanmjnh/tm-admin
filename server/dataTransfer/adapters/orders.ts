import 'server-only';
import { getOrderModel, type OrderDoc, type OrderItemDoc } from '@/server/models/Order';
import { ImportRowError, type DataFieldDef, type DataRow, type EntityAdapter } from '../types';
import { asEnum, asInt, asNumber, asText } from './shared';

const ORDER_TYPES = ['retail', 'project_tender'] as const;
const ORDER_CHANNELS = ['pos', 'web', 'zalo', 'shopee'] as const;
const ORDER_STATUSES = ['pending', 'confirmed', 'shipping', 'completed', 'cancelled'] as const;
const PAYMENT_STATUSES = ['unpaid', 'partial', 'paid', 'refunded'] as const;
const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cod'] as const;

const FIELDS: readonly DataFieldDef[] = [
  { key: 'orderCode', label: { vi: 'Mã đơn hàng', en: 'Order Code' }, required: true },
  { key: 'orderType', label: { vi: 'Loại đơn (retail|project_tender)', en: 'Order Type' } },
  { key: 'packageCode', label: { vi: 'Mã gói thầu', en: 'Tender / Package Code' } },
  { key: 'investorName', label: { vi: 'Chủ đầu tư', en: 'Investor Name' } },
  { key: 'receivingUnit', label: { vi: 'Đơn vị thụ hưởng', en: 'Receiving Unit' } },
  { key: 'dueDate', label: { vi: 'Hạn bàn giao (YYYY-MM-DD)', en: 'Due Date' } },
  { key: 'customerName', label: { vi: 'Tên khách hàng', en: 'Customer Name' }, required: true },
  { key: 'customerPhone', label: { vi: 'Số điện thoại', en: 'Customer Phone' } },
  { key: 'customerEmail', label: { vi: 'Email', en: 'Customer Email' } },
  { key: 'shippingAddress', label: { vi: 'Địa chỉ giao hàng', en: 'Shipping Address' } },
  { key: 'channel', label: { vi: 'Kênh bán', en: 'Channel' } },
  { key: 'status', label: { vi: 'Trạng thái đơn', en: 'Status' } },
  { key: 'paymentStatus', label: { vi: 'Trạng thái TT', en: 'Payment Status' } },
  { key: 'paymentMethod', label: { vi: 'Phương thức TT', en: 'Payment Method' } },
  { key: 'vatRate', label: { vi: 'Thuế VAT (%)', en: 'VAT (%)' } },
  { key: 'discount', label: { vi: 'Giảm giá', en: 'Discount' } },
  { key: 'shippingFee', label: { vi: 'Phí vận chuyển', en: 'Shipping Fee' } },
  { key: 'paidAmount', label: { vi: 'Đã thanh toán', en: 'Paid Amount' } },
  { key: 'sku', label: { vi: 'Mã SKU (dòng hàng)', en: 'Line SKU' } },
  { key: 'productName', label: { vi: 'Tên hàng hóa (dòng hàng)', en: 'Line Product Name' } },
  { key: 'quantity', label: { vi: 'Số lượng', en: 'Quantity' } },
  { key: 'unitPrice', label: { vi: 'Đơn giá', en: 'Unit Price' } },
  { key: 'itemsJson', label: { vi: 'Danh sách hàng (JSON)', en: 'Items JSON' } },
  { key: 'note', label: { vi: 'Ghi chú', en: 'Note' } },
];

function parseOrderItems(row: DataRow): OrderItemDoc[] {
  const jsonText = asText(row.itemsJson);
  if (jsonText) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText) as unknown;
    } catch {
      throw new ImportRowError('itemsJson phải là mảng JSON hợp lệ');
    }
    if (!Array.isArray(parsed)) {
      throw new ImportRowError('itemsJson phải là mảng JSON hợp lệ');
    }
    const items: OrderItemDoc[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const productName = asText(rec.productName || rec.name);
      if (!productName) continue;
      const quantity = Math.max(1, asInt(rec.quantity, 1));
      const unitPrice = Math.max(0, asNumber(rec.unitPrice ?? rec.price, 0));
      items.push({
        productId: asText(rec.productId),
        sku: asText(rec.sku).toUpperCase(),
        productName,
        quantity,
        unitPrice,
        lineTotal: Math.round(quantity * unitPrice),
      });
    }
    return items;
  }

  const productName = asText(row.productName);
  const sku = asText(row.sku).toUpperCase();
  if (productName || sku) {
    const quantity = Math.max(1, asInt(row.quantity, 1));
    const unitPrice = Math.max(0, asNumber(row.unitPrice, 0));
    return [
      {
        productId: '',
        sku,
        productName: productName || sku,
        quantity,
        unitPrice,
        lineTotal: Math.round(quantity * unitPrice),
      },
    ];
  }

  return [];
}

function computeTotals(
  items: OrderItemDoc[],
  discount: number,
  shippingFee: number,
  vatRate: number
) {
  const subtotal = items.reduce((sum, item) => sum + Math.round(item.quantity * item.unitPrice), 0);
  const base = Math.max(0, subtotal - discount + shippingFee);
  const vatAmount = vatRate > 0 ? Math.round((base * vatRate) / 100) : 0;
  return { subtotal, total: base + vatAmount };
}

export const ordersAdapter: EntityAdapter = {
  key: 'orders',
  module: 'orders',
  title: { vi: 'Đơn hàng & Gói thầu dự án', en: 'Orders & Project Tenders' },
  description: {
    vi: 'Nhập/xuất đơn hàng bán lẻ và gói thầu dự án (hỗ trợ gom nhiều dòng hàng cùng mã đơn từ Excel nhiều sheet)',
    en: 'Import/export retail and project tender orders (merges multiple line rows sharing an orderCode across Excel sheets)',
  },
  fields: FIELDS,
  sampleRows: [
    {
      orderCode: 'DA-2026-001',
      orderType: 'project_tender',
      packageCode: 'GT-NOITHAT-01',
      investorName: 'Ban QLDA Huyện Mù Cang Chải',
      receivingUnit: 'Trường PTDTBT THCS Xã A',
      dueDate: '2026-12-30',
      customerName: 'Ban QLDA Huyện Mù Cang Chải',
      customerPhone: '0912345678',
      customerEmail: '',
      shippingAddress: 'Xã A, Huyện Mù Cang Chải, Yên Bái',
      channel: 'web',
      status: 'confirmed',
      paymentStatus: 'partial',
      paymentMethod: 'bank_transfer',
      vatRate: 8,
      discount: 0,
      shippingFee: 0,
      paidAmount: 25000000,
      sku: 'BAN-HS-01',
      productName: 'Bộ bàn ghế học sinh 2 chỗ ngồi',
      quantity: 40,
      unitPrice: 1250000,
      itemsJson: '',
      note: 'Bàn giao lắp đặt tại điểm trường chính',
    },
  ],
  async exportRows(conn): Promise<DataRow[]> {
    const Order = getOrderModel(conn);
    const docs = await Order.find({}).sort({ createdAt: -1 }).limit(3000).lean();
    return docs.map((doc) => {
      const addr = doc.shippingAddress;
      const addrText = addr
        ? [addr.street, addr.ward, addr.district, addr.city].filter(Boolean).join(', ')
        : '';
      const firstItem = doc.items?.[0];
      return {
        orderCode: doc.orderCode ?? '',
        orderType: doc.orderType ?? 'retail',
        packageCode: doc.packageCode ?? '',
        investorName: doc.investorName ?? '',
        receivingUnit: doc.receivingUnit ?? '',
        dueDate: doc.dueDate ?? '',
        customerName: doc.customerName ?? '',
        customerPhone: doc.customerPhone ?? '',
        customerEmail: doc.customerEmail ?? '',
        shippingAddress: addrText,
        channel: doc.channel ?? 'web',
        status: doc.status ?? 'pending',
        paymentStatus: doc.paymentStatus ?? 'unpaid',
        paymentMethod: doc.paymentMethod ?? 'bank_transfer',
        vatRate: doc.vatRate ?? 0,
        discount: doc.discount ?? 0,
        shippingFee: doc.shippingFee ?? 0,
        paidAmount: doc.paidAmount ?? 0,
        sku: firstItem?.sku ?? '',
        productName: firstItem?.productName ?? '',
        quantity: firstItem?.quantity ?? 0,
        unitPrice: firstItem?.unitPrice ?? 0,
        itemsJson: JSON.stringify(doc.items ?? []),
        note: doc.note ?? '',
      };
    });
  },
  normalize(row) {
    const orderCode = asText(row.orderCode).toUpperCase();
    const customerName = asText(row.customerName) || asText(row.investorName);
    if (!orderCode) throw new ImportRowError('Thiếu mã đơn hàng (orderCode)');
    if (!customerName) {
      throw new ImportRowError('Thiếu tên khách hàng / chủ đầu tư (customerName)');
    }

    const items = parseOrderItems(row);
    if (items.length === 0) {
      throw new ImportRowError('Thiếu danh sách hàng hóa (itemsJson hoặc productName + quantity)');
    }

    const hasTenderMeta = Boolean(
      asText(row.packageCode) || asText(row.investorName) || asText(row.receivingUnit)
    );
    const orderType = asEnum(
      row.orderType,
      ORDER_TYPES,
      hasTenderMeta ? 'project_tender' : 'retail',
      'Loại đơn hàng'
    );
    const channel = asEnum(row.channel, ORDER_CHANNELS, 'web', 'Kênh bán');
    const status = asEnum(row.status, ORDER_STATUSES, 'pending', 'Trạng thái đơn');
    const paymentMethod = asEnum(
      row.paymentMethod,
      PAYMENT_METHODS,
      orderType === 'project_tender' ? 'bank_transfer' : 'cash',
      'Phương thức thanh toán'
    );
    const vatRate = Math.min(100, Math.max(0, asNumber(row.vatRate, 0)));
    const discount = Math.max(0, asNumber(row.discount, 0));
    const shippingFee = Math.max(0, asNumber(row.shippingFee, 0));
    const paidAmount = Math.max(0, asNumber(row.paidAmount, 0));
    const { subtotal, total } = computeTotals(items, discount, shippingFee, vatRate);
    const defaultPayStatus =
      paidAmount >= total && total > 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
    const paymentStatus = asEnum(
      row.paymentStatus,
      PAYMENT_STATUSES,
      defaultPayStatus,
      'Trạng thái thanh toán'
    );

    const shippingStreet = asText(row.shippingAddress);
    const sheetHint = asText(row._sheetName);

    return {
      key: orderCode,
      payload: {
        orderCode,
        orderType,
        packageCode: asText(row.packageCode) || (orderType === 'project_tender' ? sheetHint : ''),
        investorName: asText(row.investorName),
        receivingUnit: asText(row.receivingUnit),
        dueDate: asText(row.dueDate),
        customerName,
        customerPhone: asText(row.customerPhone),
        customerEmail: asText(row.customerEmail),
        shippingAddress: shippingStreet
          ? {
              recipientName: customerName,
              phone: asText(row.customerPhone),
              street: shippingStreet,
              ward: '',
              district: '',
              city: '',
              country: 'Vietnam',
            }
          : undefined,
        channel,
        status,
        paymentStatus,
        paymentMethod,
        vatRate,
        discount,
        shippingFee,
        paidAmount,
        items,
        subtotal,
        total,
        note: asText(row.note),
        isFlatLineImport: !asText(row.itemsJson),
      },
    };
  },
  async apply(conn, row, mode) {
    const Order = getOrderModel(conn);
    const rawPayload = row.payload as Partial<OrderDoc> & {
      orderCode: string;
      items: OrderItemDoc[];
      isFlatLineImport?: boolean;
    };
    const { isFlatLineImport, ...data } = rawPayload;

    const existing = await Order.findOne({ orderCode: data.orderCode });
    if (existing) {
      if (mode === 'fail') {
        throw new ImportRowError(`Mã đơn "${data.orderCode}" đã tồn tại`);
      }
      if (mode === 'skip') return 'skipped';

      let nextItems = data.items;
      if (isFlatLineImport && Array.isArray(existing.items) && existing.items.length > 0) {
        // Merge flat Excel line items sharing the same orderCode
        const incoming = data.items[0];
        const merged = [...existing.items];
        const dupIdx = merged.findIndex(
          (line) =>
            (incoming.sku && line.sku === incoming.sku) ||
            line.productName.toLowerCase() === incoming.productName.toLowerCase()
        );
        if (dupIdx >= 0) {
          merged[dupIdx] = incoming;
        } else {
          merged.push(incoming);
        }
        nextItems = merged;
      }

      const { subtotal, total } = computeTotals(
        nextItems,
        data.discount ?? existing.discount ?? 0,
        data.shippingFee ?? existing.shippingFee ?? 0,
        data.vatRate ?? existing.vatRate ?? 0
      );

      await Order.updateOne(
        { _id: existing._id },
        {
          $set: {
            ...data,
            items: nextItems,
            subtotal,
            total,
          },
        }
      );
      return 'updated';
    }

    await Order.create(data);
    return 'created';
  },
};

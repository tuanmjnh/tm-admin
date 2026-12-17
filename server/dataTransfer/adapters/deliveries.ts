import 'server-only';
import {
  getDeliveryDispatchModel,
  type DeliveryDispatchDoc,
  type DeliveryDispatchLineDoc,
} from '@/server/models/DeliveryDispatch';
import { getDeliveryTripModel } from '@/server/models/DeliveryTrip';
import { getOrderModel } from '@/server/models/Order';
import { ImportRowError, type DataFieldDef, type DataRow, type EntityAdapter } from '../types';
import { asEnum, asInt, asText, normalizeSlug } from './shared';

const DISPATCH_STATUSES = [
  'unscheduled',
  'scheduled',
  'in_transit',
  'delivered',
  'rescheduled',
  'accepted',
  'cancelled',
] as const;
const TIME_SLOTS = ['morning', 'afternoon', 'evening', 'all_day'] as const;

const FIELDS: readonly DataFieldDef[] = [
  { key: 'dispatchCode', label: { vi: 'Mã phiếu giao', en: 'Dispatch Code' }, required: true },
  { key: 'tripCode', label: { vi: 'Mã chuyến xe', en: 'Trip Code' } },
  { key: 'tripTitle', label: { vi: 'Tên chuyến xe', en: 'Trip Title' } },
  { key: 'orderCode', label: { vi: 'Mã đơn hàng', en: 'Order Code' } },
  { key: 'packageCode', label: { vi: 'Mã gói thầu', en: 'Package Code' } },
  { key: 'investorName', label: { vi: 'Chủ đầu tư', en: 'Investor' } },
  { key: 'stopOrder', label: { vi: 'Thứ tự điểm dừng', en: 'Stop Order' } },
  { key: 'area', label: { vi: 'Khu vực / Xã / Huyện', en: 'Area / Cluster' } },
  {
    key: 'destinationName',
    label: { vi: 'Điểm nhận / Đơn vị', en: 'Destination / School / Point' },
    required: true,
  },
  { key: 'deliveryAddress', label: { vi: 'Địa chỉ chi tiết', en: 'Delivery Address' } },
  { key: 'recipientName', label: { vi: 'Người nhận', en: 'Recipient Name' } },
  { key: 'recipientPhone', label: { vi: 'SĐT người nhận', en: 'Recipient Phone' } },
  { key: 'scheduledDate', label: { vi: 'Ngày giao (YYYY-MM-DD)', en: 'Scheduled Date' } },
  { key: 'timeSlot', label: { vi: 'Khung giờ', en: 'Time Slot' } },
  { key: 'driverName', label: { vi: 'Tài xế', en: 'Driver Name' } },
  { key: 'driverPhone', label: { vi: 'SĐT tài xế', en: 'Driver Phone' } },
  { key: 'vehicleLabel', label: { vi: 'Biển số / Loại xe', en: 'Vehicle' } },
  { key: 'status', label: { vi: 'Trạng thái giao', en: 'Status' } },
  { key: 'installationNote', label: { vi: 'Yêu cầu lắp đặt', en: 'Installation Note' } },
  { key: 'sku', label: { vi: 'Mã hàng (SKU)', en: 'Item SKU' } },
  { key: 'productName', label: { vi: 'Tên hàng hóa', en: 'Item Name' } },
  { key: 'uom', label: { vi: 'ĐVT', en: 'Unit' } },
  { key: 'quantity', label: { vi: 'Số lượng giao', en: 'Quantity' } },
  { key: 'itemsJson', label: { vi: 'Chi tiết hàng (JSON)', en: 'Items JSON' } },
  { key: 'note', label: { vi: 'Ghi chú', en: 'Note' } },
];

function parseDispatchItems(row: DataRow): DeliveryDispatchLineDoc[] {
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
    return parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((rec) => ({
        productId: asText(rec.productId),
        sku: asText(rec.sku).toUpperCase(),
        productName: asText(rec.productName || rec.name),
        spec: asText(rec.spec),
        uom: asText(rec.uom || rec.unit),
        quantity: Math.max(1, asInt(rec.quantity, 1)),
        deliveredQuantity: Math.max(0, asInt(rec.deliveredQuantity, 0)),
      }))
      .filter((line) => line.productName.length > 0);
  }

  const productName = asText(row.productName);
  const sku = asText(row.sku).toUpperCase();
  if (productName || sku) {
    return [
      {
        productId: '',
        sku,
        productName: productName || sku,
        spec: '',
        uom: asText(row.uom) || 'Cái',
        quantity: Math.max(1, asInt(row.quantity, 1)),
        deliveredQuantity: 0,
      },
    ];
  }

  return [];
}

export const deliveriesAdapter: EntityAdapter = {
  key: 'deliveries',
  module: 'shipping',
  title: { vi: 'Lịch giao hàng & Chuyến xe (Multi-Stop)', en: 'Deliveries & Multi-Stop Trips' },
  description: {
    vi: 'Nhập/xuất lịch tự giao nhiều điểm dừng (Chi tiết giao hàng), tự động gom chuyến xe theo mã chuyến hoặc tên sheet Excel',
    en: 'Import/export multi-stop delivery schedules, automatically grouping trips by tripCode or Excel sheet name',
  },
  fields: FIELDS,
  sampleRows: [
    {
      dispatchCode: 'GH-2026-001',
      tripCode: 'TRIP-2026-01',
      tripTitle: 'Tuyến Mù Cang Chải - Đợt 1',
      orderCode: 'DA-2026-001',
      packageCode: 'GT-NOITHAT-01',
      investorName: 'Ban QLDA Huyện Mù Cang Chải',
      stopOrder: 1,
      area: 'Xã La Pán Tẩn',
      destinationName: 'Trường PTDTBT THCS La Pán Tẩn',
      deliveryAddress: 'Bản Trống Tông, Xã La Pán Tẩn, Mù Cang Chải',
      recipientName: 'Thầy Nguyễn Văn An',
      recipientPhone: '0987654321',
      scheduledDate: '2026-12-20',
      timeSlot: 'morning',
      driverName: 'Anh Hùng',
      driverPhone: '0911222333',
      vehicleLabel: 'Xe tải 5T · 21C-045.88',
      status: 'scheduled',
      installationNote: 'Lắp đặt hoàn thiện tại phòng học tầng 2',
      sku: 'BAN-HS-01',
      productName: 'Bộ bàn ghế học sinh 2 chỗ ngồi',
      uom: 'Bộ',
      quantity: 20,
      itemsJson: '',
      note: 'Đường đèo dốc, liên hệ trước 1 giờ',
    },
  ],
  async exportRows(conn): Promise<DataRow[]> {
    const DeliveryDispatch = getDeliveryDispatchModel(conn);
    const docs = await DeliveryDispatch.find({})
      .sort({ scheduledDate: -1, stopOrder: 1, createdAt: -1 })
      .limit(3000)
      .lean();
    return docs.map((doc) => {
      const first = doc.items?.[0];
      return {
        dispatchCode: doc.dispatchCode ?? '',
        tripCode: doc.tripCode ?? '',
        tripTitle: doc.area ? `Tuyến ${doc.area}` : doc.tripCode ?? '',
        orderCode: doc.orderCode ?? '',
        packageCode: doc.packageCode ?? '',
        investorName: doc.investorName ?? '',
        stopOrder: doc.stopOrder ?? 0,
        area: doc.area ?? '',
        destinationName: doc.destinationName ?? '',
        deliveryAddress: doc.deliveryAddress ?? '',
        recipientName: doc.recipientName ?? '',
        recipientPhone: doc.recipientPhone ?? '',
        scheduledDate: doc.scheduledDate ?? '',
        timeSlot: doc.timeSlot ?? 'all_day',
        driverName: doc.driverName ?? '',
        driverPhone: doc.driverPhone ?? '',
        vehicleLabel: doc.vehicleLabel ?? '',
        status: doc.status ?? 'unscheduled',
        installationNote: doc.installationNote ?? '',
        sku: first?.sku ?? '',
        productName: first?.productName ?? '',
        uom: first?.uom ?? '',
        quantity: first?.quantity ?? 0,
        itemsJson: JSON.stringify(doc.items ?? []),
        note: doc.note ?? '',
      };
    });
  },
  normalize(row) {
    const sheetName = asText(row._sheetName);
    const destinationName = asText(row.destinationName) || asText(row.recipientName);
    if (!destinationName) {
      throw new ImportRowError('Thiếu tên điểm nhận hàng (destinationName)');
    }

    const rawCode = asText(row.dispatchCode).toUpperCase();
    const fallbackSlug = normalizeSlug(`${sheetName}-${destinationName}`).slice(0, 24).toUpperCase();
    const dispatchCode = rawCode || `GH-${fallbackSlug || 'STOP'}`;

    const scheduledDate = asText(row.scheduledDate);
    const tripCodeRaw = asText(row.tripCode).toUpperCase();
    const tripCode =
      tripCodeRaw ||
      (sheetName && sheetName.toLowerCase() !== 'data' && sheetName.toLowerCase() !== 'sheet1'
        ? `TRIP-${normalizeSlug(sheetName).slice(0, 20).toUpperCase()}`
        : '');
    const tripTitle = asText(row.tripTitle) || (sheetName && tripCode ? sheetName : tripCode);

    const status = asEnum(
      row.status,
      DISPATCH_STATUSES,
      scheduledDate || tripCode ? 'scheduled' : 'unscheduled',
      'Trạng thái giao hàng'
    );
    const timeSlot = asEnum(row.timeSlot, TIME_SLOTS, 'all_day', 'Khung giờ');
    const items = parseDispatchItems(row);

    return {
      key: dispatchCode,
      payload: {
        dispatchCode,
        tripCode,
        tripTitle,
        orderCode: asText(row.orderCode).toUpperCase(),
        packageCode: asText(row.packageCode),
        investorName: asText(row.investorName),
        stopOrder: Math.max(0, asInt(row.stopOrder, 0)),
        area: asText(row.area) || sheetName,
        destinationName,
        deliveryAddress: asText(row.deliveryAddress),
        recipientName: asText(row.recipientName),
        recipientPhone: asText(row.recipientPhone),
        scheduledDate,
        timeSlot,
        driverName: asText(row.driverName),
        driverPhone: asText(row.driverPhone),
        vehicleLabel: asText(row.vehicleLabel),
        status,
        installationNote: asText(row.installationNote),
        items,
        note: asText(row.note),
        isFlatLineImport: !asText(row.itemsJson) && items.length > 0,
      },
    };
  },
  async apply(conn, row, mode) {
    const DeliveryDispatch = getDeliveryDispatchModel(conn);
    const DeliveryTrip = getDeliveryTripModel(conn);
    const Order = getOrderModel(conn);

    const raw = row.payload as Partial<DeliveryDispatchDoc> & {
      dispatchCode: string;
      tripCode?: string;
      tripTitle?: string;
      orderCode?: string;
      items: DeliveryDispatchLineDoc[];
      isFlatLineImport?: boolean;
    };
    const { tripTitle, isFlatLineImport, ...data } = raw;

    // Resolve optional linked Order
    let orderId = '';
    if (data.orderCode) {
      const order = await Order.findOne({ orderCode: data.orderCode }).lean();
      if (order) {
        orderId = String(order._id);
        if (!data.packageCode && order.packageCode) data.packageCode = order.packageCode;
        if (!data.investorName && order.investorName) data.investorName = order.investorName;
      }
    }

    // Resolve or auto-create DeliveryTrip when tripCode is provided (or inferred from sheet name)
    let tripId = '';
    if (data.tripCode) {
      let trip = await DeliveryTrip.findOne({ tripCode: data.tripCode });
      if (!trip) {
        trip = await DeliveryTrip.create({
          tripCode: data.tripCode,
          title: tripTitle || data.tripCode,
          scheduledDate: data.scheduledDate || new Date().toISOString().slice(0, 10),
          timeSlot: data.timeSlot ?? 'all_day',
          area: data.area ?? '',
          driverName: data.driverName ?? '',
          driverPhone: data.driverPhone ?? '',
          vehicleLabel: data.vehicleLabel ?? '',
          status: 'planned',
          note: '',
        });
      }
      tripId = String(trip._id);
    }

    const existing = await DeliveryDispatch.findOne({ dispatchCode: data.dispatchCode });
    if (existing) {
      if (mode === 'fail') {
        throw new ImportRowError(`Mã phiếu giao "${data.dispatchCode}" đã tồn tại`);
      }
      if (mode === 'skip') return 'skipped';

      let nextItems = data.items;
      if (isFlatLineImport && Array.isArray(existing.items) && existing.items.length > 0) {
        const incoming = data.items[0];
        const merged = [...existing.items];
        const idx = merged.findIndex(
          (l) =>
            (incoming.sku && l.sku === incoming.sku) ||
            l.productName.toLowerCase() === incoming.productName.toLowerCase()
        );
        if (idx >= 0) merged[idx] = incoming;
        else merged.push(incoming);
        nextItems = merged;
      }

      await DeliveryDispatch.updateOne(
        { _id: existing._id },
        {
          $set: {
            ...data,
            ...(orderId ? { orderId } : {}),
            ...(tripId ? { tripId } : {}),
            ...(nextItems.length > 0 ? { items: nextItems } : {}),
          },
        }
      );
      return 'updated';
    }

    await DeliveryDispatch.create({
      ...data,
      orderId,
      tripId,
      activityLogs: [
        {
          timestamp: new Date(),
          status: data.status ?? 'unscheduled',
          actor: 'Data Center Import',
          location: data.area ?? '',
          description: `Nhập lịch giao hàng (${data.dispatchCode})`,
        },
      ],
    });
    return 'created';
  },
};

import 'server-only';
import type { Connection } from 'mongoose';
import { getCustomerModel, type CustomerSegment } from '@/server/models/Customer';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import { asBoolean, asEnum, asInt, asNumber, asText, normalizeSlug, restorePatch } from './shared';

const SEGMENTS: readonly CustomerSegment[] = ['retail', 'vip', 'wholesale'];

export const customersAdapter: EntityAdapter = {
  key: 'customers',
  module: 'customers',
  title: { vi: 'Khách hàng', en: 'Customers' },
  description: {
    vi: 'Hồ sơ khách hàng, phân khúc, điểm tích lũy và tổng chi tiêu.',
    en: 'Customer profiles, segments, loyalty points, and spend totals.',
  },
  fields: [
    {
      key: 'customerCode',
      label: { vi: 'Mã khách hàng', en: 'Customer code' },
      hint: { vi: 'Để trống sẽ tạo từ số điện thoại', en: 'Leave blank to derive from phone' },
    },
    { key: 'name', label: { vi: 'Họ tên', en: 'Name' }, required: true },
    { key: 'phone', label: { vi: 'Điện thoại', en: 'Phone' } },
    { key: 'email', label: { vi: 'Email', en: 'Email' } },
    {
      key: 'segment',
      label: { vi: 'Phân khúc', en: 'Segment' },
      hint: { vi: 'retail | vip | wholesale', en: 'retail | vip | wholesale' },
    },
    { key: 'segmentCode', label: { vi: 'Mã phân khúc', en: 'Segment code' } },
    { key: 'address', label: { vi: 'Địa chỉ', en: 'Address' } },
    { key: 'loyaltyPoints', label: { vi: 'Điểm tích lũy', en: 'Loyalty points' } },
    { key: 'totalOrders', label: { vi: 'Tổng đơn', en: 'Total orders' } },
    { key: 'totalSpent', label: { vi: 'Tổng chi tiêu', en: 'Total spent' } },
    { key: 'note', label: { vi: 'Ghi chú', en: 'Note' } },
    { key: 'active', label: { vi: 'Kích hoạt', en: 'Active' }, hint: { vi: 'true | false', en: 'true | false' } },
  ],
  sampleRows: [
    {
      customerCode: 'KH0001',
      name: 'Nguyễn Văn A',
      phone: '0901234567',
      email: 'a@example.com',
      segment: 'retail',
      segmentCode: 'RETAIL',
      address: 'Quận 1, TP.HCM',
      loyaltyPoints: 120,
      totalOrders: 4,
      totalSpent: 12500000,
      note: 'Khách quen',
      active: 'true',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Customer = getCustomerModel(conn);
    const docs = await Customer.find({ isDeleted: { $ne: true } })
      .sort({ createdAt: -1 })
      .limit(20_000)
      .lean();
    return docs.map((doc) => ({
      customerCode: doc.customerCode,
      name: doc.name,
      phone: doc.phone ?? '',
      email: doc.email ?? '',
      segment: doc.segment ?? 'retail',
      segmentCode: doc.segmentCode ?? '',
      address: doc.address ?? '',
      loyaltyPoints: doc.loyaltyPoints ?? 0,
      totalOrders: doc.totalOrders ?? 0,
      totalSpent: doc.totalSpent ?? 0,
      note: doc.note ?? '',
      active: doc.active !== false,
    }));
  },
  normalize(row: DataRow) {
    const name = asText(row.name);
    if (!name) throw new ImportRowError('Thiếu họ tên khách hàng (name)');
    const phone = asText(row.phone);
    const code =
      asText(row.customerCode ?? row.code).toUpperCase() ||
      (phone.replace(/\D/g, '') ? `KH${phone.replace(/\D/g, '').slice(-10)}` : '') ||
      `KH-${normalizeSlug(name).slice(0, 24)}`;
    if (!code) throw new ImportRowError('Không tạo được mã khách hàng');
    const segment = asEnum(row.segment, SEGMENTS, 'retail', 'Phân khúc');
    return {
      key: code,
      payload: {
        customerCode: code.slice(0, 40),
        name: name.slice(0, 160),
        phone: phone.slice(0, 40),
        email: asText(row.email).toLowerCase().slice(0, 160),
        segment,
        segmentCode: asText(row.segmentCode).toUpperCase().slice(0, 40),
        loyaltyPoints: Math.max(0, asInt(row.loyaltyPoints, 0)),
        address: asText(row.address).slice(0, 400),
        totalOrders: Math.max(0, asInt(row.totalOrders, 0)),
        totalSpent: Math.max(0, asNumber(row.totalSpent, 0)),
        note: asText(row.note).slice(0, 1000),
        active: asBoolean(row.active, true),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Customer = getCustomerModel(conn);
    const payload = row.payload as Record<string, unknown> & { customerCode: string };
    const existing = await Customer.findOne({ customerCode: payload.customerCode }).lean();
    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(
          `Khách hàng "${payload.customerCode}" đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
        );
      }
      await Customer.updateOne(
        { _id: existing._id },
        { $set: { ...payload, ...restorePatch(), updatedAt: new Date() } }
      );
      return 'updated';
    }
    await Customer.create({ ...payload, ...restorePatch() });
    return 'created';
  },
};

import 'server-only';
import type { Connection } from 'mongoose';
import { getSupplierModel } from '@/server/models/Supplier';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import { asBoolean, asNumber, asText, normalizeSlug } from './shared';

export const suppliersAdapter: EntityAdapter = {
  key: 'suppliers',
  module: 'purchasing',
  title: { vi: 'Nhà cung cấp', en: 'Suppliers' },
  description: {
    vi: 'Danh bạ nhà cung cấp, mã số thuế, công nợ và thông tin liên hệ.',
    en: 'Supplier directory with tax code, debt balance, and contact details.',
  },
  fields: [
    {
      key: 'supplierCode',
      label: { vi: 'Mã nhà cung cấp', en: 'Supplier code' },
      hint: { vi: 'Để trống sẽ tạo từ tên', en: 'Leave blank to derive from name' },
    },
    { key: 'name', label: { vi: 'Tên nhà cung cấp', en: 'Supplier name' }, required: true },
    { key: 'contactName', label: { vi: 'Người liên hệ', en: 'Contact name' } },
    { key: 'phone', label: { vi: 'Điện thoại', en: 'Phone' } },
    { key: 'email', label: { vi: 'Email', en: 'Email' } },
    { key: 'taxCode', label: { vi: 'Mã số thuế', en: 'Tax code' } },
    { key: 'address', label: { vi: 'Địa chỉ', en: 'Address' } },
    { key: 'debtBalance', label: { vi: 'Công nợ', en: 'Debt balance' } },
    { key: 'note', label: { vi: 'Ghi chú', en: 'Note' } },
    { key: 'active', label: { vi: 'Kích hoạt', en: 'Active' }, hint: { vi: 'true | false', en: 'true | false' } },
  ],
  sampleRows: [
    {
      supplierCode: 'NCC0001',
      name: 'Công ty Nội thất ABC',
      contactName: 'Trần Thị B',
      phone: '0281234567',
      email: 'sales@abc.vn',
      taxCode: '0312345678',
      address: 'Bình Thạnh, TP.HCM',
      debtBalance: 0,
      note: '',
      active: 'true',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Supplier = getSupplierModel(conn);
    const docs = await Supplier.find({}).sort({ name: 1 }).limit(20_000).lean();
    return docs.map((doc) => ({
      supplierCode: doc.supplierCode,
      name: doc.name,
      contactName: doc.contactName ?? '',
      phone: doc.phone ?? '',
      email: doc.email ?? '',
      taxCode: doc.taxCode ?? '',
      address: doc.address ?? '',
      debtBalance: doc.debtBalance ?? 0,
      note: doc.note ?? '',
      active: doc.active !== false,
    }));
  },
  normalize(row: DataRow) {
    const name = asText(row.name);
    if (!name) throw new ImportRowError('Thiếu tên nhà cung cấp (name)');
    const code =
      asText(row.supplierCode ?? row.code).toUpperCase() ||
      `NCC-${normalizeSlug(name).slice(0, 32).toUpperCase()}`;
    return {
      key: code,
      payload: {
        supplierCode: code.slice(0, 40),
        name: name.slice(0, 200),
        contactName: asText(row.contactName).slice(0, 160),
        phone: asText(row.phone).slice(0, 40),
        email: asText(row.email).toLowerCase().slice(0, 160),
        taxCode: asText(row.taxCode).slice(0, 40),
        address: asText(row.address).slice(0, 400),
        debtBalance: asNumber(row.debtBalance, 0),
        note: asText(row.note).slice(0, 1000),
        active: asBoolean(row.active, true),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Supplier = getSupplierModel(conn);
    const payload = row.payload as Record<string, unknown> & { supplierCode: string };
    const existing = await Supplier.findOne({ supplierCode: payload.supplierCode }).lean();
    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(`Nhà cung cấp "${payload.supplierCode}" đã tồn tại`);
      }
      await Supplier.updateOne(
        { _id: existing._id },
        { $set: { ...payload, updatedAt: new Date() } }
      );
      return 'updated';
    }
    await Supplier.create(payload);
    return 'created';
  },
};

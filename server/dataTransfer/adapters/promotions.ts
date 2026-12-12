import 'server-only';
import type { Connection } from 'mongoose';
import {
  getPromotionModel,
  type PromotionChannel,
  type PromotionDiscountType,
  type PromotionStatus,
} from '@/server/models/Promotion';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import { asEnum, asInt, asNumber, asText } from './shared';

const DISCOUNT_TYPES: readonly PromotionDiscountType[] = ['percent', 'fixed', 'free_shipping'];
const CHANNELS: readonly PromotionChannel[] = ['all', 'pos', 'website', 'wholesale'];
const STATUSES: readonly PromotionStatus[] = ['active', 'scheduled', 'paused', 'expired'];

export const promotionsAdapter: EntityAdapter = {
  key: 'promotions',
  module: 'promotions',
  title: { vi: 'Khuyến mãi', en: 'Promotions' },
  description: {
    vi: 'Mã giảm giá, mức giảm, kênh áp dụng và thời gian hiệu lực.',
    en: 'Discount codes, values, channels, and validity windows.',
  },
  fields: [
    { key: 'code', label: { vi: 'Mã khuyến mãi', en: 'Promotion code' }, required: true },
    { key: 'name', label: { vi: 'Tên chương trình', en: 'Name' }, required: true },
    {
      key: 'discountType',
      label: { vi: 'Loại giảm', en: 'Discount type' },
      hint: { vi: 'percent | fixed | free_shipping', en: 'percent | fixed | free_shipping' },
    },
    { key: 'discountValue', label: { vi: 'Giá trị giảm', en: 'Discount value' } },
    { key: 'maxDiscount', label: { vi: 'Giảm tối đa', en: 'Max discount' } },
    { key: 'minOrderValue', label: { vi: 'Đơn tối thiểu', en: 'Min order value' } },
    {
      key: 'channel',
      label: { vi: 'Kênh', en: 'Channel' },
      hint: { vi: 'all | pos | website | wholesale', en: 'all | pos | website | wholesale' },
    },
    { key: 'maxUses', label: { vi: 'Số lượt tối đa', en: 'Max uses' } },
    { key: 'usedCount', label: { vi: 'Đã sử dụng', en: 'Used count' } },
    { key: 'startsAt', label: { vi: 'Bắt đầu', en: 'Starts at' }, hint: { vi: 'YYYY-MM-DD', en: 'YYYY-MM-DD' } },
    { key: 'endsAt', label: { vi: 'Kết thúc', en: 'Ends at' }, hint: { vi: 'YYYY-MM-DD', en: 'YYYY-MM-DD' } },
    {
      key: 'status',
      label: { vi: 'Trạng thái', en: 'Status' },
      hint: { vi: 'active | scheduled | paused | expired', en: 'active | scheduled | paused | expired' },
    },
    { key: 'note', label: { vi: 'Ghi chú', en: 'Note' } },
  ],
  sampleRows: [
    {
      code: 'NEWYEAR27',
      name: 'Ưu đãi đầu năm 2027',
      discountType: 'percent',
      discountValue: 10,
      maxDiscount: 500000,
      minOrderValue: 2000000,
      channel: 'all',
      maxUses: 200,
      usedCount: 0,
      startsAt: '2027-01-01',
      endsAt: '2027-01-31',
      status: 'scheduled',
      note: '',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Promotion = getPromotionModel(conn);
    const docs = await Promotion.find({}).sort({ createdAt: -1 }).limit(20_000).lean();
    return docs.map((doc) => ({
      code: doc.code,
      name: doc.name,
      discountType: doc.discountType ?? 'percent',
      discountValue: doc.discountValue ?? 0,
      maxDiscount: doc.maxDiscount ?? 0,
      minOrderValue: doc.minOrderValue ?? 0,
      channel: doc.channel ?? 'all',
      maxUses: doc.maxUses ?? 0,
      usedCount: doc.usedCount ?? 0,
      startsAt: doc.startsAt ?? '',
      endsAt: doc.endsAt ?? '',
      status: doc.status ?? 'active',
      note: doc.note ?? '',
    }));
  },
  normalize(row: DataRow) {
    const code = asText(row.code).toUpperCase();
    const name = asText(row.name);
    if (!code) throw new ImportRowError('Thiếu mã khuyến mãi (code)');
    if (!name) throw new ImportRowError('Thiếu tên chương trình (name)');
    return {
      key: code,
      payload: {
        code: code.slice(0, 60),
        name: name.slice(0, 200),
        discountType: asEnum(row.discountType, DISCOUNT_TYPES, 'percent', 'Loại giảm'),
        discountValue: Math.max(0, asNumber(row.discountValue, 0)),
        maxDiscount: Math.max(0, asNumber(row.maxDiscount, 0)),
        minOrderValue: Math.max(0, asNumber(row.minOrderValue, 0)),
        channel: asEnum(row.channel, CHANNELS, 'all', 'Kênh áp dụng'),
        maxUses: Math.max(0, asInt(row.maxUses, 0)),
        usedCount: Math.max(0, asInt(row.usedCount, 0)),
        startsAt: asText(row.startsAt).slice(0, 40),
        endsAt: asText(row.endsAt).slice(0, 40),
        status: asEnum(row.status, STATUSES, 'active', 'Trạng thái'),
        note: asText(row.note).slice(0, 1000),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Promotion = getPromotionModel(conn);
    const payload = row.payload as Record<string, unknown> & { code: string };
    const existing = await Promotion.findOne({ code: payload.code }).lean();
    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(`Mã khuyến mãi "${payload.code}" đã tồn tại`);
      }
      await Promotion.updateOne(
        { _id: existing._id },
        { $set: { ...payload, updatedAt: new Date() } }
      );
      return 'updated';
    }
    await Promotion.create(payload);
    return 'created';
  },
};

import 'server-only';
import type { Connection } from 'mongoose';
import {
  getAttributeModel,
  slugifyAttributeTitle,
  type AttributeType,
} from '@/server/models/Attribute';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';

const ATTRIBUTE_TYPES: AttributeType[] = ['item', 'content', 'category'];

function asText(value: unknown): string {
  if (value == null) return '';
  return String(value).trim();
}

function parseValueList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry) => {
        if (entry == null) return '';
        if (typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          return asText(obj.label ?? obj.value ?? obj.title ?? obj.name);
        }
        return asText(entry);
      })
      .filter(Boolean);
  }
  const text = asText(value);
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      return parseValueList(JSON.parse(text) as unknown);
    } catch {
      return [];
    }
  }
  return text
    .split(/\r?\n|\|/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeType(value: unknown): AttributeType {
  const raw = asText(value).toLowerCase();
  if (!raw) return 'item';
  if (ATTRIBUTE_TYPES.includes(raw as AttributeType)) return raw as AttributeType;
  throw new ImportRowError(`Loại thuộc tính không hợp lệ: "${raw}" (item | content | category)`);
}

function asSort(value: unknown): number {
  const parsed = Number.parseInt(asText(value), 10);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(9999, Math.max(0, parsed));
}

export const attributesAdapter: EntityAdapter = {
  key: 'attributes',
  module: 'products',
  title: { vi: 'Thuộc tính', en: 'Attributes' },
  description: {
    vi: 'Thư viện thuộc tính dùng chung (loại item, content, category) cùng danh sách giá trị.',
    en: 'Shared attribute library (item, content, category) with value lists.',
  },
  fields: [
    { key: 'title', label: { vi: 'Tiêu đề', en: 'Title' }, required: true },
    {
      key: 'slug',
      label: { vi: 'Slug', en: 'Slug' },
      hint: { vi: 'Để trống sẽ tự tạo từ tiêu đề', en: 'Leave blank to derive from title' },
    },
    {
      key: 'type',
      label: { vi: 'Loại', en: 'Type' },
      hint: { vi: 'item | content | category', en: 'item | content | category' },
    },
    {
      key: 'values',
      label: { vi: 'Giá trị', en: 'Values' },
      hint: { vi: 'Phân tách bằng dấu | hoặc xuống dòng', en: 'Separate with | or new lines' },
    },
    { key: 'sort', label: { vi: 'Thứ tự', en: 'Sort' } },
  ],
  sampleRows: [
    { title: 'Chất liệu', slug: 'chat-lieu', type: 'item', values: 'Gỗ sồi | Gỗ thông | Nhôm', sort: 1 },
    { title: 'Màu sắc nội thất', slug: 'mau-sac-noi-that', type: 'item', values: 'Tự nhiên | Óc chó', sort: 2 },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Attribute = getAttributeModel(conn);
    const docs = await Attribute.find({ isDeleted: { $ne: true } })
      .sort({ sort: 1, title: 1 })
      .limit(20_000)
      .lean();
    return docs.map((doc) => ({
      title: doc.title,
      slug: doc.slug,
      type: doc.type,
      values: (doc.values ?? []).join(' | '),
      sort: doc.sort ?? 0,
    }));
  },
  normalize(row: DataRow) {
    const title = asText(row.title);
    if (!title) throw new ImportRowError('Thiếu tiêu đề (title)');
    const type = normalizeType(row.type);
    const slug = asText(row.slug).toLowerCase() || slugifyAttributeTitle(title);
    if (!slug) throw new ImportRowError('Không tạo được slug từ tiêu đề');
    return {
      key: `${type}:${slug}`,
      payload: {
        title: title.slice(0, 200),
        type,
        slug: slug.slice(0, 160),
        values: parseValueList(row.values),
        sort: asSort(row.sort),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Attribute = getAttributeModel(conn);
    const payload = row.payload as {
      title: string;
      type: AttributeType;
      slug: string;
      values: string[];
      sort: number;
    };
    const existing = await Attribute.findOne({ type: payload.type, slug: payload.slug }).lean();

    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(
          `Thuộc tính "${payload.slug}" (${payload.type}) đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
        );
      }
      await Attribute.updateOne(
        { _id: existing._id },
        {
          $set: {
            title: payload.title,
            values: payload.values,
            sort: payload.sort,
            isDeleted: false,
            deletedAt: null,
            deletedBy: '',
            updatedAt: new Date(),
          },
        }
      );
      return 'updated';
    }

    await Attribute.create({
      ...payload,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
    });
    return 'created';
  },
};

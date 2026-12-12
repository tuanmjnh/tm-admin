import 'server-only';
import type { Connection } from 'mongoose';
import {
  cleanOptionValues,
  getOptionModel,
  slugifyOptionCode,
  type OptionUiType,
  type OptionValue,
} from '@/server/models/Option';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';

const UI_TYPES: OptionUiType[] = ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'];

function asText(value: unknown): string {
  if (value == null) return '';
  return String(value).trim();
}

function parseOptionValues(value: unknown): OptionValue[] {
  const entries: unknown[] = Array.isArray(value)
    ? value
    : asText(value)
        .split(/\r?\n|\|/)
        .map((entry) => entry.trim())
        .filter(Boolean);

  const parsed: OptionValue[] = [];
  for (const entry of entries) {
    if (entry == null) continue;
    if (typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      parsed.push({
        label: asText(obj.label ?? obj.title ?? obj.value),
        value: asText(obj.value),
        meta: asText(obj.meta),
      });
      continue;
    }
    const segments = String(entry).split('::').map((segment) => segment.trim());
    const label = segments[0] ?? '';
    if (!label) continue;
    parsed.push({
      label,
      value: segments[1] ?? '',
      meta: segments.slice(2).join(' :: '),
    });
  }
  return cleanOptionValues(parsed);
}

function normalizeUiType(value: unknown): OptionUiType {
  const raw = asText(value).toLowerCase();
  if (!raw) return 'text';
  if (UI_TYPES.includes(raw as OptionUiType)) return raw as OptionUiType;
  throw new ImportRowError(`Kiểu hiển thị không hợp lệ: "${raw}" (${UI_TYPES.join(' | ')})`);
}

export const optionsAdapter: EntityAdapter = {
  key: 'options',
  module: 'products',
  title: { vi: 'Bộ lựa chọn', en: 'Options' },
  description: {
    vi: 'Bộ lựa chọn biến thể (màu sắc, kích cỡ...) với nhãn, mã giá trị và metadata.',
    en: 'Variant option sets (color, size...) with labels, value codes, and metadata.',
  },
  fields: [
    { key: 'title', label: { vi: 'Tiêu đề', en: 'Title' }, required: true },
    {
      key: 'code',
      label: { vi: 'Mã', en: 'Code' },
      hint: { vi: 'Để trống sẽ tự tạo từ tiêu đề', en: 'Leave blank to derive from title' },
    },
    {
      key: 'uiType',
      label: { vi: 'Kiểu hiển thị', en: 'UI type' },
      hint: {
        vi: 'text | color | image | dropdown | radio | checkbox',
        en: 'text | color | image | dropdown | radio | checkbox',
      },
    },
    {
      key: 'values',
      label: { vi: 'Giá trị', en: 'Values' },
      hint: {
        vi: 'Mỗi giá trị: nhãn :: mã :: metadata, phân tách bằng | hoặc xuống dòng',
        en: 'Each value: label :: code :: meta, separated by | or new lines',
      },
    },
  ],
  sampleRows: [
    {
      title: 'Màu sắc',
      code: 'color',
      uiType: 'color',
      values: 'Đỏ :: red :: #ef4444 | Xanh :: blue :: #3b82f6',
    },
    {
      title: 'Kích cỡ',
      code: 'size',
      uiType: 'dropdown',
      values: 'S :: s | M :: m | L :: l',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Option = getOptionModel(conn);
    const docs = await Option.find({ isDeleted: { $ne: true } })
      .sort({ updatedAt: -1 })
      .limit(20_000)
      .lean();
    return docs.map((doc) => ({
      title: doc.title,
      code: doc.code,
      uiType: doc.ui_type,
      values: cleanOptionValues(doc.values)
        .map((value) => {
          const base = `${value.label} :: ${value.value}`;
          return value.meta ? `${base} :: ${value.meta}` : base;
        })
        .join(' | '),
    }));
  },
  normalize(row: DataRow) {
    const title = asText(row.title);
    if (!title) throw new ImportRowError('Thiếu tiêu đề (title)');
    const code = (asText(row.code).toLowerCase() || slugifyOptionCode(title)).slice(0, 50);
    if (!code) throw new ImportRowError('Không tạo được mã từ tiêu đề');
    const uiType = normalizeUiType(row.uiType ?? row.ui_type);
    return {
      key: code,
      payload: {
        title: title.slice(0, 200),
        code,
        ui_type: uiType,
        values: parseOptionValues(row.values),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Option = getOptionModel(conn);
    const payload = row.payload as {
      title: string;
      code: string;
      ui_type: OptionUiType;
      values: OptionValue[];
    };
    const existing = await Option.findOne({ code: payload.code }).lean();

    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(
          `Bộ lựa chọn "${payload.code}" đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
        );
      }
      await Option.updateOne(
        { _id: existing._id },
        {
          $set: {
            title: payload.title,
            ui_type: payload.ui_type,
            values: payload.values,
            isDeleted: false,
            deletedAt: null,
            updatedAt: Date.now(),
          },
        }
      );
      return 'updated';
    }

    await Option.create({
      ...payload,
      isDeleted: false,
      deletedAt: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return 'created';
  },
};

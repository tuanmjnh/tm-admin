import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type OptionUiType = 'text' | 'color' | 'image' | 'dropdown' | 'radio' | 'checkbox';

export interface OptionValue {
  label: string;
  value: string;
  meta: string;
}

export interface OptionDoc {
  title: string;
  code: string;
  ui_type: OptionUiType;
  values: OptionValue[];
  isDeleted: boolean;
  deletedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

const optionValueSchema = new Schema<OptionValue>(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
    meta: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const optionSchema = new Schema<OptionDoc>(
  {
    title: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    ui_type: {
      type: String,
      enum: ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'],
      default: 'text',
    },
    values: { type: [optionValueSchema], default: [] },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Number, default: null },
    createdAt: { type: Number },
    updatedAt: { type: Number },
  },
  {
    timestamps: { currentTime: () => Date.now() },
    collection: 'options',
  }
);

optionSchema.index({ code: 1 }, { unique: true });
optionSchema.index({ title: 1 });
optionSchema.index({ isDeleted: 1, updatedAt: -1 });

export function slugifyOptionCode(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export function getOptionModel(conn: Connection): Model<OptionDoc> {
  return (
    (conn.models.Option as Model<OptionDoc> | undefined) ??
    conn.model<OptionDoc>('Option', optionSchema)
  );
}

export function cleanOptionValues(value: unknown): OptionValue[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: OptionValue[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue;
    const label = String((entry as OptionValue).label ?? '').trim();
    if (!label) continue;
    const rawValue = String((entry as OptionValue).value ?? '').trim();
    const slug = rawValue ? rawValue.toLowerCase() : slugifyOptionCode(label);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      label: label.slice(0, 100),
      value: slug.slice(0, 100),
      meta: String((entry as OptionValue).meta ?? '').trim().slice(0, 500),
    });
  }
  return out;
}

function toIso(value: unknown): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function serializeOption(
  doc: Record<string, unknown> & { _id: { toString: () => string } }
) {
  const uiType = String(doc.ui_type ?? 'text');
  return {
    id: doc._id.toString(),
    title: String(doc.title ?? ''),
    code: String(doc.code ?? ''),
    uiType: (
      ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'].includes(uiType)
        ? uiType
        : 'text'
    ) as OptionUiType,
    values: cleanOptionValues(doc.values),
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

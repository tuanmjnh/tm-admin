import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type AttributeType = 'item' | 'content' | 'category';

export interface AttributeDoc {
  title: string;
  slug: string;
  type: AttributeType;
  values: string[];
  sort: number;
  isDeleted: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const attributeSchema = new Schema<AttributeDoc>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    type: {
      type: String,
      enum: ['item', 'content', 'category'],
      required: true,
      index: true,
    },
    values: [{ type: String, trim: true }],
    sort: { type: Number, default: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'attributes',
  }
);

attributeSchema.index({ title: 1, type: 1 }, { unique: true });
attributeSchema.index({ slug: 1, type: 1 }, { unique: true });
attributeSchema.index({ sort: 1, createdAt: -1 });

export function slugifyAttributeTitle(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

export function getAttributeModel(conn: Connection): Model<AttributeDoc> {
  return (
    (conn.models.Attribute as Model<AttributeDoc> | undefined) ??
    conn.model<AttributeDoc>('Attribute', attributeSchema)
  );
}

function cleanValues(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

function toIso(value: unknown): string {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

export function serializeAttribute(
  doc: Record<string, unknown> & { _id: { toString: () => string } }
) {
  const type = String(doc.type ?? 'item');
  return {
    id: doc._id.toString(),
    title: String(doc.title ?? ''),
    slug: String(doc.slug ?? ''),
    type: (['item', 'content', 'category'].includes(type) ? type : 'item') as AttributeType,
    values: cleanValues(doc.values),
    sort: Number(doc.sort ?? 0) || 0,
    isDeleted: Boolean(doc.isDeleted),
    createdAt: toIso(doc.createdAt),
    updatedAt: toIso(doc.updatedAt),
  };
}

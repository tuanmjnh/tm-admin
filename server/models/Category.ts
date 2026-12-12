import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { SlugIndexEntry } from './Post';

export interface CategoryDoc {
  name: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: SlugIndexEntry[];
  description: Map<string, string>;
  thumbnail: string;
  type: 'post' | 'product';
  parentId: string | null;
  sortOrder: number;
  active: boolean;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const slugIndexSchema = new Schema<SlugIndexEntry>(
  {
    locale: { type: String, required: true },
    value: { type: String, required: true },
  },
  { _id: false }
);

const categorySchema = new Schema<CategoryDoc>(
  {
    name: { type: Map, of: String, default: {} },
    slug: { type: Map, of: String, default: {} },
    slugIndex: { type: [slugIndexSchema], default: [] },
    description: { type: Map, of: String, default: {} },
    thumbnail: { type: String, default: '', trim: true },
    type: { type: String, enum: ['post', 'product'], required: true, default: 'product', index: true },
    parentId: { type: String, default: null },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'categories',
  }
);

categorySchema.index(
  { type: 1, 'slugIndex.locale': 1, 'slugIndex.value': 1 },
  { unique: true, sparse: true }
);

export function getCategoryModel(conn: Connection): Model<CategoryDoc> {
  return (
    (conn.models.Category as Model<CategoryDoc>) ||
    conn.model<CategoryDoc>('Category', categorySchema)
  );
}

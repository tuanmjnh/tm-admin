import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { SlugIndexEntry } from './Post';

export interface ProductDoc {
  sku: string;
  name: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: SlugIndexEntry[];
  description: Map<string, string>;
  categoryId: string;
  categoryName: string;
  /** Stored as integer minor units (VND) to avoid floating-point drift */
  price: number;
  compareAtPrice: number;
  stock: number;
  lowStockThreshold: number;
  status: 'active' | 'draft' | 'out_of_stock';
  editorPreference: 'tiptap' | 'tinymce';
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

const productSchema = new Schema<ProductDoc>(
  {
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: Map, of: String, default: {} },
    slug: { type: Map, of: String, default: {} },
    slugIndex: { type: [slugIndexSchema], default: [] },
    description: { type: Map, of: String, default: {} },
    categoryId: { type: String, default: '', index: true },
    categoryName: { type: String, default: '' },
    price: { type: Number, required: true, min: 0, default: 0 },
    compareAtPrice: { type: Number, min: 0, default: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 10 },
    status: {
      type: String,
      enum: ['active', 'draft', 'out_of_stock'],
      default: 'active',
      index: true,
    },
    editorPreference: {
      type: String,
      enum: ['tiptap', 'tinymce'],
      default: 'tiptap',
    },
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

productSchema.index({ 'slugIndex.locale': 1, 'slugIndex.value': 1 }, { unique: true, sparse: true });
productSchema.index({ status: 1, updatedAt: -1 });

export function getProductModel(conn: Connection): Model<ProductDoc> {
  return (
    (conn.models.Product as Model<ProductDoc>) ||
    conn.model<ProductDoc>('Product', productSchema)
  );
}

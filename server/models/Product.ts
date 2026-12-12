import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { SlugIndexEntry } from './Post';
import { normalizeLocalizedRecord } from '@/server/db/legacyCompat';

export interface ProductAttributeEntry {
  k: string;
  v: string;
  g?: string;
}

export interface ProductPriceEntry {
  k: string;
  v: number;
}

export interface ProductOptionEntry {
  title: string;
  code: string;
  values: string[];
}

export interface ProductVariantEntry {
  sku: string;
  barcode: string;
  label: string;
  attributes: Array<{ k: string; v: string }>;
  price: number;
  compareAtPrice: number;
  costPrice: number;
  stock: number;
  thumbnail: string;
}

export interface ProductSeoEntry {
  metaTitle: Map<string, string> | Record<string, string>;
  metaDescription: Map<string, string> | Record<string, string>;
  keywords: string[];
}

export interface ProductModel3DEntry {
  url: string;
  format: 'glb' | 'gltf';
  posterUrl: string;
  usdzUrl?: string;
  assetId?: string;
  posterAssetId?: string;
  usdzAssetId?: string;
  autoRotate: boolean;
  cameraControls: boolean;
  autoPlayAnimation: boolean;
  fileSizeBytes?: number;
  checksum?: string;
}

export interface ProductDoc {
  sku: string;
  barcode: string;
  uom: string;
  productType: 'simple' | 'variable';
  name: Map<string, string>;
  slug: Map<string, string>;
  slugIndex: SlugIndexEntry[];
  description: Map<string, string>;
  categoryId: string;
  categoryName: string;
  /** Stored as integer minor units (VND) to avoid floating-point drift */
  price: number;
  compareAtPrice: number;
  costPrice: number;
  stock: number;
  lowStockThreshold: number;
  thumbnail: string;
  gallery: string[];
  prices: ProductPriceEntry[];
  model3d?: ProductModel3DEntry;
  tags: string[];
  attributes: ProductAttributeEntry[];
  options: ProductOptionEntry[];
  variants: ProductVariantEntry[];
  seo: ProductSeoEntry;
  status: 'active' | 'draft' | 'out_of_stock';
  editorPreference: 'tiptap' | 'tinymce';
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

const attributeSchema = new Schema<ProductAttributeEntry>(
  {
    k: { type: String, required: true, trim: true },
    v: { type: String, required: true, trim: true },
    g: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const priceSchema = new Schema<ProductPriceEntry>(
  {
    k: { type: String, required: true, trim: true },
    v: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const optionSchema = new Schema<ProductOptionEntry>(
  {
    title: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    values: { type: [String], default: [] },
  },
  { _id: false }
);

const variantSchema = new Schema<ProductVariantEntry>(
  {
    sku: { type: String, required: true, trim: true, uppercase: true },
    barcode: { type: String, default: '', trim: true },
    label: { type: String, default: '', trim: true },
    attributes: {
      type: [
        new Schema(
          {
            k: { type: String, required: true, trim: true },
            v: { type: String, required: true, trim: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    price: { type: Number, min: 0, default: 0 },
    compareAtPrice: { type: Number, min: 0, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    stock: { type: Number, min: 0, default: 0 },
    thumbnail: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const seoSchema = new Schema(
  {
    metaTitle: { type: Map, of: String, default: {} },
    metaDescription: { type: Map, of: String, default: {} },
    keywords: { type: [String], default: [] },
  },
  { _id: false }
);

const productModel3DSchema = new Schema<ProductModel3DEntry>(
  {
    url: { type: String, required: true, trim: true },
    format: { type: String, enum: ['glb', 'gltf'], required: true },
    posterUrl: { type: String, required: true, trim: true },
    usdzUrl: { type: String, default: undefined, trim: true },
    assetId: { type: String, default: undefined, trim: true },
    posterAssetId: { type: String, default: undefined, trim: true },
    usdzAssetId: { type: String, default: undefined, trim: true },
    autoRotate: { type: Boolean, default: false },
    cameraControls: { type: Boolean, default: true },
    autoPlayAnimation: { type: Boolean, default: false },
    fileSizeBytes: { type: Number, min: 0, default: undefined },
    checksum: { type: String, default: undefined, trim: true },
  },
  { _id: false }
);

const productSchema = new Schema<ProductDoc>(
  {
    sku: { type: String, required: true, unique: true, trim: true, uppercase: true },
    barcode: { type: String, default: '', trim: true },
    uom: { type: String, default: '', trim: true },
    productType: {
      type: String,
      enum: ['simple', 'variable'],
      default: 'simple',
    },
    name: { type: Map, of: String, default: {} },
    slug: { type: Map, of: String, default: {} },
    slugIndex: { type: [slugIndexSchema], default: [] },
    description: { type: Map, of: String, default: {} },
    categoryId: { type: String, default: '', index: true },
    categoryName: { type: String, default: '' },
    price: { type: Number, required: true, min: 0, default: 0 },
    compareAtPrice: { type: Number, min: 0, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 10 },
    thumbnail: { type: String, default: '', trim: true },
    gallery: { type: [String], default: [] },
    prices: { type: [priceSchema], default: [] },
    model3d: { type: productModel3DSchema, default: undefined },
    tags: { type: [String], default: [] },
    attributes: { type: [attributeSchema], default: [] },
    options: { type: [optionSchema], default: [] },
    variants: { type: [variantSchema], default: [] },
    seo: { type: seoSchema, default: () => ({ metaTitle: {}, metaDescription: {}, keywords: [] }) },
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
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'products',
  }
);

productSchema.index({ 'slugIndex.locale': 1, 'slugIndex.value': 1 }, { unique: true, sparse: true });
productSchema.index({ updatedAt: -1 });
productSchema.index({ status: 1, updatedAt: -1 });
productSchema.index({ categoryId: 1, status: 1, updatedAt: -1 });
productSchema.index({ status: 1, stock: 1 });
productSchema.index({ price: 1 });
productSchema.index({ stock: 1 });
productSchema.index({ barcode: 1 }, { sparse: true });

export function getProductModel(conn: Connection): Model<ProductDoc> {
  return (
    (conn.models.Product as Model<ProductDoc>) ||
    conn.model<ProductDoc>('Product', productSchema)
  );
}

function extractImageUrl(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.secure_url === 'string') return obj.secure_url.trim();
    if (typeof obj.url === 'string') return obj.url.trim();
  }
  return '';
}

function formatDate(d: Date | string | number | undefined): string {
  const date = d ? new Date(d) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function serializeProduct(
  rawDoc: Record<string, unknown> & { _id: { toString: () => string } }
) {
  const doc = rawDoc as unknown as Partial<ProductDoc> & {
    _id: { toString: () => string };
    title?: unknown;
    basePrice?: number;
    salePrice?: number;
    lastImportPrice?: number;
  };

  const nameMap = normalizeLocalizedRecord(doc.name ?? doc.title);
  const slugMap = normalizeLocalizedRecord(doc.slug);
  const descMap = normalizeLocalizedRecord(doc.description);

  const thumbnail = extractImageUrl(doc.thumbnail);
  const gallery = Array.isArray(doc.gallery)
    ? doc.gallery.map(extractImageUrl).filter(Boolean)
    : [];

  const attributes: ProductAttributeEntry[] = Array.isArray(doc.attributes)
    ? doc.attributes
        .filter((a) => a && typeof a.k === 'string' && a.k.trim())
        .map((a) => ({
          k: a.k.trim(),
          v: String(a.v ?? '').trim(),
          g: typeof a.g === 'string' ? a.g.trim() : '',
        }))
    : [];

  const options: ProductOptionEntry[] = Array.isArray(doc.options)
    ? doc.options
        .filter((o) => o && typeof o.title === 'string' && o.title.trim())
        .map((o) => ({
          title: o.title.trim(),
          code: (o.code || o.title).trim().toLowerCase(),
          values: Array.isArray(o.values)
            ? o.values
                .map((v) =>
                  typeof v === 'string'
                    ? v.trim()
                    : v && typeof v === 'object' && 'label' in (v as Record<string, unknown>)
                      ? String((v as Record<string, unknown>).label ?? '').trim()
                      : ''
                )
                .filter(Boolean)
            : [],
        }))
    : [];

  const variants: ProductVariantEntry[] = Array.isArray(doc.variants)
    ? doc.variants
        .filter((v) => v && typeof v.sku === 'string' && v.sku.trim())
        .map((v) => {
          const rawVar = v as unknown as Record<string, unknown>;
          const attrs = Array.isArray(v.attributes)
            ? v.attributes
                .filter((a) => a && typeof a.k === 'string')
                .map((a) => ({ k: a.k.trim(), v: String(a.v ?? '').trim() }))
            : [];
          return {
            sku: v.sku.trim().toUpperCase(),
            barcode: typeof v.barcode === 'string' ? v.barcode.trim() : '',
            label:
              typeof v.label === 'string' && v.label.trim()
                ? v.label.trim()
                : attrs.map((a) => a.v).join(' / ') || v.sku,
            attributes: attrs,
            price:
              typeof v.price === 'number'
                ? v.price
                : typeof rawVar.salePrice === 'number'
                  ? rawVar.salePrice
                  : typeof rawVar.basePrice === 'number'
                    ? rawVar.basePrice
                    : doc.price ?? 0,
            compareAtPrice:
              typeof v.compareAtPrice === 'number'
                ? v.compareAtPrice
                : typeof rawVar.basePrice === 'number'
                  ? rawVar.basePrice
                  : 0,
            costPrice:
              typeof v.costPrice === 'number'
                ? v.costPrice
                : typeof rawVar.lastImportPrice === 'number'
                  ? rawVar.lastImportPrice
                  : 0,
            stock: typeof v.stock === 'number' ? v.stock : 0,
            thumbnail: extractImageUrl(v.thumbnail),
          };
        })
    : [];

  const rawSeo = (doc.seo ?? {}) as Record<string, unknown>;
  const seo = {
    metaTitle: normalizeLocalizedRecord(rawSeo.metaTitle ?? rawSeo.title),
    metaDescription: normalizeLocalizedRecord(rawSeo.metaDescription ?? rawSeo.description),
    keywords: Array.isArray(rawSeo.keywords)
      ? rawSeo.keywords.map((k) => String(k).trim()).filter(Boolean)
      : [],
  };

  const productType: 'simple' | 'variable' =
    doc.productType === 'variable' || variants.length > 0 ? 'variable' : 'simple';

  const status: 'active' | 'draft' | 'out_of_stock' =
    doc.status === 'active' || doc.status === 'draft' || doc.status === 'out_of_stock'
      ? doc.status
      : 'active';

  const rawModel = doc.model3d;
  const model3d: ProductModel3DEntry | undefined =
    rawModel &&
    typeof rawModel === 'object' &&
    typeof rawModel.url === 'string' &&
    rawModel.url.trim() &&
    typeof rawModel.posterUrl === 'string' &&
    rawModel.posterUrl.trim() &&
    (rawModel.format === 'glb' || rawModel.format === 'gltf')
      ? {
          url: rawModel.url.trim(),
          format: rawModel.format,
          posterUrl: rawModel.posterUrl.trim(),
          ...(typeof rawModel.usdzUrl === 'string' && rawModel.usdzUrl.trim()
            ? { usdzUrl: rawModel.usdzUrl.trim() }
            : {}),
          ...(typeof rawModel.assetId === 'string' && rawModel.assetId.trim()
            ? { assetId: rawModel.assetId.trim() }
            : {}),
          ...(typeof rawModel.posterAssetId === 'string' && rawModel.posterAssetId.trim()
            ? { posterAssetId: rawModel.posterAssetId.trim() }
            : {}),
          ...(typeof rawModel.usdzAssetId === 'string' && rawModel.usdzAssetId.trim()
            ? { usdzAssetId: rawModel.usdzAssetId.trim() }
            : {}),
          autoRotate: Boolean(rawModel.autoRotate),
          cameraControls: rawModel.cameraControls !== false,
          autoPlayAnimation: Boolean(rawModel.autoPlayAnimation),
          ...(typeof rawModel.fileSizeBytes === 'number' && rawModel.fileSizeBytes >= 0
            ? { fileSizeBytes: rawModel.fileSizeBytes }
            : {}),
          ...(typeof rawModel.checksum === 'string' && rawModel.checksum.trim()
            ? { checksum: rawModel.checksum.trim() }
            : {}),
        }
      : undefined;

  return {
    id: doc._id.toString(),
    sku: doc.sku ?? '',
    barcode: doc.barcode ?? '',
    uom: doc.uom ?? '',
    productType,
    name: nameMap,
    slug: slugMap,
    description: descMap,
    categoryId: doc.categoryId ?? '',
    categoryName: doc.categoryName ?? '',
    price: doc.price ?? doc.salePrice ?? doc.basePrice ?? 0,
    compareAtPrice: doc.compareAtPrice ?? 0,
    costPrice: doc.costPrice ?? doc.lastImportPrice ?? 0,
    stock: doc.stock ?? 0,
    lowStockThreshold: doc.lowStockThreshold ?? 10,
    thumbnail,
    gallery,
    prices: Array.isArray(doc.prices)
      ? doc.prices
          .map((p) => ({
            k: String(p.k ?? '').trim(),
            v: typeof p.v === 'number' && Number.isFinite(p.v) ? p.v : 0,
          }))
          .filter((p) => Boolean(p.k))
      : [],
    ...(model3d ? { model3d } : {}),
    tags: Array.isArray(doc.tags) ? doc.tags.map((t) => String(t).trim()).filter(Boolean) : [],
    attributes,
    options,
    variants,
    seo,
    status,
    editorPreference: doc.editorPreference ?? 'tiptap',
    createdAt: formatDate(doc.createdAt),
    updatedAt: formatDate(doc.updatedAt),
  };
}

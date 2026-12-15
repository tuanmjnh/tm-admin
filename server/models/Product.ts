import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { extractMediaGallery, extractMediaUrl } from '@/lib/mediaUrlExtract';
import type { SlugIndexEntry } from './Post';
import { normalizeLocalizedRecord } from '@/server/db/legacyCompat';
import {
  normalizeProductAttributes,
  normalizeProductOptions,
  normalizeProductPrices,
  normalizeProductSeo,
  normalizeProductShipping,
  normalizeProductTags,
  normalizeProductVariants,
  resolveLegacyCostPrice,
  resolveLegacyPricePair,
  resolveLegacyProductStatus,
} from '@/server/products/legacyProductCompat';

export interface ProductShippingEntry {
  weight?: number;
  length?: number;
  width?: number;
  height?: number;
}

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
  lastImportPrice?: number;
  stock: number;
  lowStockThreshold: number;
  manageStock?: boolean;
  hasImei?: boolean;
  shipping?: ProductShippingEntry;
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
    lastImportPrice: { type: Number, min: 0, default: 0 },
    stock: { type: Number, required: true, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 10 },
    manageStock: { type: Boolean, default: true },
    hasImei: { type: Boolean, default: false },
    shipping: {
      type: new Schema<ProductShippingEntry>(
        {
          weight: { type: Number, min: 0, default: 0 },
          length: { type: Number, min: 0, default: 0 },
          width: { type: Number, min: 0, default: 0 },
          height: { type: Number, min: 0, default: 0 },
        },
        { _id: false }
      ),
      default: undefined,
    },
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
    type?: unknown;
    hasVariants?: unknown;
    categories?: unknown;
    minStock?: number;
    basePrice?: number;
    salePrice?: number;
    lastImportPrice?: number;
    importPrice?: number;
    image?: unknown;
    cover?: unknown;
    images?: unknown;
    media?: unknown;
    unit?: unknown;
    ean?: unknown;
    upc?: unknown;
  };
  const rawRecord = rawDoc as Record<string, unknown>;
  const idStr = doc._id.toString();

  const nameMap = normalizeLocalizedRecord(doc.name ?? doc.title);
  const slugMap = normalizeLocalizedRecord(doc.slug);
  const descMap = normalizeLocalizedRecord(doc.description);

  const gallery = extractMediaGallery(doc.gallery ?? doc.images ?? doc.media);
  const thumbnail =
    extractMediaUrl(doc.thumbnail) ||
    extractMediaUrl(doc.image) ||
    extractMediaUrl(doc.cover) ||
    gallery[0] ||
    '';

  const attributes: ProductAttributeEntry[] = normalizeProductAttributes(doc.attributes);

  const basePrices = resolveLegacyPricePair(rawRecord, 0, 0);
  const resolvedCostPrice = resolveLegacyCostPrice(rawRecord, 0);
  const resolvedLastImportPrice =
    typeof doc.lastImportPrice === 'number' && Number.isFinite(doc.lastImportPrice) && doc.lastImportPrice >= 0
      ? Math.round(doc.lastImportPrice)
      : resolvedCostPrice;

  const variants: ProductVariantEntry[] = normalizeProductVariants(doc.variants, {
    parentId: idStr,
    parentSku: doc.sku ?? '',
    parentPrice: basePrices.price,
    parentCompareAtPrice: basePrices.compareAtPrice,
    parentCostPrice: resolvedCostPrice,
  });

  const options: ProductOptionEntry[] = normalizeProductOptions(doc.options, variants);

  const seo = normalizeProductSeo(doc.seo);

  const productType: 'simple' | 'variable' =
    doc.productType === 'variable' ||
    doc.type === 'variable' ||
    doc.hasVariants === true ||
    variants.length > 0 ||
    options.length > 0
      ? 'variable'
      : 'simple';

  // Aggregate variant pricing/stock safely when parent fields were left at 0 on legacy records
  const positiveVariantPrices = variants.map((v) => v.price).filter((p) => p > 0);
  const effectivePrice =
    basePrices.price > 0
      ? basePrices.price
      : positiveVariantPrices.length > 0
        ? Math.min(...positiveVariantPrices)
        : 0;

  const variantCompareCandidates = variants
    .map((v) => v.compareAtPrice)
    .filter((p) => p > 0);
  const effectiveCompareAtPrice =
    basePrices.compareAtPrice > 0
      ? basePrices.compareAtPrice
      : variantCompareCandidates.length > 0
        ? Math.max(...variantCompareCandidates)
        : 0;

  const variantStockSum = variants.reduce((sum, v) => sum + (v.stock || 0), 0);
  const rawStock =
    typeof doc.stock === 'number' && Number.isFinite(doc.stock) && doc.stock >= 0
      ? Math.round(doc.stock)
      : 0;
  const effectiveStock =
    productType === 'variable' && variants.length > 0
      ? rawStock > 0
        ? rawStock
        : variantStockSum
      : rawStock;

  const status = resolveLegacyProductStatus(rawRecord, effectiveStock);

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

  const shipping = normalizeProductShipping(doc.shipping);
  const categoryId =
    (typeof doc.categoryId === 'string' && doc.categoryId.trim()) ||
    (Array.isArray(doc.categories) && doc.categories[0] ? String(doc.categories[0]).trim() : '') ||
    '';
  const barcode =
    (typeof doc.barcode === 'string' && doc.barcode.trim()) ||
    (typeof doc.ean === 'string' && doc.ean.trim()) ||
    (typeof doc.upc === 'string' && doc.upc.trim()) ||
    '';
  const uom =
    (typeof doc.uom === 'string' && doc.uom.trim()) ||
    (typeof doc.unit === 'string' && doc.unit.trim()) ||
    '';

  return {
    id: idStr,
    sku: (typeof doc.sku === 'string' ? doc.sku.trim() : '') || '',
    barcode,
    uom,
    productType,
    name: nameMap,
    slug: slugMap,
    description: descMap,
    categoryId,
    categoryName: doc.categoryName ?? '',
    price: effectivePrice,
    compareAtPrice: effectiveCompareAtPrice,
    costPrice: resolvedCostPrice,
    lastImportPrice: resolvedLastImportPrice,
    stock: effectiveStock,
    lowStockThreshold:
      typeof doc.lowStockThreshold === 'number' && Number.isFinite(doc.lowStockThreshold)
        ? doc.lowStockThreshold
        : typeof doc.minStock === 'number' && Number.isFinite(doc.minStock)
          ? doc.minStock
          : 10,
    manageStock: doc.manageStock !== false,
    hasImei: Boolean(doc.hasImei),
    ...(shipping ? { shipping } : {}),
    thumbnail,
    gallery,
    prices: normalizeProductPrices(doc.prices),
    ...(model3d ? { model3d } : {}),
    tags: normalizeProductTags(doc.tags),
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

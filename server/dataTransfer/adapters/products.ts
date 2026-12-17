import 'server-only';
import { getCategoryModel } from '@/server/models/Category';
import {
  getProductModel,
  type ProductDoc,
  type ProductVariantEntry,
} from '@/server/models/Product';
import { ImportRowError, type DataFieldDef, type DataRow, type EntityAdapter } from '../types';
import {
  asEnum,
  asInt,
  asNumber,
  asText,
  normalizeSlug,
  parseTagList,
  readLocalized,
  restorePatch,
  toLocalizedMap,
} from './shared';

const PRODUCT_STATUSES = ['active', 'draft', 'out_of_stock'] as const;
const PRODUCT_TYPES = ['simple', 'variable'] as const;

const FIELDS: readonly DataFieldDef[] = [
  { key: 'sku', label: { vi: 'Mã SKU', en: 'SKU' }, required: true },
  { key: 'nameVi', label: { vi: 'Tên sản phẩm (VI)', en: 'Product Name (VI)' }, required: true },
  { key: 'nameEn', label: { vi: 'Tên sản phẩm (EN)', en: 'Product Name (EN)' } },
  { key: 'slug', label: { vi: 'Slug URL', en: 'Slug' } },
  { key: 'categoryName', label: { vi: 'Danh mục', en: 'Category' } },
  { key: 'productType', label: { vi: 'Loại SP (simple|variable)', en: 'Type (simple|variable)' } },
  { key: 'price', label: { vi: 'Giá bán', en: 'Price' } },
  { key: 'compareAtPrice', label: { vi: 'Giá niêm yết', en: 'Compare-at Price' } },
  { key: 'costPrice', label: { vi: 'Giá vốn', en: 'Cost Price' } },
  { key: 'stock', label: { vi: 'Tồn kho', en: 'Stock' } },
  { key: 'lowStockThreshold', label: { vi: 'Ngưỡng cảnh báo', en: 'Low Stock Threshold' } },
  { key: 'uom', label: { vi: 'Đơn vị tính', en: 'UOM' } },
  { key: 'barcode', label: { vi: 'Mã vạch', en: 'Barcode' } },
  { key: 'status', label: { vi: 'Trạng thái', en: 'Status' } },
  { key: 'thumbnail', label: { vi: 'Ảnh đại diện', en: 'Thumbnail URL' } },
  { key: 'tags', label: { vi: 'Thẻ (tags)', en: 'Tags' } },
  { key: 'descriptionVi', label: { vi: 'Mô tả (VI)', en: 'Description (VI)' } },
  { key: 'descriptionEn', label: { vi: 'Mô tả (EN)', en: 'Description (EN)' } },
  { key: 'variantsJson', label: { vi: 'Biến thể (JSON)', en: 'Variants (JSON)' } },
];

function extractLoc(map: unknown, lang: 'vi' | 'en'): string {
  if (!map) return '';
  if (map instanceof Map) return String(map.get(lang) ?? '').trim();
  if (typeof map === 'object') {
    const rec = map as Record<string, unknown>;
    return String(rec[lang] ?? '').trim();
  }
  return '';
}

function parseVariantsJson(raw: unknown): ProductVariantEntry[] {
  const text = asText(raw);
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new ImportRowError('variantsJson phải là mảng JSON hợp lệ');
  }
  if (!Array.isArray(parsed)) {
    throw new ImportRowError('variantsJson phải là mảng JSON hợp lệ');
  }
  const out: ProductVariantEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const sku = asText(rec.sku).toUpperCase();
    const label = asText(rec.label) || sku;
    if (!sku) continue;
    const attrs = Array.isArray(rec.attributes)
      ? rec.attributes
          .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
          .map((a) => ({ k: asText(a.k), v: asText(a.v) }))
          .filter((a) => a.k && a.v)
      : [];
    out.push({
      sku,
      barcode: asText(rec.barcode),
      label,
      attributes: attrs,
      price: Math.max(0, asNumber(rec.price, 0)),
      compareAtPrice: Math.max(0, asNumber(rec.compareAtPrice, 0)),
      costPrice: Math.max(0, asNumber(rec.costPrice, 0)),
      stock: Math.max(0, asInt(rec.stock, 0)),
      thumbnail: asText(rec.thumbnail),
    });
  }
  return out;
}

export const productsAdapter: EntityAdapter = {
  key: 'products',
  module: 'products',
  title: { vi: 'Sản phẩm & Biến thể', en: 'Products & Variants' },
  description: {
    vi: 'Nhập/xuất danh mục sản phẩm, giá bán, tồn kho và cấu hình biến thể theo mã SKU',
    en: 'Import/export product catalog, pricing, stock, and variants keyed by SKU',
  },
  fields: FIELDS,
  sampleRows: [
    {
      sku: 'BAN-AN-SOI-1M6',
      nameVi: 'Bàn ăn gỗ Sồi tự nhiên 1m6',
      nameEn: 'Solid Oak Dining Table 1.6m',
      slug: 'ban-an-go-soi-1m6',
      categoryName: 'Bàn ăn',
      productType: 'simple',
      price: 12500000,
      compareAtPrice: 14200000,
      costPrice: 8200000,
      stock: 12,
      lowStockThreshold: 3,
      uom: 'Bộ',
      barcode: '8931234567890',
      status: 'active',
      thumbnail: '',
      tags: 'gỗ sồi | nội thất phòng ăn',
      descriptionVi: 'Bàn ăn gỗ Sồi nhập khẩu phủ sơn PU cao cấp.',
      descriptionEn: 'Imported solid oak dining table with satin finish.',
      variantsJson: '[]',
    },
  ],
  async exportRows(conn): Promise<DataRow[]> {
    const Product = getProductModel(conn);
    const docs = await Product.find({ isDeleted: { $ne: true } })
      .sort({ updatedAt: -1 })
      .limit(5000)
      .lean();
    return docs.map((doc) => ({
      sku: doc.sku ?? '',
      nameVi: extractLoc(doc.name, 'vi'),
      nameEn: extractLoc(doc.name, 'en'),
      slug: doc.slug ?? '',
      categoryName: doc.categoryName ?? '',
      productType: doc.productType ?? (doc.variants?.length ? 'variable' : 'simple'),
      price: doc.price ?? 0,
      compareAtPrice: doc.compareAtPrice ?? 0,
      costPrice: doc.costPrice ?? 0,
      stock: doc.stock ?? 0,
      lowStockThreshold: doc.lowStockThreshold ?? 5,
      uom: doc.uom ?? '',
      barcode: doc.barcode ?? '',
      status: doc.status ?? 'active',
      thumbnail: doc.thumbnail ?? '',
      tags: (doc.tags ?? []).join(' | '),
      descriptionVi: extractLoc(doc.description, 'vi'),
      descriptionEn: extractLoc(doc.description, 'en'),
      variantsJson:
        Array.isArray(doc.variants) && doc.variants.length > 0 ? JSON.stringify(doc.variants) : '[]',
    }));
  },
  normalize(row) {
    const sku = asText(row.sku).toUpperCase();
    const name = readLocalized(row, 'name');
    if (!sku) throw new ImportRowError('Thiếu mã SKU (sku)');
    if (!name.vi && !name.en) throw new ImportRowError('Thiếu tên sản phẩm (nameVi / nameEn)');

    const slug = normalizeSlug(asText(row.slug) || name.vi || name.en || sku);
    const variants = parseVariantsJson(row.variantsJson);
    const explicitType = asText(row.productType);
    const productType = explicitType
      ? asEnum(explicitType, PRODUCT_TYPES, 'simple', 'Loại sản phẩm')
      : variants.length > 0
        ? 'variable'
        : 'simple';

    const price = Math.max(0, asNumber(row.price, 0));
    const compareAtPrice = Math.max(0, asNumber(row.compareAtPrice, 0));
    const costPrice = Math.max(0, asNumber(row.costPrice, 0));
    const rawStock = Math.max(0, asInt(row.stock, 0));
    const stock =
      productType === 'variable' && variants.length > 0
        ? variants.reduce((sum, v) => sum + Math.max(0, v.stock), 0)
        : rawStock;
    const lowStockThreshold = Math.max(0, asInt(row.lowStockThreshold, 5));
    const status = asEnum(
      row.status,
      PRODUCT_STATUSES,
      stock > 0 ? 'active' : 'out_of_stock',
      'Trạng thái'
    );
    const description = readLocalized(row, 'description');

    return {
      key: sku,
      payload: {
        sku,
        name: toLocalizedMap(name),
        slug,
        categoryName: asText(row.categoryName),
        productType,
        price,
        compareAtPrice,
        costPrice,
        stock,
        lowStockThreshold,
        uom: asText(row.uom),
        barcode: asText(row.barcode),
        status,
        thumbnail: asText(row.thumbnail),
        tags: parseTagList(row.tags),
        description: toLocalizedMap(description),
        variants,
      },
    };
  },
  async apply(conn, row, mode) {
    const Product = getProductModel(conn);
    const Category = getCategoryModel(conn);
    const data = row.payload as Partial<ProductDoc> & {
      sku: string;
      categoryName?: string;
    };

    let categoryId = '';
    const categoryName = data.categoryName || '';
    if (categoryName) {
      const catSlug = normalizeSlug(categoryName);
      const catFilter: Record<string, unknown> = {
        type: 'product',
        isDeleted: { $ne: true },
        $or: [{ slug: catSlug }, { 'name.vi': categoryName }, { 'name.en': categoryName }],
      };
      const foundCat = await Category.findOne(catFilter).lean();
      if (foundCat) {
        categoryId = String(foundCat._id);
      }
    }

    const existing = await Product.findOne({ sku: data.sku });
    if (existing) {
      if (mode === 'fail') {
        throw new ImportRowError(`SKU "${data.sku}" đã tồn tại`);
      }
      if (mode === 'skip') return 'skipped';

      const patch: Record<string, unknown> = {
        ...data,
        ...restorePatch(),
      };
      if (categoryId) patch.categoryId = categoryId;
      if (!data.variants || data.variants.length === 0) {
        delete patch.variants;
      }
      await Product.updateOne({ _id: existing._id }, { $set: patch });
      return 'updated';
    }

    await Product.create({
      ...data,
      categoryId,
      categoryName: categoryName || 'Chưa phân loại',
      gallery: data.thumbnail ? [data.thumbnail] : [],
      ...restorePatch(),
    });
    return 'created';
  },
};

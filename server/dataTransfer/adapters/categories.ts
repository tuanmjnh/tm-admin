import 'server-only';
import type { Connection } from 'mongoose';
import { getCategoryModel } from '@/server/models/Category';
import { buildSlugIndex, mapToRecord } from '@/server/models/Post';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import {
  asBoolean,
  asEnum,
  asInt,
  asText,
  normalizeSlug,
  readLocalized,
  restorePatch,
  toLocalizedMap,
} from './shared';

const CATEGORY_TYPES = ['post', 'product'] as const;

export const categoriesAdapter: EntityAdapter = {
  key: 'categories',
  module: 'content',
  title: { vi: 'Danh mục', en: 'Categories' },
  description: {
    vi: 'Danh mục bài viết và sản phẩm (phân cấp qua slug danh mục cha).',
    en: 'Post and product categories (hierarchy via parent slug).',
  },
  fields: [
    { key: 'nameVi', label: { vi: 'Tên (VI)', en: 'Name (VI)' }, required: true },
    { key: 'nameEn', label: { vi: 'Tên (EN)', en: 'Name (EN)' } },
    { key: 'slugVi', label: { vi: 'Slug (VI)', en: 'Slug (VI)' } },
    { key: 'slugEn', label: { vi: 'Slug (EN)', en: 'Slug (EN)' } },
    { key: 'descriptionVi', label: { vi: 'Mô tả (VI)', en: 'Description (VI)' } },
    { key: 'descriptionEn', label: { vi: 'Mô tả (EN)', en: 'Description (EN)' } },
    {
      key: 'thumbnail',
      label: { vi: 'Ảnh đại diện (URL)', en: 'Thumbnail URL' },
      hint: { vi: 'URL ảnh HTTPS', en: 'HTTPS image URL' },
    },
    {
      key: 'type',
      label: { vi: 'Loại', en: 'Type' },
      hint: { vi: 'post | product', en: 'post | product' },
    },
    {
      key: 'parentSlug',
      label: { vi: 'Slug danh mục cha', en: 'Parent slug' },
      hint: { vi: 'Để trống nếu là danh mục gốc', en: 'Leave blank for root category' },
    },
    { key: 'sortOrder', label: { vi: 'Thứ tự', en: 'Sort order' } },
    { key: 'active', label: { vi: 'Kích hoạt', en: 'Active' }, hint: { vi: 'true | false', en: 'true | false' } },
  ],
  sampleRows: [
    {
      nameVi: 'Tin tức',
      nameEn: 'News',
      slugVi: 'tin-tuc',
      slugEn: 'news',
      type: 'post',
      parentSlug: '',
      sortOrder: 1,
      active: 'true',
    },
    {
      nameVi: 'Sản phẩm mới',
      nameEn: 'New arrivals',
      slugVi: 'san-pham-moi',
      slugEn: 'new-arrivals',
      type: 'product',
      parentSlug: '',
      sortOrder: 2,
      active: 'true',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Category = getCategoryModel(conn);
    const docs = await Category.find({ isDeleted: { $ne: true } })
      .sort({ type: 1, sortOrder: 1 })
      .limit(20_000)
      .lean();
    const slugById = new Map<string, string>();
    for (const doc of docs) {
      const slug = mapToRecord(doc.slug);
      slugById.set(String(doc._id), slug.vi || slug.en || '');
    }
    return docs.map((doc) => {
      const name = mapToRecord(doc.name);
      const slug = mapToRecord(doc.slug);
      const description = mapToRecord(doc.description);
      return {
        nameVi: name.vi ?? '',
        nameEn: name.en ?? '',
        slugVi: slug.vi ?? '',
        slugEn: slug.en ?? '',
        descriptionVi: description.vi ?? '',
        descriptionEn: description.en ?? '',
        thumbnail: doc.thumbnail ?? '',
        type: doc.type,
        parentSlug: doc.parentId ? slugById.get(doc.parentId) ?? '' : '',
        sortOrder: doc.sortOrder ?? 0,
        active: doc.active !== false,
      };
    });
  },
  normalize(row: DataRow) {
    const name = readLocalized(row, 'name');
    const slug = readLocalized(row, 'slug');
    const description = readLocalized(row, 'description');
    slug.vi = normalizeSlug(slug.vi || name.vi || name.en);
    slug.en = normalizeSlug(slug.en || name.en || name.vi);
    if (!slug.vi) throw new ImportRowError('Thiếu tên danh mục (nameVi/nameEn)');
    if (!name.vi) name.vi = slug.vi;
    if (!name.en) name.en = slug.en;
    const type = asEnum(row.type, CATEGORY_TYPES, 'product', 'Loại danh mục');
    return {
      key: `${type}:${slug.vi}`,
      payload: {
        name: toLocalizedMap(name),
        slug: toLocalizedMap(slug),
        description: toLocalizedMap(description),
        thumbnail: asText(row.thumbnail),
        type,
        parentSlug: normalizeSlug(asText(row.parentSlug ?? row.parent)),
        sortOrder: Math.max(0, asInt(row.sortOrder ?? row.sort, 0)),
        active: asBoolean(row.active, true),
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Category = getCategoryModel(conn);
    const payload = row.payload as {
      name: Record<string, string>;
      slug: Record<string, string>;
      description: Record<string, string>;
      thumbnail: string;
      type: 'post' | 'product';
      parentSlug: string;
      sortOrder: number;
      active: boolean;
    };
    const slugValues = Object.values(payload.slug).filter(Boolean);
    const existing = await Category.findOne({
      type: payload.type,
      'slugIndex.value': { $in: slugValues },
    }).lean();

    if (existing && mode === 'skip') return 'skipped';
    if (existing && mode === 'fail') {
      throw new ImportRowError(
        `Danh mục "${slugValues[0]}" (${payload.type}) đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
      );
    }

    let parentId: string | null = null;
    if (payload.parentSlug) {
      const parent = await Category.findOne({
        type: payload.type,
        'slugIndex.value': payload.parentSlug,
      }).lean();
      if (!parent) {
        throw new ImportRowError(`Không tìm thấy danh mục cha "${payload.parentSlug}"`);
      }
      if (existing && String(parent._id) === String(existing._id)) {
        throw new ImportRowError('Danh mục không thể là cha của chính nó');
      }
      parentId = String(parent._id);
    }

    const fields = {
      name: payload.name,
      slug: payload.slug,
      slugIndex: buildSlugIndex(payload.slug),
      description: payload.description,
      thumbnail: payload.thumbnail,
      type: payload.type,
      parentId,
      sortOrder: payload.sortOrder,
      active: payload.active,
    };

    if (existing) {
      await Category.updateOne(
        { _id: existing._id },
        { $set: { ...fields, ...restorePatch(), updatedAt: new Date() } }
      );
      return 'updated';
    }

    await Category.create({ ...fields, ...restorePatch() });
    return 'created';
  },
};

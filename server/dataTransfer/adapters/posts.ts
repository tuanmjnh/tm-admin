import 'server-only';
import type { Connection } from 'mongoose';
import { buildSlugIndex, getPostModel, mapToRecord, type PostFormat } from '@/server/models/Post';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import {
  asEnum,
  asText,
  normalizeSlug,
  parseTagList,
  readLocalized,
  restorePatch,
  toLocalizedMap,
} from './shared';

const FORMATS: readonly PostFormat[] = [
  'standard',
  'gallery',
  'video',
  'audio',
  'quote',
  'link',
  'dynamic',
];
const STATUSES = ['published', 'draft', 'scheduled'] as const;

export const postsAdapter: EntityAdapter = {
  key: 'posts',
  module: 'content',
  title: { vi: 'Bài viết', en: 'Posts' },
  description: {
    vi: 'Bài viết blog với chuyên mục, định dạng, thẻ và trạng thái xuất bản.',
    en: 'Blog posts with category, format, tags, and publish status.',
  },
  fields: [
    { key: 'titleVi', label: { vi: 'Tiêu đề (VI)', en: 'Title (VI)' }, required: true },
    { key: 'titleEn', label: { vi: 'Tiêu đề (EN)', en: 'Title (EN)' } },
    { key: 'slugVi', label: { vi: 'Slug (VI)', en: 'Slug (VI)' } },
    { key: 'slugEn', label: { vi: 'Slug (EN)', en: 'Slug (EN)' } },
    { key: 'excerptVi', label: { vi: 'Mô tả ngắn (VI)', en: 'Excerpt (VI)' } },
    { key: 'excerptEn', label: { vi: 'Mô tả ngắn (EN)', en: 'Excerpt (EN)' } },
    { key: 'bodyVi', label: { vi: 'Nội dung (VI)', en: 'Body (VI)' }, hint: { vi: 'HTML', en: 'HTML' } },
    { key: 'bodyEn', label: { vi: 'Nội dung (EN)', en: 'Body (EN)' }, hint: { vi: 'HTML', en: 'HTML' } },
    { key: 'category', label: { vi: 'Chuyên mục', en: 'Category' } },
    {
      key: 'format',
      label: { vi: 'Định dạng', en: 'Format' },
      hint: { vi: FORMATS.join(' | '), en: FORMATS.join(' | ') },
    },
    { key: 'thumbnail', label: { vi: 'Ảnh đại diện (URL)', en: 'Thumbnail URL' } },
    {
      key: 'tags',
      label: { vi: 'Thẻ', en: 'Tags' },
      hint: { vi: 'Phân tách bằng dấu phẩy hoặc |', en: 'Separate with commas or |' },
    },
    {
      key: 'status',
      label: { vi: 'Trạng thái', en: 'Status' },
      hint: { vi: 'published | draft | scheduled', en: 'published | draft | scheduled' },
    },
    { key: 'author', label: { vi: 'Tác giả', en: 'Author' } },
  ],
  sampleRows: [
    {
      titleVi: 'Xu hướng nội thất 2027',
      titleEn: 'Furniture trends 2027',
      slugVi: 'xu-huong-noi-that-2027',
      slugEn: 'furniture-trends-2027',
      excerptVi: 'Tổng quan xu hướng nội thất.',
      excerptEn: 'An overview of furniture trends.',
      bodyVi: '<p>Nội dung bài viết.</p>',
      bodyEn: '<p>Post body.</p>',
      category: 'Tin tức',
      format: 'standard',
      thumbnail: '',
      tags: 'nội thất, xu hướng',
      status: 'draft',
      author: 'Admin',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Post = getPostModel(conn);
    const docs = await Post.find({ isDeleted: { $ne: true } })
      .sort({ updatedAt: -1 })
      .limit(20_000)
      .lean();
    return docs.map((doc) => {
      const title = mapToRecord(doc.title);
      const slug = mapToRecord(doc.slug);
      const excerpt = mapToRecord(doc.excerpt);
      const body = mapToRecord(doc.body);
      return {
        titleVi: title.vi ?? '',
        titleEn: title.en ?? '',
        slugVi: slug.vi ?? '',
        slugEn: slug.en ?? '',
        excerptVi: excerpt.vi ?? '',
        excerptEn: excerpt.en ?? '',
        bodyVi: body.vi ?? '',
        bodyEn: body.en ?? '',
        category: doc.category ?? '',
        format: doc.format ?? 'standard',
        thumbnail: doc.thumbnail ?? '',
        tags: (doc.tags ?? []).join(', '),
        status: doc.status ?? 'draft',
        author: doc.author ?? '',
      };
    });
  },
  normalize(row: DataRow) {
    const title = readLocalized(row, 'title');
    const slug = readLocalized(row, 'slug');
    slug.vi = normalizeSlug(slug.vi || title.vi || title.en);
    slug.en = normalizeSlug(slug.en || title.en || title.vi);
    if (!slug.vi) throw new ImportRowError('Thiếu tiêu đề bài viết (titleVi/titleEn)');
    if (!title.vi) title.vi = slug.vi;
    if (!title.en) title.en = slug.en;
    const excerpt = readLocalized(row, 'excerpt');
    const body = readLocalized(row, 'body');
    return {
      key: slug.vi,
      payload: {
        title: toLocalizedMap(title),
        slug: toLocalizedMap(slug),
        slugIndex: buildSlugIndex(toLocalizedMap(slug)),
        excerpt: toLocalizedMap(excerpt),
        body: toLocalizedMap(body),
        category: asText(row.category).slice(0, 160) || 'Tin tức',
        format: asEnum(row.format, FORMATS, 'standard', 'Định dạng'),
        thumbnail: asText(row.thumbnail).slice(0, 2048),
        tags: parseTagList(row.tags).slice(0, 50),
        status: asEnum(row.status, STATUSES, 'draft', 'Trạng thái'),
        author: asText(row.author).slice(0, 120) || 'Admin',
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Post = getPostModel(conn);
    const payload = row.payload as Record<string, unknown> & {
      slug: Record<string, string>;
    };
    const slugValues = Object.values(payload.slug).filter(Boolean);
    const existing = await Post.findOne({ 'slugIndex.value': { $in: slugValues } }).lean();
    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(
          `Bài viết "${slugValues[0]}" đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
        );
      }
      await Post.updateOne(
        { _id: existing._id },
        { $set: { ...payload, ...restorePatch(), updatedAt: new Date() } }
      );
      return 'updated';
    }
    await Post.create({ ...payload, ...restorePatch() });
    return 'created';
  },
};

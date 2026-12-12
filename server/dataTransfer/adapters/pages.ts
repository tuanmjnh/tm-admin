import 'server-only';
import type { Connection } from 'mongoose';
import { getStaticPageModel, type StaticPageTemplate, type StaticPageStatus } from '@/server/models/StaticPage';
import { buildSlugIndex, mapToRecord } from '@/server/models/Post';
import { ImportRowError, type DataRow, type EntityAdapter, type ImportMode } from '../types';
import {
  asBoolean,
  asEnum,
  asText,
  normalizeSlug,
  readLocalized,
  restorePatch,
  toLocalizedMap,
} from './shared';

const TEMPLATES: readonly StaticPageTemplate[] = ['standard', 'landing', 'policy', 'contact'];
const STATUSES: readonly StaticPageStatus[] = ['published', 'draft'];

export const pagesAdapter: EntityAdapter = {
  key: 'pages',
  module: 'content',
  title: { vi: 'Trang tĩnh', en: 'Static pages' },
  description: {
    vi: 'Trang nội dung tĩnh với slug, SEO, mẫu hiển thị và trạng thái xuất bản.',
    en: 'Static content pages with slugs, SEO fields, templates, and publish status.',
  },
  fields: [
    { key: 'titleVi', label: { vi: 'Tiêu đề (VI)', en: 'Title (VI)' }, required: true },
    { key: 'titleEn', label: { vi: 'Tiêu đề (EN)', en: 'Title (EN)' } },
    { key: 'slugVi', label: { vi: 'Slug (VI)', en: 'Slug (VI)' } },
    { key: 'slugEn', label: { vi: 'Slug (EN)', en: 'Slug (EN)' } },
    { key: 'bodyVi', label: { vi: 'Nội dung (VI)', en: 'Body (VI)' }, hint: { vi: 'HTML', en: 'HTML' } },
    { key: 'bodyEn', label: { vi: 'Nội dung (EN)', en: 'Body (EN)' }, hint: { vi: 'HTML', en: 'HTML' } },
    { key: 'seoTitleVi', label: { vi: 'SEO title (VI)', en: 'SEO title (VI)' } },
    { key: 'seoTitleEn', label: { vi: 'SEO title (EN)', en: 'SEO title (EN)' } },
    { key: 'seoDescriptionVi', label: { vi: 'SEO description (VI)', en: 'SEO description (VI)' } },
    { key: 'seoDescriptionEn', label: { vi: 'SEO description (EN)', en: 'SEO description (EN)' } },
    {
      key: 'template',
      label: { vi: 'Mẫu trang', en: 'Template' },
      hint: { vi: 'standard | landing | policy | contact', en: 'standard | landing | policy | contact' },
    },
    { key: 'status', label: { vi: 'Trạng thái', en: 'Status' }, hint: { vi: 'published | draft', en: 'published | draft' } },
    { key: 'showInSitemap', label: { vi: 'Hiện trong sitemap', en: 'Show in sitemap' } },
    { key: 'author', label: { vi: 'Tác giả', en: 'Author' } },
  ],
  sampleRows: [
    {
      titleVi: 'Giới thiệu',
      titleEn: 'About us',
      slugVi: 'gioi-thieu',
      slugEn: 'about-us',
      bodyVi: '<p>Nội dung trang giới thiệu.</p>',
      bodyEn: '<p>About page content.</p>',
      seoTitleVi: 'Giới thiệu',
      seoTitleEn: 'About us',
      seoDescriptionVi: 'Câu chuyện thương hiệu',
      seoDescriptionEn: 'Our brand story',
      template: 'standard',
      status: 'published',
      showInSitemap: 'true',
      author: 'Admin',
    },
  ],
  async exportRows(conn: Connection): Promise<DataRow[]> {
    const Page = getStaticPageModel(conn);
    const docs = await Page.find({ isDeleted: { $ne: true } })
      .sort({ updatedAt: -1 })
      .limit(20_000)
      .lean();
    return docs.map((doc) => {
      const title = mapToRecord(doc.title);
      const slug = mapToRecord(doc.slug);
      const body = mapToRecord(doc.body);
      const seoTitle = mapToRecord(doc.seoTitle);
      const seoDescription = mapToRecord(doc.seoDescription);
      return {
        titleVi: title.vi ?? '',
        titleEn: title.en ?? '',
        slugVi: slug.vi ?? '',
        slugEn: slug.en ?? '',
        bodyVi: body.vi ?? '',
        bodyEn: body.en ?? '',
        seoTitleVi: seoTitle.vi ?? '',
        seoTitleEn: seoTitle.en ?? '',
        seoDescriptionVi: seoDescription.vi ?? '',
        seoDescriptionEn: seoDescription.en ?? '',
        template: doc.template ?? 'standard',
        status: doc.status ?? 'draft',
        showInSitemap: doc.showInSitemap !== false,
        author: doc.author ?? '',
      };
    });
  },
  normalize(row: DataRow) {
    const title = readLocalized(row, 'title');
    const slug = readLocalized(row, 'slug');
    slug.vi = normalizeSlug(slug.vi || title.vi || title.en);
    slug.en = normalizeSlug(slug.en || title.en || title.vi);
    if (!slug.vi) throw new ImportRowError('Thiếu tiêu đề trang (titleVi/titleEn)');
    if (!title.vi) title.vi = slug.vi;
    if (!title.en) title.en = slug.en;
    const seoTitle = readLocalized(row, 'seoTitle');
    const seoDescription = readLocalized(row, 'seoDescription');
    const body = readLocalized(row, 'body');
    return {
      key: slug.vi,
      payload: {
        title: toLocalizedMap(title),
        slug: toLocalizedMap(slug),
        slugIndex: buildSlugIndex(toLocalizedMap(slug)),
        body: toLocalizedMap(body),
        seoTitle: toLocalizedMap(seoTitle),
        seoDescription: toLocalizedMap(seoDescription),
        template: asEnum(row.template, TEMPLATES, 'standard', 'Mẫu trang'),
        status: asEnum(row.status, STATUSES, 'draft', 'Trạng thái'),
        showInSitemap: asBoolean(row.showInSitemap, true),
        author: asText(row.author).slice(0, 120) || 'Admin',
      },
    };
  },
  async apply(conn: Connection, row, mode: ImportMode) {
    const Page = getStaticPageModel(conn);
    const payload = row.payload as Record<string, unknown> & {
      slug: Record<string, string>;
    };
    const slugValues = Object.values(payload.slug).filter(Boolean);
    const existing = await Page.findOne({ 'slugIndex.value': { $in: slugValues } }).lean();
    if (existing) {
      if (mode === 'skip') return 'skipped';
      if (mode === 'fail') {
        throw new ImportRowError(
          `Trang "${slugValues[0]}" đã tồn tại${existing.isDeleted ? ' trong thùng rác' : ''}`
        );
      }
      await Page.updateOne(
        { _id: existing._id },
        { $set: { ...payload, ...restorePatch(), updatedAt: new Date() } }
      );
      return 'updated';
    }
    await Page.create({ ...payload, ...restorePatch() });
    return 'created';
  },
};

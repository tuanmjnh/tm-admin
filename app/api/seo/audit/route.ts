import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { normalizeLocalizedRecord } from '@/server/db/legacyCompat';
import { getPostModel } from '@/server/models/Post';
import { getStaticPageModel } from '@/server/models/StaticPage';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import {
  getContentRedirectModel,
  serializeContentRedirect,
} from '@/server/models/ContentRedirect';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type SeoIssueSeverity = 'critical' | 'warning' | 'info';
export type SeoEntityType = 'post' | 'page' | 'product' | 'redirect';

export interface SeoAuditIssue {
  id: string;
  entityType: SeoEntityType;
  entityId: string;
  title: string;
  pathOrSlug: string;
  severity: SeoIssueSeverity;
  code: string;
  messageVi: string;
  messageEn: string;
  routeHref: '/posts' | '/pages' | '/products' | '/redirects';
}

function firstText(rec: Record<string, string>, fallback = ''): string {
  return (rec.vi || rec.en || Object.values(rec).find((v) => v.trim()) || fallback).trim();
}

/**
 * GET /api/seo/audit
 * Scans Posts, Static Pages, Products, and SEO Redirects in MongoDB to compute
 * an actionable SEO Health Score (0-100) and categorized remediation list.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:seo-audit', 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many SEO audit requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Post = getPostModel(conn);
    const StaticPage = getStaticPageModel(conn);
    const Product = getProductModel(conn);
    const ContentRedirect = getContentRedirectModel(conn);

    const [rawPosts, rawPages, rawProducts, rawRedirects] = await Promise.all([
      Post.find({})
        .select('_id title slug excerpt thumbnail status')
        .limit(500)
        .lean(),
      StaticPage.find({})
        .select('_id title slug seoTitle seoDescription status showInSitemap')
        .limit(300)
        .lean(),
      Product.find({})
        .select('_id sku name title slug thumbnail seo status')
        .limit(800)
        .lean(),
      ContentRedirect.find({ isDeleted: { $ne: true } })
        .limit(1000)
        .lean(),
    ]);

    const issues: SeoAuditIssue[] = [];
    const pushIssue = (issue: Omit<SeoAuditIssue, 'id'>) => {
      issues.push({
        id: `${issue.entityType}-${issue.entityId}-${issue.code}-${issues.length}`,
        ...issue,
      });
    };

    // 1. Audit Posts
    const seenPostSlugs = new Map<string, string>();
    for (const raw of rawPosts) {
      const doc = raw as unknown as Record<string, unknown> & { _id: { toString: () => string } };
      const id = doc._id.toString();
      const titleRec = normalizeLocalizedRecord(doc.title);
      const slugRec = normalizeLocalizedRecord(doc.slug);
      const excerptRec = normalizeLocalizedRecord(doc.excerpt);
      const title = firstText(titleRec, '(Untitled post)');
      const slugVi = (slugRec.vi || '').trim().toLowerCase();
      const slugAny = firstText(slugRec);
      const excerptVi = (excerptRec.vi || '').trim();
      const thumbnail = typeof doc.thumbnail === 'string' ? doc.thumbnail.trim() : '';

      if (!slugAny) {
        pushIssue({
          entityType: 'post',
          entityId: id,
          title,
          pathOrSlug: '—',
          severity: 'critical',
          code: 'POST_MISSING_SLUG',
          messageVi: 'Bài viết chưa có đường dẫn URL (slug).',
          messageEn: 'Article is missing a URL slug.',
          routeHref: '/posts',
        });
      } else if (slugVi) {
        if (seenPostSlugs.has(slugVi)) {
          pushIssue({
            entityType: 'post',
            entityId: id,
            title,
            pathOrSlug: `/${slugVi}`,
            severity: 'critical',
            code: 'POST_DUPLICATE_SLUG',
            messageVi: `Trùng slug tiếng Việt "/${slugVi}" với bài viết khác.`,
            messageEn: `Duplicate Vietnamese slug "/${slugVi}" with another article.`,
            routeHref: '/posts',
          });
        } else {
          seenPostSlugs.set(slugVi, id);
        }
      }

      if (!excerptVi) {
        pushIssue({
          entityType: 'post',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'warning',
          code: 'POST_MISSING_EXCERPT',
          messageVi: 'Thiếu mô tả ngắn (excerpt/meta description) cho bài viết.',
          messageEn: 'Missing short excerpt / meta description.',
          routeHref: '/posts',
        });
      } else if (excerptVi.length > 170) {
        pushIssue({
          entityType: 'post',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'info',
          code: 'POST_EXCERPT_LONG',
          messageVi: `Mô tả ngắn hơi dài (${excerptVi.length} ký tự, khuyến nghị ≤ 160).`,
          messageEn: `Meta description is long (${excerptVi.length} chars; recommended ≤ 160).`,
          routeHref: '/posts',
        });
      }

      if (!thumbnail) {
        pushIssue({
          entityType: 'post',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'warning',
          code: 'POST_MISSING_THUMBNAIL',
          messageVi: 'Thiếu ảnh đại diện (OG Image) khi chia sẻ mạng xã hội.',
          messageEn: 'Missing cover image (OpenGraph thumbnail).',
          routeHref: '/posts',
        });
      }
    }

    // 2. Audit Static Pages
    for (const raw of rawPages) {
      const doc = raw as unknown as Record<string, unknown> & { _id: { toString: () => string } };
      const id = doc._id.toString();
      const titleRec = normalizeLocalizedRecord(doc.title);
      const slugRec = normalizeLocalizedRecord(doc.slug);
      const seoTitleRec = normalizeLocalizedRecord(doc.seoTitle);
      const seoDescRec = normalizeLocalizedRecord(doc.seoDescription);
      const title = firstText(titleRec, '(Untitled page)');
      const slugAny = firstText(slugRec);
      const seoTitle = firstText(seoTitleRec);
      const seoDesc = firstText(seoDescRec);

      if (!slugAny) {
        pushIssue({
          entityType: 'page',
          entityId: id,
          title,
          pathOrSlug: '—',
          severity: 'critical',
          code: 'PAGE_MISSING_SLUG',
          messageVi: 'Trang tĩnh chưa có đường dẫn slug.',
          messageEn: 'Static page is missing a URL slug.',
          routeHref: '/pages',
        });
      }
      if (!seoTitle) {
        pushIssue({
          entityType: 'page',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'warning',
          code: 'PAGE_MISSING_SEO_TITLE',
          messageVi: 'Chưa thiết lập thẻ tiêu đề SEO (meta title).',
          messageEn: 'Missing SEO meta title.',
          routeHref: '/pages',
        });
      } else if (seoTitle.length > 65) {
        pushIssue({
          entityType: 'page',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'info',
          code: 'PAGE_SEO_TITLE_LONG',
          messageVi: `Tiêu đề SEO dài ${seoTitle.length} ký tự (khuyến nghị ≤ 60).`,
          messageEn: `SEO title is ${seoTitle.length} chars (recommended ≤ 60).`,
          routeHref: '/pages',
        });
      }
      if (!seoDesc) {
        pushIssue({
          entityType: 'page',
          entityId: id,
          title,
          pathOrSlug: slugAny ? `/${slugAny}` : '—',
          severity: 'warning',
          code: 'PAGE_MISSING_SEO_DESC',
          messageVi: 'Chưa thiết lập mô tả SEO (meta description).',
          messageEn: 'Missing SEO meta description.',
          routeHref: '/pages',
        });
      }
    }

    // 3. Audit Products
    const seenProductSlugs = new Map<string, string>();
    for (const raw of rawProducts) {
      const p = serializeProduct(
        raw as unknown as Record<string, unknown> & { _id: { toString: () => string } }
      );
      const title = firstText(p.name, p.sku || '(Unnamed product)');
      const slugVi = (p.slug.vi || '').trim().toLowerCase();
      const slugAny = firstText(p.slug);
      const metaTitle = firstText(p.seo.metaTitle);
      const metaDesc = firstText(p.seo.metaDescription);

      if (!slugAny) {
        pushIssue({
          entityType: 'product',
          entityId: p.id,
          title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
          pathOrSlug: '—',
          severity: 'critical',
          code: 'PRODUCT_MISSING_SLUG',
          messageVi: 'Sản phẩm thiếu đường dẫn URL (slug).',
          messageEn: 'Product is missing a URL slug.',
          routeHref: '/products',
        });
      } else if (slugVi) {
        if (seenProductSlugs.has(slugVi)) {
          pushIssue({
            entityType: 'product',
            entityId: p.id,
            title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
            pathOrSlug: `/san-pham/${slugVi}`,
            severity: 'critical',
            code: 'PRODUCT_DUPLICATE_SLUG',
            messageVi: `Trùng slug sản phẩm "/${slugVi}".`,
            messageEn: `Duplicate product slug "/${slugVi}".`,
            routeHref: '/products',
          });
        } else {
          seenProductSlugs.set(slugVi, p.id);
        }
      }

      if (!metaTitle) {
        pushIssue({
          entityType: 'product',
          entityId: p.id,
          title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
          pathOrSlug: slugAny ? `/san-pham/${slugAny}` : p.sku || '—',
          severity: 'warning',
          code: 'PRODUCT_MISSING_META_TITLE',
          messageVi: 'Sản phẩm chưa có tiêu đề SEO (metaTitle). Có thể dùng AI tạo tự động.',
          messageEn: 'Product is missing SEO metaTitle (can be auto-generated with AI).',
          routeHref: '/products',
        });
      }

      if (!metaDesc) {
        pushIssue({
          entityType: 'product',
          entityId: p.id,
          title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
          pathOrSlug: slugAny ? `/san-pham/${slugAny}` : p.sku || '—',
          severity: 'warning',
          code: 'PRODUCT_MISSING_META_DESC',
          messageVi: 'Sản phẩm chưa có mô tả SEO (metaDescription).',
          messageEn: 'Product is missing SEO metaDescription.',
          routeHref: '/products',
        });
      }

      if (!p.thumbnail) {
        pushIssue({
          entityType: 'product',
          entityId: p.id,
          title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
          pathOrSlug: slugAny ? `/san-pham/${slugAny}` : p.sku || '—',
          severity: 'warning',
          code: 'PRODUCT_MISSING_IMAGE',
          messageVi: 'Sản phẩm chưa có ảnh đại diện hiển thị trên Google Shopping / OG.',
          messageEn: 'Product is missing a primary thumbnail image.',
          routeHref: '/products',
        });
      }

      if (!p.name.en?.trim()) {
        pushIssue({
          entityType: 'product',
          entityId: p.id,
          title: `${p.sku ? `[${p.sku}] ` : ''}${title}`,
          pathOrSlug: slugAny ? `/san-pham/${slugAny}` : p.sku || '—',
          severity: 'info',
          code: 'PRODUCT_MISSING_EN_LOCALE',
          messageVi: 'Sản phẩm chưa có bản dịch tên tiếng Anh (EN).',
          messageEn: 'Product is missing English (EN) localized name.',
          routeHref: '/products',
        });
      }
    }

    // 4. Audit Redirects (self-loops, duplicates, chains)
    const redirects = rawRedirects.map((r) =>
      serializeContentRedirect(
        r as unknown as Record<string, unknown> & { _id: { toString: () => string } }
      )
    );
    const activeFromMap = new Map<string, string>();
    const seenFromPaths = new Set<string>();
    for (const r of redirects) {
      if (r.active && r.fromPath) {
        activeFromMap.set(r.fromPath.toLowerCase(), r.toPath.toLowerCase());
      }
    }

    for (const r of redirects) {
      const fromLow = r.fromPath.toLowerCase();
      const toLow = r.toPath.toLowerCase();

      if (!r.fromPath || !r.toPath) {
        pushIssue({
          entityType: 'redirect',
          entityId: r.id,
          title: `${r.fromPath || '(empty)'} → ${r.toPath || '(empty)'}`,
          pathOrSlug: r.fromPath || '—',
          severity: 'critical',
          code: 'REDIRECT_INCOMPLETE',
          messageVi: 'Quy tắc chuyển hướng thiếu đường dẫn nguồn hoặc đích.',
          messageEn: 'Redirect rule is missing a source or destination path.',
          routeHref: '/redirects',
        });
        continue;
      }

      if (fromLow === toLow) {
        pushIssue({
          entityType: 'redirect',
          entityId: r.id,
          title: `${r.fromPath} → ${r.toPath}`,
          pathOrSlug: r.fromPath,
          severity: 'critical',
          code: 'REDIRECT_SELF_LOOP',
          messageVi: 'Phát hiện vòng lặp chuyển hướng tự trỏ về chính nó.',
          messageEn: 'Redirect self-loop detected (source equals target).',
          routeHref: '/redirects',
        });
      }

      if (seenFromPaths.has(fromLow)) {
        pushIssue({
          entityType: 'redirect',
          entityId: r.id,
          title: `${r.fromPath} → ${r.toPath}`,
          pathOrSlug: r.fromPath,
          severity: 'critical',
          code: 'REDIRECT_DUPLICATE_SOURCE',
          messageVi: `Đường dẫn nguồn "${r.fromPath}" bị khai báo trùng lặp.`,
          messageEn: `Duplicate redirect source path "${r.fromPath}".`,
          routeHref: '/redirects',
        });
      } else {
        seenFromPaths.add(fromLow);
      }

      if (r.active && activeFromMap.has(toLow) && toLow !== fromLow) {
        const nextHop = activeFromMap.get(toLow) ?? '';
        pushIssue({
          entityType: 'redirect',
          entityId: r.id,
          title: `${r.fromPath} → ${r.toPath} → ${nextHop}`,
          pathOrSlug: r.fromPath,
          severity: 'warning',
          code: 'REDIRECT_CHAIN',
          messageVi: `Phát hiện chuỗi chuyển hướng nhiều bước (nên trỏ thẳng tới "${nextHop}").`,
          messageEn: `Redirect chain detected (point directly to "${nextHop}").`,
          routeHref: '/redirects',
        });
      }
    }

    const severityRank: Record<SeoIssueSeverity, number> = {
      critical: 0,
      warning: 1,
      info: 2,
    };
    issues.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    const criticalCount = issues.filter((i) => i.severity === 'critical').length;
    const warningCount = issues.filter((i) => i.severity === 'warning').length;
    const infoCount = issues.filter((i) => i.severity === 'info').length;
    const totalScanned =
      rawPosts.length + rawPages.length + rawProducts.length + redirects.length;

    // Weighted SEO Health Score (0-100) normalized against scanned records
    const denominator = Math.max(10, totalScanned * 2);
    const weightedPenalty = criticalCount * 5 + warningCount * 1.6 + infoCount * 0.4;
    const score =
      totalScanned === 0
        ? 100
        : Math.max(0, Math.min(100, Math.round(100 - (weightedPenalty / denominator) * 100)));

    return NextResponse.json(
      {
        checkedAt: new Date().toISOString(),
        score,
        summary: {
          totalScanned,
          postsScanned: rawPosts.length,
          pagesScanned: rawPages.length,
          productsScanned: rawProducts.length,
          redirectsScanned: redirects.length,
          criticalCount,
          warningCount,
          infoCount,
          totalIssues: issues.length,
        },
        issues: issues.slice(0, 500),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'seo.audit.failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to run SEO health audit' },
      { status: 500, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { clampPagination, resolveLocalized } from '@tuanmjnh/tm-core';
import type { PublicPostsResponse } from '@tuanmjnh/tm-admin-contracts/public/v1';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatLanguages,
  loadCompatSystemConfig,
  normalizeLocalizedRecord,
} from '@/server/db/legacyCompat';
import { getPostModel, type PostDoc } from '@/server/models/Post';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { localeCodeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public read-only published articles API for TM-Site.
 * Strictly filters status: 'published' and resolves localized fields server-side.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'public:posts', 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfterSec),
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }

  const params = req.nextUrl.searchParams;
  const rawLocale = params.get('locale') ?? 'vi';
  const parsedLocale = localeCodeSchema.safeParse(rawLocale);
  const locale = parsedLocale.success ? parsedLocale.data : 'vi';

  const { page, limit, skip } = clampPagination({
    page: params.get('page'),
    limit: params.get('limit'),
    defaultLimit: 20,
    maxLimit: 50,
  });
  const slugFilter = params.get('slug')?.trim().toLowerCase() ?? '';

  if (slugFilter.length > 200) {
    return NextResponse.json(
      { error: 'Invalid slug parameter' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Service unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const [{ config: configDoc }, languages] = await Promise.all([
      loadCompatSystemConfig(conn),
      loadCompatLanguages(conn, true),
    ]);
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { error: 'Public API disabled' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const defaultLocale =
      configDoc?.localization?.defaultSiteLocale ??
      languages.find((l) => l.isDefault)?.code ??
      'vi';

    const Post = getPostModel(conn);
    const query: Record<string, unknown> = { status: 'published', isDeleted: { $ne: true } };
    if (slugFilter) {
      query.slugIndex = { $elemMatch: { value: slugFilter } };
    }

    const [docs, total] = await Promise.all([
      Post.find(query)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments(query),
    ]);

    const payload: PublicPostsResponse = {
      locale,
      page,
      limit,
      total,
      items: docs.map((d) => {
        const doc = d as unknown as PostDoc & { _id: { toString: () => string } };
        const raw = d as unknown as Record<string, unknown>;
        const resolvedTitle = resolveLocalized(normalizeLocalizedRecord(doc.title), locale, defaultLocale);
        const resolvedExcerpt = resolveLocalized(
          normalizeLocalizedRecord(doc.excerpt ?? raw.summary ?? raw.desc),
          locale,
          defaultLocale
        );
        return {
          id: doc._id.toString(),
          title: resolvedTitle,
          slug: resolveLocalized(normalizeLocalizedRecord(doc.slug), locale, defaultLocale),
          excerpt: resolvedExcerpt,
          body: sanitizeRichHtml(
            resolveLocalized(
              normalizeLocalizedRecord(doc.body ?? raw.content),
              locale,
              defaultLocale
            )
          ),
          thumbnail:
            typeof doc.thumbnail === 'string'
              ? doc.thumbnail
              : typeof raw.image === 'string'
                ? raw.image
                : '',
          gallery: Array.isArray(doc.gallery) ? doc.gallery : [],
          format:
            !doc.format || doc.format === '3d'
              ? 'standard'
              : (doc.format as PublicPostsResponse['items'][number]['format']),
          model3d: doc.model3d
            ? {
                url: doc.model3d.url,
                format: doc.model3d.format,
                posterUrl: doc.model3d.posterUrl,
                ...(doc.model3d.usdzUrl ? { usdzUrl: doc.model3d.usdzUrl } : {}),
                autoRotate: Boolean(doc.model3d.autoRotate),
                cameraControls: doc.model3d.cameraControls !== false,
                autoPlayAnimation: Boolean(doc.model3d.autoPlayAnimation),
              }
            : null,
          seo: {
            metaTitle:
              resolveLocalized(normalizeLocalizedRecord(doc.seoTitle), locale, defaultLocale) ||
              resolvedTitle,
            metaDescription:
              resolveLocalized(
                normalizeLocalizedRecord(doc.seoDescription),
                locale,
                defaultLocale
              ) || resolvedExcerpt,
          },
          tags: Array.isArray(doc.tags) ? doc.tags : [],
          category: typeof doc.category === 'string' ? doc.category : '',
          author: typeof doc.author === 'string' ? doc.author : '',
          updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : new Date().toISOString(),
        };
      }),
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    logServerEvent('error', 'public.posts.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load public posts' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { resolveLocalized } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { getLanguageModel } from '@/server/models/Language';
import { getPostModel, mapToRecord, type PostDoc } from '@/server/models/Post';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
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

  const page = Math.max(1, Number.parseInt(params.get('page') ?? '1', 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(params.get('limit') ?? '20', 10) || 20));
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
    const SystemConfig = getSystemConfigModel(conn);
    const configDoc = await SystemConfig.findOne({ key: 'primary' }).lean();
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { error: 'Public API disabled' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const Language = getLanguageModel(conn);
    const defaultLang = await Language.findOne({ isDefault: true }).lean();
    const defaultLocale = defaultLang?.code ?? 'vi';

    const Post = getPostModel(conn);
    const query: Record<string, unknown> = { status: 'published' };
    if (slugFilter) {
      query.slugIndex = { $elemMatch: { value: slugFilter } };
    }

    const [docs, total] = await Promise.all([
      Post.find(query)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Post.countDocuments(query),
    ]);

    return NextResponse.json(
      {
        locale,
        page,
        limit,
        total,
        items: docs.map((d) => {
          const doc = d as unknown as PostDoc & { _id: { toString: () => string } };
          return {
            id: doc._id.toString(),
            title: resolveLocalized(mapToRecord(doc.title), locale, defaultLocale),
            slug: resolveLocalized(mapToRecord(doc.slug), locale, defaultLocale),
            body: sanitizeRichHtml(resolveLocalized(mapToRecord(doc.body), locale, defaultLocale)),
            category: doc.category,
            author: doc.author,
            updatedAt: doc.updatedAt,
          };
        }),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          'X-Request-Id': requestId,
        },
      }
    );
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

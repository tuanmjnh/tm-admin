import { NextRequest, NextResponse } from 'next/server';
import { resolveLocalized } from '@tuanmjnh/tm-core';
import type { PublicPagesResponse } from '@tuanmjnh/tm-admin-contracts/public/v1';
import {
  buildCompanyLegalTokens,
  expandLegalSlugAliases,
  resolveLegalTokens,
} from '@/lib/legalPlaceholders';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getTenantBranding } from '@/lib/tenantBranding.server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatCompany,
  loadCompatLanguages,
  loadCompatSystemConfig,
  normalizeLocalizedRecord,
} from '@/server/db/legacyCompat';
import { getStaticPageModel, type StaticPageDoc } from '@/server/models/StaticPage';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { localeCodeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public read-only published static pages & SEO API for TM-Site.
 * Strictly returns status: 'published' with locale-resolved content and SEO metadata.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'public:pages', 120, 60_000);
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
    const [{ config: configDoc }, { company }, languages] = await Promise.all([
      loadCompatSystemConfig(conn),
      loadCompatCompany(conn),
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

    const branding = getTenantBranding();
    const fallbackContact = process.env.CONTACT_EMAIL?.trim() || 'support@tuanmjnh.dev';
    const tokens = buildCompanyLegalTokens(company, locale, defaultLocale, {
      brandName: branding.brand.name,
      email: fallbackContact,
    });

    const StaticPage = getStaticPageModel(conn);
    const query: Record<string, unknown> = { status: 'published', isDeleted: { $ne: true } };
    if (slugFilter) {
      const slugAliases = expandLegalSlugAliases(slugFilter);
      query.slugIndex = {
        $elemMatch: {
          value: slugAliases.length > 1 ? { $in: slugAliases } : slugFilter,
        },
      };
    }

    const docs = await StaticPage.find(query).sort({ updatedAt: -1 }).limit(100).lean();

    const payload: PublicPagesResponse = {
      locale,
      total: docs.length,
      items: docs.map((d) => {
        const doc = d as unknown as StaticPageDoc & { _id: { toString: () => string } };
        const rawTitle = resolveLocalized(normalizeLocalizedRecord(doc.title), locale, defaultLocale);
        const title = resolveLegalTokens(rawTitle, tokens);
        const rawSeoTitle = resolveLocalized(
          normalizeLocalizedRecord(doc.seoTitle),
          locale,
          defaultLocale,
          title
        );
        const seoTitle = resolveLegalTokens(rawSeoTitle, tokens);
        const rawSeoDesc = resolveLocalized(
          normalizeLocalizedRecord(doc.seoDescription),
          locale,
          defaultLocale
        );
        const sanitizedBody = sanitizeRichHtml(
          resolveLocalized(normalizeLocalizedRecord(doc.body), locale, defaultLocale)
        );
        return {
          id: doc._id.toString(),
          title,
          slug: resolveLocalized(normalizeLocalizedRecord(doc.slug), locale, defaultLocale),
          body: resolveLegalTokens(sanitizedBody, tokens, { escapeHtml: true }),
          template: doc.template ?? 'standard',
          showInSitemap: doc.showInSitemap !== false,
          seo: {
            title: seoTitle,
            description: resolveLegalTokens(rawSeoDesc, tokens),
          },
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
    logServerEvent('error', 'public.pages.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load public pages' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

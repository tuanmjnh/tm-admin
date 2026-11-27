import { NextRequest, NextResponse } from 'next/server';
import { resolveLocalized } from '@/lib/i18n/messages';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCategoryModel, type CategoryDoc } from '@/server/models/Category';
import { getCompanyModel, type CompanyDoc } from '@/server/models/Company';
import { getLanguageModel } from '@/server/models/Language';
import { getMenuItemModel, type MenuItemDoc } from '@/server/models/MenuItem';
import { mapToRecord } from '@/server/models/Post';
import { getSystemConfigModel } from '@/server/models/SystemConfig';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { localeCodeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizePublicHref(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//')) return '/';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '/';
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('#') ||
    /^https?:\/\//i.test(trimmed) ||
    /^mailto:/i.test(trimmed) ||
    /^tel:/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '/';
}

/**
 * Public read-only bootstrap endpoint for TM-Site consumers.
 * Returns only public brand metadata, active locales, resolved menus, and active categories.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'public:bootstrap', 120, 60_000);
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

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Service unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const rawLocale = req.nextUrl.searchParams.get('locale') ?? 'vi';
  const parsedLocale = localeCodeSchema.safeParse(rawLocale);
  const locale = parsedLocale.success ? parsedLocale.data : 'vi';

  try {
    const SystemConfig = getSystemConfigModel(conn);
    const configDoc = await SystemConfig.findOne({ key: 'primary' }).lean();
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { error: 'Public API disabled' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const Company = getCompanyModel(conn);
    const Language = getLanguageModel(conn);
    const Category = getCategoryModel(conn);
    const MenuItem = getMenuItemModel(conn);

    const [companyDoc, languageDocs, categoryDocs, menuDocs] = await Promise.all([
      Company.findOne({ key: 'primary' }).lean(),
      Language.find({ enabled: true }).sort({ isDefault: -1, code: 1 }).lean(),
      Category.find({ active: true }).sort({ sortOrder: 1 }).lean(),
      MenuItem.find({ active: true }).sort({ sortOrder: 1, createdAt: 1 }).lean(),
    ]);

    const defaultLocale =
      configDoc?.localization?.defaultSiteLocale ??
      languageDocs.find((l) => l.isDefault)?.code ??
      'vi';
    const company = companyDoc as unknown as CompanyDoc | null;
    const enabledCurrencies = (configDoc?.finance?.currencies ?? [])
      .filter((c) => c.enabled)
      .map((c) => ({
        code: c.code,
        name: c.name,
        symbol: c.symbol,
        exchangeRate: c.exchangeRate,
        decimalPlaces: c.decimalPlaces,
      }));

    const resolvedMenus = menuDocs.map((m) => {
      const doc = m as unknown as MenuItemDoc & { _id: { toString: () => string } };
      return {
        id: doc._id.toString(),
        location: doc.location,
        label: resolveLocalized(mapToRecord(doc.label), locale, defaultLocale),
        href: sanitizePublicHref(resolveLocalized(mapToRecord(doc.href), locale, defaultLocale, '/')),
        linkType: doc.linkType ?? 'internal',
        parentId: doc.parentId ?? null,
        openInNewTab: Boolean(doc.openInNewTab),
        sortOrder: doc.sortOrder ?? 0,
      };
    });

    return NextResponse.json(
      {
        locale,
        defaultLocale,
        languages: languageDocs.map((l) => ({
          code: l.code,
          name: l.name,
          nativeName: l.nativeName,
          isDefault: l.isDefault,
        })),
        company: company
          ? {
              companyName: resolveLocalized(mapToRecord(company.companyName), locale, defaultLocale),
              brandName: company.brandName,
              email: company.email,
              phone: company.phone,
              address: company.address,
              about: resolveLocalized(mapToRecord(company.about), locale, defaultLocale),
            }
          : null,
        seo: {
          titleTemplate: configDoc?.seoTitleTemplate ?? '%s',
          siteShortName: configDoc?.siteShortName ?? '',
        },
        localization: {
          fallbackLocale: configDoc?.localization?.fallbackLocale ?? defaultLocale,
          autoDetectLocale: configDoc?.localization?.autoDetectLocale ?? true,
          urlStrategy: configDoc?.localization?.urlStrategy ?? 'prefix_except_default',
          country: configDoc?.localization?.country ?? 'VN',
          measurementUnit: configDoc?.localization?.measurementUnit ?? 'metric',
        },
        dateTime: {
          timezone: configDoc?.dateTime?.timezone ?? configDoc?.timezone ?? 'Asia/Ho_Chi_Minh',
          dateFormat: configDoc?.dateTime?.dateFormat ?? 'DD/MM/YYYY',
          timeFormat: configDoc?.dateTime?.timeFormat ?? '24h',
          firstDayOfWeek: configDoc?.dateTime?.firstDayOfWeek ?? 'monday',
          numberFormat: configDoc?.dateTime?.numberFormat ?? 'vi-VN',
        },
        currency: {
          baseCurrency: configDoc?.finance?.baseCurrency ?? 'VND',
          currencyPosition: configDoc?.finance?.currencyPosition ?? 'suffix',
          currencySpace: configDoc?.finance?.currencySpace ?? true,
          decimalPlaces: configDoc?.finance?.decimalPlaces ?? 0,
          taxEnabled: configDoc?.finance?.taxEnabled ?? true,
          taxRate: configDoc?.finance?.taxRate ?? 8,
          taxInclusive: configDoc?.finance?.taxInclusive ?? true,
          currencies: enabledCurrencies,
        },
        menus: {
          header: resolvedMenus.filter((m) => m.location === 'header'),
          footer: resolvedMenus.filter((m) => m.location === 'footer'),
          quick: resolvedMenus.filter((m) => m.location === 'quick'),
        },
        categories: categoryDocs.map((c) => {
          const doc = c as unknown as CategoryDoc & { _id: { toString: () => string } };
          return {
            id: doc._id.toString(),
            type: doc.type,
            parentId: doc.parentId ?? null,
            name: resolveLocalized(mapToRecord(doc.name), locale, defaultLocale),
            slug: resolveLocalized(mapToRecord(doc.slug), locale, defaultLocale),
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
    logServerEvent('error', 'public.bootstrap.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load public data' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

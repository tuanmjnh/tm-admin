import { NextRequest, NextResponse } from 'next/server';
import { resolveLocalized } from '@/lib/i18n/messages';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatCompany,
  loadCompatLanguages,
  loadCompatSystemConfig,
  normalizeLocalizedRecord,
} from '@/server/db/legacyCompat';
import { getCategoryModel, type CategoryDoc } from '@/server/models/Category';
import {
  getMenuItemModel,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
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
  // Clean relative slug without protocol (common in legacy nuxt4-cms menu items)
  if (/^[a-zA-Z0-9][a-zA-Z0-9/_\-.?=&%#]*$/.test(trimmed) && !trimmed.includes(':')) {
    return `/${trimmed}`;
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
    const { config: configDoc } = await loadCompatSystemConfig(conn);
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { error: 'Public API disabled' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const Category = getCategoryModel(conn);
    const MenuItem = getMenuItemModel(conn);

    const [{ company }, languages, categoryDocs, menuItemDocs, rawMenus] = await Promise.all([
      loadCompatCompany(conn),
      loadCompatLanguages(conn, true),
      Category.find({ isDeleted: { $ne: true } })
        .sort({ sortOrder: 1, sort: 1, createdAt: 1 })
        .limit(300)
        .lean(),
      MenuItem.find({ isDeleted: { $ne: true } })
        .sort({ location: 1, sortOrder: 1, sort: 1, createdAt: 1 })
        .limit(500)
        .lean(),
      conn.db
        ? conn.db.collection('menus').find({ isDeleted: { $ne: true } }).sort({ sort: 1 }).toArray()
        : Promise.resolve([]),
    ]);

    const menuPositionById = new Map<string, string>();
    for (const m of rawMenus) {
      const id = m._id.toString();
      const pos = typeof m.position === 'string' ? m.position : 'header';
      menuPositionById.set(id, pos);
    }

    const defaultLocale =
      configDoc?.localization?.defaultSiteLocale ??
      languages.find((l) => l.isDefault)?.code ??
      'vi';

    const enabledCurrencies = (configDoc?.finance?.currencies ?? [])
      .filter((c) => c.enabled)
      .map((c) => ({
        code: c.code,
        name: c.name,
        symbol: c.symbol,
        exchangeRate: c.exchangeRate,
        decimalPlaces: c.decimalPlaces,
      }));

    const resolvedMenus = menuItemDocs
      .map((m) =>
        serializeMenuItem(
          m as unknown as MenuItemDoc & { _id: { toString: () => string } },
          menuPositionById
        )
      )
      .filter((item) => item.active)
      .map((item) => ({
        id: item.id,
        menuId: item.menuId,
        location: item.location,
        label: resolveLocalized(normalizeLocalizedRecord(item.label), locale, defaultLocale),
        href: sanitizePublicHref(
          resolveLocalized(normalizeLocalizedRecord(item.href), locale, defaultLocale, '/')
        ),
        linkType: item.linkType,
        parentId: item.parentId,
        openInNewTab: item.openInNewTab,
        sortOrder: item.sortOrder,
      }));

    const resolvedCategories = categoryDocs
      .filter((c) => {
        const raw = c as unknown as Record<string, unknown>;
        if (raw.active === false || raw.isActive === false) return false;
        return true;
      })
      .map((c) => {
        const doc = c as unknown as CategoryDoc & { _id: { toString: () => string } };
        const raw = c as unknown as Record<string, unknown>;
        let nameRec = normalizeLocalizedRecord(raw.name ?? raw.title);
        let slugRec = normalizeLocalizedRecord(raw.slug);
        if (Object.keys(nameRec).length === 0 && raw.locales && typeof raw.locales === 'object') {
          const locs = raw.locales as Record<string, Record<string, unknown>>;
          const nextName: Record<string, string> = {};
          const nextSlug: Record<string, string> = {};
          for (const [lang, val] of Object.entries(locs)) {
            if (val && typeof val === 'object') {
              if (typeof val.title === 'string') nextName[lang] = val.title;
              else if (typeof val.name === 'string') nextName[lang] = val.name;
              if (typeof val.slug === 'string') nextSlug[lang] = val.slug;
            }
          }
          nameRec = normalizeLocalizedRecord(nextName);
          slugRec = normalizeLocalizedRecord(nextSlug);
        }
        return {
          id: doc._id.toString(),
          type: raw.type === 'product' ? 'product' : 'post',
          parentId: raw.parentId ? String(raw.parentId) : raw.parent ? String(raw.parent) : null,
          name: resolveLocalized(nameRec, locale, defaultLocale),
          slug: resolveLocalized(slugRec, locale, defaultLocale),
        };
      });

    return NextResponse.json(
      {
        locale,
        defaultLocale,
        languages: languages.map((l) => ({
          code: l.code,
          name: l.name,
          nativeName: l.nativeName,
          isDefault: l.isDefault,
        })),
        company: company
          ? {
              companyName: resolveLocalized(company.companyName, locale, defaultLocale),
              brandName: company.brandName,
              email: company.email,
              phone: company.phone,
              address: company.address,
              about: resolveLocalized(company.about, locale, defaultLocale),
              ...(company.website ? { website: company.website } : {}),
              ...(company.hotline ? { hotline: company.hotline } : {}),
              ...(company.logo ? { logo: company.logo } : {}),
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
        categories: resolvedCategories,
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

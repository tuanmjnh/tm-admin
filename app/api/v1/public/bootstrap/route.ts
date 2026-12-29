import { NextRequest, NextResponse } from 'next/server';
import { resolveLocalized, sanitizePublicHref } from '@tuanmjnh/tm-core';
import {
  buildPublicMenuTree,
  type PublicBootstrapResponse,
  type PublicMenuItem,
  type PublicMenuTreeNode,
} from '@tuanmjnh/tm-admin-contracts/public/v1';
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
  normalizeMenuLocation,
  serializeMenuItem,
  type MenuItemDoc,
} from '@/server/models/MenuItem';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { localeCodeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function flattenSafePublicMenuTree(nodes: readonly PublicMenuTreeNode[]): PublicMenuItem[] {
  const out: PublicMenuItem[] = [];
  const walk = (list: readonly PublicMenuTreeNode[], parentId: string | null) => {
    for (const node of list) {
      out.push({
        id: node.id,
        menuId: node.menuId,
        location: node.location,
        label: node.label,
        href: node.href,
        linkType: node.linkType,
        parentId,
        openInNewTab: node.openInNewTab,
        sortOrder: node.sortOrder,
      });
      if (node.children.length > 0) {
        walk(node.children, node.id);
      }
    }
  };
  walk(nodes, null);
  return out;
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
        ? conn.db.collection('menus').find({}).sort({ sort: 1 }).toArray()
        : Promise.resolve([]),
    ]);

    const menuPositionById = new Map<string, string>();
    const blockedMenuGroupIds = new Set<string>();
    for (const m of rawMenus) {
      const id = m._id.toString();
      const rawGroup = m as unknown as Record<string, unknown>;
      const isDeleted = rawGroup.isDeleted === true;
      const isInactive =
        rawGroup.isActive === false ||
        rawGroup.active === false ||
        rawGroup.status === 'inactive';
      if (isDeleted || isInactive) {
        blockedMenuGroupIds.add(id);
        continue;
      }
      const pos = normalizeMenuLocation(rawGroup.position ?? rawGroup.location);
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

    const serializedMenuInputs = menuItemDocs
      .map((m) =>
        serializeMenuItem(
          m as unknown as MenuItemDoc & { _id: { toString: () => string } },
          menuPositionById
        )
      )
      .filter((item) => !item.menuId || !blockedMenuGroupIds.has(item.menuId))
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
        active: item.active,
      }));

    const buildSafeLocationMenu = (location: 'header' | 'footer' | 'quick'): PublicMenuItem[] =>
      flattenSafePublicMenuTree(
        buildPublicMenuTree(serializedMenuInputs.filter((item) => item.location === location))
      );

    const resolvedMenus = [
      ...buildSafeLocationMenu('header'),
      ...buildSafeLocationMenu('footer'),
      ...buildSafeLocationMenu('quick'),
    ];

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

    const payload: PublicBootstrapResponse & {
      seo: PublicBootstrapResponse['seo'] & {
        defaultTitle?: string;
        defaultDescription?: string;
        ogImage?: string;
        footerNote?: string;
      };
      inventory?: {
        mode: 'off' | 'simple' | 'full';
      };
    } = {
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
            ...(Array.isArray(company.addresses) && company.addresses.length > 0
              ? {
                  addresses: company.addresses
                    .filter((loc) => loc.isActive !== false)
                    .map((loc) => ({
                      id: loc.id,
                      label: resolveLocalized(loc.label, locale, defaultLocale),
                      address: resolveLocalized(loc.address, locale, defaultLocale),
                      fullAddress: resolveLocalized(
                        loc.fullAddress,
                        locale,
                        defaultLocale,
                        resolveLocalized(loc.address, locale, defaultLocale)
                      ),
                      ...(loc.phone ? { phone: loc.phone } : {}),
                      ...(loc.email ? { email: loc.email } : {}),
                      mapEmbed: loc.mapEmbed ?? null,
                      isDefault: Boolean(loc.isDefault),
                      sortOrder: loc.sortOrder,
                    })),
                }
              : {}),
          }
        : null,
      seo: {
        titleTemplate: configDoc?.seoTitleTemplate ?? '%s',
        siteShortName: configDoc?.siteShortName ?? '',
        ...(company?.seoDefaults
          ? {
              ...(company.seoDefaults.metaTitle
                ? { defaultTitle: company.seoDefaults.metaTitle }
                : {}),
              ...(company.seoDefaults.metaDescription
                ? { defaultDescription: company.seoDefaults.metaDescription }
                : {}),
              ...(company.seoDefaults.ogImage
                ? { ogImage: company.seoDefaults.ogImage }
                : {}),
              ...(company.seoDefaults.footerNote
                ? { footerNote: company.seoDefaults.footerNote }
                : {}),
            }
          : {}),
      },
      inventory: {
        mode: configDoc?.inventory?.mode ?? 'full',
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
      categories: resolvedCategories.map((c) => ({
        ...c,
        type: c.type === 'product' ? 'product' : 'post',
      })),
    };

    return NextResponse.json(payload, {
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
        'X-Request-Id': requestId,
      },
    });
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

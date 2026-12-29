import { NextRequest, NextResponse } from 'next/server';
import { clampPagination, resolveLocalized } from '@tuanmjnh/tm-core';
import type { PublicProductsResponse } from '@tuanmjnh/tm-admin-contracts/public/v1';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  loadCompatLanguages,
  loadCompatSystemConfig,
} from '@/server/db/legacyCompat';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { hydrateLegacyProducts } from '@/server/products/legacyMediaFallback';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { localeCodeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public read-only catalog API for TM-Site.
 * Returns only active/out_of_stock products with locale-resolved names, descriptions,
 * images (thumbnail + gallery), public pricing, variants, options, attributes, and SEO.
 * Never exposes internal costPrice.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'public:products', 120, 60_000);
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
  const categoryId = params.get('categoryId')?.trim() ?? '';

  if (categoryId.length > 64) {
    return NextResponse.json(
      { error: 'Invalid categoryId parameter' },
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

    const Product = getProductModel(conn);
    const query: Record<string, unknown> = {
      status: { $in: ['active', 'out_of_stock'] },
      isDeleted: { $ne: true },
    };
    if (categoryId) {
      query.categoryId = categoryId;
    }

    const [docs, total] = await Promise.all([
      Product.find(query)
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(query),
    ]);
    const hydratedDocs = await hydrateLegacyProducts(
      conn,
      docs as unknown as Array<
        Record<string, unknown> & { _id: { toString: () => string } }
      >
    );

    const payload: PublicProductsResponse & {
      items: Array<
        PublicProductsResponse['items'][number] & {
          model3d?: {
            url: string;
            format: 'glb' | 'gltf';
            posterUrl: string;
            usdzUrl?: string;
            autoRotate: boolean;
            cameraControls: boolean;
            autoPlayAnimation: boolean;
          };
        }
      >;
    } = {
      locale,
      page,
      limit,
      total,
      items: hydratedDocs.map((d) => {
        const p = serializeProduct(d);
        const resolvedName = resolveLocalized(p.name, locale, defaultLocale);
        return {
          id: p.id,
          sku: p.sku,
          barcode: p.barcode,
          uom: p.uom,
          productType: p.productType,
          name: resolvedName,
          slug: resolveLocalized(p.slug, locale, defaultLocale),
          description: sanitizeRichHtml(resolveLocalized(p.description, locale, defaultLocale)),
          categoryId: p.categoryId,
          categoryName: p.categoryName,
          price: p.price,
          compareAtPrice: p.compareAtPrice,
          manageStock: configDoc?.inventory?.mode !== 'off' && p.manageStock !== false,
          inStock:
            configDoc?.inventory?.mode === 'off' || p.manageStock === false
              ? p.status === 'active'
              : p.stock > 0,
          stock: p.stock,
          status: p.status === 'out_of_stock' ? 'out_of_stock' : 'active',
          thumbnail: p.thumbnail,
          gallery: p.gallery,
          ...(p.model3d
            ? {
                model3d: {
                  url: p.model3d.url,
                  format: p.model3d.format,
                  posterUrl: p.model3d.posterUrl,
                  ...(p.model3d.usdzUrl ? { usdzUrl: p.model3d.usdzUrl } : {}),
                  autoRotate: p.model3d.autoRotate,
                  cameraControls: p.model3d.cameraControls,
                  autoPlayAnimation: p.model3d.autoPlayAnimation,
                },
              }
            : {}),
          tags: p.tags,
          attributes: p.attributes,
          options: p.options,
          variants: p.variants.map((v) => ({
            sku: v.sku,
            barcode: v.barcode,
            label: v.label,
            attributes: v.attributes,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            inStock:
              configDoc?.inventory?.mode === 'off' || p.manageStock === false
                ? p.status === 'active'
                : v.stock > 0,
            stock: v.stock,
            thumbnail: v.thumbnail,
          })),
          seo: {
            metaTitle: resolveLocalized(p.seo.metaTitle, locale, defaultLocale) || resolvedName,
            metaDescription: resolveLocalized(p.seo.metaDescription, locale, defaultLocale),
            keywords: p.seo.keywords,
          },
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
    logServerEvent('error', 'public.products.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load public products' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

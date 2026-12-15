import { NextRequest, NextResponse } from 'next/server';
import { clampPagination } from '@tuanmjnh/tm-core';
import { PUBLIC_API_CONTRACT_VERSION } from '@tuanmjnh/tm-admin-contracts/common';
import type { ServiceCatalogResponse } from '@tuanmjnh/tm-admin-contracts/service/v1';
import { getMongoConnection } from '@/server/db/mongodb';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { hydrateLegacyProducts } from '@/server/products/legacyMediaFallback';
import { requireAdminOrServiceKey } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = new Set(['active', 'draft', 'out_of_stock']);
const ALLOWED_SORTS: Record<string, Record<string, 1 | -1>> = {
  updated_desc: { updatedAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  stock_asc: { stock: 1 },
  sku_asc: { sku: 1 },
};

/**
 * Authenticated Service API v1: Full Catalog Feed for TM-Site SSR & ERP Sync.
 * Supports pagination, status allowlist, and sort allowlist.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const rl = checkRateLimit(req, 'service:catalog', 60, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded' },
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

  const auth = await requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const params = req.nextUrl.searchParams;
  const { page, limit, skip } = clampPagination({
    page: params.get('page'),
    limit: params.get('limit'),
    defaultLimit: 50,
    maxLimit: 100,
  });
  const rawStatus = (params.get('status') ?? '').trim();
  const rawSort = (params.get('sort') ?? 'updated_desc').trim();

  const query: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (rawStatus && ALLOWED_STATUSES.has(rawStatus)) {
    query.status = rawStatus;
  }
  const sortSpec = ALLOWED_SORTS[rawSort] ?? ALLOWED_SORTS.updated_desc;

  try {
    const Product = getProductModel(conn);
    const [docs, total] = await Promise.all([
      Product.find(query)
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(query),
    ]);
    const hydrated = await hydrateLegacyProducts(
      conn,
      docs as unknown as Array<
        Record<string, unknown> & { _id: { toString: () => string }; updatedAt?: Date }
      >
    );

    const payload: ServiceCatalogResponse = {
      version: PUBLIC_API_CONTRACT_VERSION,
      page,
      limit,
      total,
      items: hydrated.map((d) => {
        const p = serializeProduct(d);
        return {
          id: p.id,
          sku: p.sku,
          name: p.name,
          slug: p.slug,
          description: p.description,
          categoryId: p.categoryId,
          categoryName: p.categoryName,
          price: p.price,
          compareAtPrice: p.compareAtPrice,
          stock: p.stock,
          lowStockThreshold: p.lowStockThreshold,
          status: p.status,
          updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : null,
        };
      }),
    };

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId },
    });
  } catch (err) {
    logServerEvent('error', 'service.catalog_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load catalog feed' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

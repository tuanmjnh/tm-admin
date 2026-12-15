import { NextRequest, NextResponse } from 'next/server';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex } from '@/server/models/Post';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createProductSchema } from '@/server/validation/schemas';
import { validateExternalMediaUrl } from '@/server/media/storage';
import {
  collectProductMediaRefs,
  validateAndPrepareProductModel3D,
} from '@/server/products/productModel3dHelper';
import { syncOwnerMediaUsages } from '@/server/media/usageService';
import { hydrateLegacyProductMedia } from '@/server/products/legacyMediaFallback';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
}

function sanitizeImageUrlField(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const validated = validateExternalMediaUrl(trimmed);
  return validated ? validated.url : '';
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 300,
    maxLimit: 500,
    defaultSort: { updatedAt: -1 },
    sortMap: {
      updatedAt: 'updatedAt',
      createdAt: 'createdAt',
      price: 'price',
      stock: 'stock',
      sku: 'sku',
      categoryName: 'categoryName',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['active', 'draft', 'out_of_stock'])
    );
    const productType = pickAllowedParam(
      searchParams,
      'productType',
      new Set(['simple', 'variable'])
    );
    const categoryId = pickTrimmedParam(searchParams, 'categoryId', 64);
    if (status) filter.status = status;
    if (productType === 'variable') {
      filter.$and = [
        ...(Array.isArray(filter.$and) ? filter.$and : []),
        {
          $or: [
            { productType: 'variable' },
            { type: 'variable' },
            { 'variants.0': { $exists: true } },
          ],
        },
      ];
    } else if (productType === 'simple') {
      filter.productType = { $ne: 'variable' };
      filter['variants.0'] = { $exists: false };
    }
    if (categoryId) filter.categoryId = categoryId;
    if (searchParams.get('lowStock') === 'true') {
      filter.$expr = { $lte: ['$stock', '$lowStockThreshold'] };
    }
    applySearchFilter(filter, query.q, [
      'sku',
      'barcode',
      'categoryName',
      'name.vi',
      'name.en',
      'variants.sku',
    ]);

    const Product = getProductModel(conn);
    const [docs, total] = await Promise.all([
      Product.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Product.countDocuments(filter),
    ]);
    const hydrated = await hydrateLegacyProductMedia(
      conn,
      docs as unknown as Array<
        Record<string, unknown> & { _id: { toString: () => string } }
      >
    );
    return NextResponse.json(
      {
        connected: true,
        items: hydrated.map((d) => serializeProduct(d)),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'products.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load products' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const data = parsed.data;
  const cleanVariants = (data.variants || []).map((v) => ({
    ...v,
    thumbnail: sanitizeImageUrlField(v.thumbnail),
  }));

  // Prevent duplicate variant SKUs inside the same product
  const variantSkuSet = new Set<string>();
  for (const v of cleanVariants) {
    if (variantSkuSet.has(v.sku)) {
      return NextResponse.json(
        { error: `Mã SKU biến thể bị trùng: ${v.sku}` },
        { status: 400, headers: baseHeaders }
      );
    }
    variantSkuSet.add(v.sku);
  }

  const effectiveStock =
    data.productType === 'variable' && cleanVariants.length > 0
      ? cleanVariants.reduce((sum, v) => sum + (v.stock || 0), 0)
      : data.stock;

  const computedStatus =
    effectiveStock === 0 && data.status === 'active' ? 'out_of_stock' : data.status;

  try {
    let preparedModel3d;
    if (data.model3d) {
      const checked = await validateAndPrepareProductModel3D(conn, data.model3d);
      if (!checked.ok) {
        return NextResponse.json({ error: checked.error }, { status: 400, headers: baseHeaders });
      }
      preparedModel3d = checked.model3d;
    }

    const cleanThumbnail = sanitizeImageUrlField(data.thumbnail);
    const cleanGallery = (data.gallery || []).map(sanitizeImageUrlField).filter(Boolean);

    const Product = getProductModel(conn);
    const created = await Product.create({
      sku: data.sku,
      barcode: data.barcode,
      uom: data.uom,
      productType: data.productType,
      name: data.name,
      slug: data.slug,
      slugIndex: buildSlugIndex(data.slug),
      description: sanitizeLocalizedHtmlMap(data.description),
      categoryId: data.categoryId,
      categoryName: data.categoryName,
      price: data.price,
      compareAtPrice: data.compareAtPrice,
      costPrice: data.costPrice,
      lastImportPrice: data.lastImportPrice ?? 0,
      stock: effectiveStock,
      lowStockThreshold: data.lowStockThreshold,
      manageStock: data.manageStock ?? true,
      hasImei: Boolean(data.hasImei),
      ...(data.shipping ? { shipping: data.shipping } : {}),
      thumbnail: cleanThumbnail,
      gallery: cleanGallery,
      ...(preparedModel3d ? { model3d: preparedModel3d } : {}),
      tags: data.tags || [],
      attributes: data.attributes || [],
      options: data.options || [],
      variants: cleanVariants,
      seo: data.seo,
      status: computedStatus,
      editorPreference: data.editorPreference,
    });

    await syncOwnerMediaUsages(conn, {
      ownerCollection: 'products',
      ownerId: created._id.toString(),
      ownerLabel: `${data.sku} · ${data.name?.vi || data.name?.en || data.sku}`,
      refs: collectProductMediaRefs({
        thumbnail: cleanThumbnail,
        gallery: cleanGallery,
        variants: cleanVariants,
        model3d: preparedModel3d ?? null,
      }),
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: preparedModel3d ? 'Tạo sản phẩm (kèm mô hình 3D)' : 'Tạo sản phẩm',
      summary: `${data.sku} · ${data.name?.vi || data.name?.en || data.sku}`,
      targetCode: data.sku,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeProduct(
          created.toObject() as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate SKU or product slug' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'products.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create product' },
      { status: 500, headers: baseHeaders }
    );
  }
}

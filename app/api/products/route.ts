import { NextRequest, NextResponse } from 'next/server';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex, mapToRecord } from '@/server/models/Post';
import { getProductModel, type ProductDoc } from '@/server/models/Product';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createProductSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
}

function formatDate(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function serializeProduct(doc: ProductDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    sku: doc.sku,
    name: mapToRecord(doc.name),
    slug: mapToRecord(doc.slug),
    description: mapToRecord(doc.description),
    categoryId: doc.categoryId ?? '',
    categoryName: doc.categoryName ?? '',
    price: doc.price ?? 0,
    compareAtPrice: doc.compareAtPrice ?? 0,
    stock: doc.stock ?? 0,
    lowStockThreshold: doc.lowStockThreshold ?? 10,
    status: doc.status,
    editorPreference: doc.editorPreference ?? 'tiptap',
    updatedAt: formatDate(doc.updatedAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Product = getProductModel(conn);
    const docs = await Product.find().sort({ updatedAt: -1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeProduct(d as unknown as ProductDoc & { _id: { toString: () => string } })
        ),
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
  const auth = await requireWorkspacePermission(req, 'products', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Product = getProductModel(conn);
    const computedStatus =
      parsed.data.stock === 0 && parsed.data.status === 'active'
        ? 'out_of_stock'
        : parsed.data.status;

    const created = await Product.create({
      sku: parsed.data.sku,
      name: parsed.data.name,
      slug: parsed.data.slug,
      slugIndex: buildSlugIndex(parsed.data.slug),
      description: sanitizeLocalizedHtmlMap(parsed.data.description),
      categoryId: parsed.data.categoryId,
      categoryName: parsed.data.categoryName,
      price: parsed.data.price,
      compareAtPrice: parsed.data.compareAtPrice,
      stock: parsed.data.stock,
      lowStockThreshold: parsed.data.lowStockThreshold,
      status: computedStatus,
      editorPreference: parsed.data.editorPreference,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeProduct(
          created.toObject() as unknown as ProductDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate SKU or product slug' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'products.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create product' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex, mapToRecord } from '@/server/models/Post';
import { getProductModel, type ProductDoc } from '@/server/models/Product';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateProductSchema } from '@/server/validation/schemas';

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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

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

  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid product update payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Product = getProductModel(conn);

    // Atomic non-negative stock adjustment when stockDelta is provided
    if (parsed.data.stockDelta !== undefined) {
      const delta = parsed.data.stockDelta;
      const query: Record<string, unknown> = { _id: id };
      if (delta < 0) {
        query.stock = { $gte: Math.abs(delta) };
      }

      const adjusted = await Product.findOneAndUpdate(
        query,
        { $inc: { stock: delta } },
        { new: true }
      );

      if (!adjusted) {
        return NextResponse.json(
          { error: 'Insufficient stock or product not found' },
          { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }

      if (adjusted.stock === 0 && adjusted.status === 'active') {
        adjusted.status = 'out_of_stock';
        await adjusted.save();
      } else if (adjusted.stock > 0 && adjusted.status === 'out_of_stock') {
        adjusted.status = 'active';
        await adjusted.save();
      }

      const doc = adjusted.toObject() as unknown as ProductDoc & { _id: { toString: () => string } };
      return NextResponse.json(
        {
          connected: true,
          item: {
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
          },
        },
        { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const updateDoc: Record<string, unknown> = {};
    if (parsed.data.sku !== undefined) updateDoc.sku = parsed.data.sku;
    if (parsed.data.name !== undefined) updateDoc.name = parsed.data.name;
    if (parsed.data.slug !== undefined) {
      updateDoc.slug = parsed.data.slug;
      updateDoc.slugIndex = buildSlugIndex(parsed.data.slug);
    }
    if (parsed.data.description !== undefined) {
      updateDoc.description = sanitizeLocalizedHtmlMap(parsed.data.description);
    }
    if (parsed.data.categoryId !== undefined) updateDoc.categoryId = parsed.data.categoryId;
    if (parsed.data.categoryName !== undefined) updateDoc.categoryName = parsed.data.categoryName;
    if (parsed.data.price !== undefined) updateDoc.price = parsed.data.price;
    if (parsed.data.compareAtPrice !== undefined) {
      updateDoc.compareAtPrice = parsed.data.compareAtPrice;
    }
    if (parsed.data.stock !== undefined) updateDoc.stock = parsed.data.stock;
    if (parsed.data.lowStockThreshold !== undefined) {
      updateDoc.lowStockThreshold = parsed.data.lowStockThreshold;
    }
    if (parsed.data.status !== undefined) updateDoc.status = parsed.data.status;
    if (parsed.data.editorPreference !== undefined) {
      updateDoc.editorPreference = parsed.data.editorPreference;
    }

    const updated = await Product.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const doc = updated as unknown as ProductDoc & { _id: { toString: () => string } };
    return NextResponse.json(
      {
        connected: true,
        item: {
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
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate SKU or product slug' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'products.update_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update product' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'products', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid product identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Product = getProductModel(conn);
    const deleted = await Product.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Product not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      { connected: true, deletedId: id },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'products.delete_failed', requestId, {
      productId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete product' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

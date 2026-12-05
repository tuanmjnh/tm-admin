import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireRootUser, requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { getProductModel, serializeProduct } from '@/server/models/Product';
import { getAuditLogModel } from '@/server/models/AuditLog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const bulkProductsSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('set_status'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
    status: z.enum(['active', 'draft', 'out_of_stock']),
  }),
  z.object({
    action: z.literal('set_category'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
    categoryId: z.string().trim().max(80),
    categoryName: z.string().trim().max(160),
  }),
  z.object({
    action: z.literal('adjust_price'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
    mode: z.enum(['percent', 'fixed']),
    delta: z.number().finite().min(-100_000_000).max(100_000_000),
  }),
  z.object({
    action: z.literal('delete'),
    ids: z.array(z.string().regex(objectIdRegex)).min(1).max(100),
  }),
]);

/**
 * POST /api/products/bulk
 * Batch status, category, price adjustment, or root-only hard delete for Products.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:products-bulk', 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many bulk requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const baseAuth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!baseAuth.ok) return baseAuth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = bulkProductsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid bulk product request' },
      { status: 400, headers: baseHeaders }
    );
  }

  const data = parsed.data;
  if (data.action === 'adjust_price' && data.mode === 'percent' && (data.delta < -90 || data.delta > 500)) {
    return NextResponse.json(
      { error: 'Percentage adjustment must be between -90% and +500%' },
      { status: 400, headers: baseHeaders }
    );
  }

  // Hard delete strictly requires Root; all other bulk mutations already passed products:edit
  let auth = baseAuth;
  if (data.action === 'delete') {
    const rootAuth = await requireRootUser(req, requestId);
    if (!rootAuth.ok) return rootAuth.response;
    auth = { ...rootAuth, mode: 'authenticated' };
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Product = getProductModel(conn);
    const AuditLog = getAuditLogModel(conn);
    const uniqueIds = Array.from(new Set(data.ids));
    const objectIds = uniqueIds.map((id) => new Types.ObjectId(id));

    if (data.action === 'delete') {
      const res = await Product.deleteMany({ _id: { $in: objectIds } });
      try {
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'products',
          action: 'bulk_delete_products',
          targetCode: `BULK-${res.deletedCount}`,
          summary: `Permanently deleted ${res.deletedCount} products via bulk action`,
          severity: 'critical',
        });
      } catch {
        // Non-blocking audit log
      }
      return NextResponse.json(
        {
          ok: true,
          action: 'delete',
          affectedCount: res.deletedCount,
          deletedIds: uniqueIds,
        },
        { headers: baseHeaders }
      );
    }

    if (data.action === 'set_status') {
      const res = await Product.updateMany(
        { _id: { $in: objectIds } },
        { $set: { status: data.status } }
      );
      const updatedDocs = await Product.find({ _id: { $in: objectIds } }).lean();
      try {
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'products',
          action: 'bulk_set_product_status',
          targetCode: `BULK-${res.modifiedCount}`,
          summary: `Updated status to "${data.status}" for ${res.modifiedCount} products`,
          severity: 'info',
        });
      } catch {
        // Non-blocking audit log
      }
      return NextResponse.json(
        {
          ok: true,
          action: 'set_status',
          affectedCount: res.modifiedCount,
          items: updatedDocs.map((d) =>
            serializeProduct(
              d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
            )
          ),
        },
        { headers: baseHeaders }
      );
    }

    if (data.action === 'set_category') {
      const res = await Product.updateMany(
        { _id: { $in: objectIds } },
        { $set: { categoryId: data.categoryId, categoryName: data.categoryName } }
      );
      const updatedDocs = await Product.find({ _id: { $in: objectIds } }).lean();
      try {
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'products',
          action: 'bulk_set_product_category',
          targetCode: `BULK-${res.modifiedCount}`,
          summary: `Assigned category "${data.categoryName || data.categoryId}" to ${res.modifiedCount} products`,
          severity: 'info',
        });
      } catch {
        // Non-blocking audit log
      }
      return NextResponse.json(
        {
          ok: true,
          action: 'set_category',
          affectedCount: res.modifiedCount,
          items: updatedDocs.map((d) =>
            serializeProduct(
              d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
            )
          ),
        },
        { headers: baseHeaders }
      );
    }

    // adjust_price
    const existing = await Product.find({ _id: { $in: objectIds } })
      .select('_id price')
      .lean();

    if (existing.length > 0) {
      const ops = existing.map((doc) => {
        const currentPrice = typeof doc.price === 'number' && Number.isFinite(doc.price) ? doc.price : 0;
        const rawNext =
          data.mode === 'percent'
            ? currentPrice * (1 + data.delta / 100)
            : currentPrice + data.delta;
        const nextPrice = Math.max(0, Math.round(rawNext));
        return {
          updateOne: {
            filter: { _id: doc._id },
            update: { $set: { price: nextPrice } },
          },
        };
      });
      await Product.bulkWrite(ops);
    }

    const updatedDocs = await Product.find({ _id: { $in: objectIds } }).lean();
    try {
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'products',
        action: 'bulk_adjust_product_price',
        targetCode: `BULK-${existing.length}`,
        summary: `Adjusted price (${data.mode === 'percent' ? `${data.delta}%` : `${data.delta} VND`}) for ${existing.length} products`,
        severity: 'warning',
      });
    } catch {
      // Non-blocking audit log
    }

    return NextResponse.json(
      {
        ok: true,
        action: 'adjust_price',
        affectedCount: existing.length,
        items: updatedDocs.map((d) =>
          serializeProduct(
            d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'products.bulk.failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to execute bulk product update' },
      { status: 500, headers: baseHeaders }
    );
  }
}

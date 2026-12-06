import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { normalizeLocalizedRecord } from '@/server/db/legacyCompat';
import { getCategoryModel, type CategoryDoc } from '@/server/models/Category';
import { buildSlugIndex } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateCategorySchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid category identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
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

  const parsed = updateCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid category update payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  if (parsed.data.parentId && parsed.data.parentId === id) {
    return NextResponse.json(
      { error: 'Category cannot reference itself as parent' },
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
    const Category = getCategoryModel(conn);
    const updateDoc: Record<string, unknown> = {};
    if (parsed.data.name !== undefined) updateDoc.name = parsed.data.name;
    if (parsed.data.slug !== undefined) {
      updateDoc.slug = parsed.data.slug;
      updateDoc.slugIndex = buildSlugIndex(parsed.data.slug);
    }
    if (parsed.data.type !== undefined) updateDoc.type = parsed.data.type;
    if (parsed.data.parentId !== undefined) updateDoc.parentId = parsed.data.parentId;
    if (parsed.data.sortOrder !== undefined) updateDoc.sortOrder = parsed.data.sortOrder;
    if (parsed.data.active !== undefined) updateDoc.active = parsed.data.active;

    const updated = await Category.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const doc = updated as unknown as CategoryDoc & { _id: { toString: () => string } };
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Cập nhật danh mục',
      summary: `${doc.type} (${id})`,
      targetCode: id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: {
          id: doc._id.toString(),
          name: normalizeLocalizedRecord(doc.name),
          slug: normalizeLocalizedRecord(doc.slug),
          type: doc.type,
          parentId: doc.parentId ?? null,
          sortOrder: doc.sortOrder ?? 0,
          active: doc.active ?? true,
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate category slug' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'categories.update_failed', requestId, {
      categoryId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update category' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid category identifier' },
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
    const Category = getCategoryModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Category.findByIdAndDelete(id).lean()
      : await Category.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Category not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (permanent) {
      // Promote any direct subcategories to top-level to prevent dangling parent references
      await Category.updateMany({ parentId: id }, { $set: { parentId: null } }).catch(() => {});
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: permanent ? 'Xóa vĩnh viễn danh mục' : 'Chuyển danh mục vào thùng rác',
      summary: `${id}`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { connected: true, deletedId: id, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'categories.delete_failed', requestId, {
      categoryId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete category' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

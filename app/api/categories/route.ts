import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCategoryModel } from '@/server/models/Category';
import { buildSlugIndex } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  hydrateCategoryItemCounts,
  serializeCategory,
} from '@/server/services/categorySerialization';
import { createCategorySchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  const typeParam = req.nextUrl.searchParams.get('type');
  const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (typeParam === 'post' || typeParam === 'product') {
    filter.type = typeParam;
  }

  try {
    const Category = getCategoryModel(conn);
    const docs = await Category.find(filter).sort({ sortOrder: 1, createdAt: 1 }).limit(300).lean();
    const serialized = docs.map((d) =>
      serializeCategory(d as Parameters<typeof serializeCategory>[0])
    );
    const items = await hydrateCategoryItemCounts(conn, serialized);
    return NextResponse.json({ connected: true, items }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'categories.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load categories' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createCategorySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid category payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (parsed.data.parentId && !Types.ObjectId.isValid(parsed.data.parentId)) {
    return NextResponse.json(
      { error: 'Invalid parent category identifier' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Category = getCategoryModel(conn);
    const created = await Category.create({
      name: parsed.data.name,
      slug: parsed.data.slug,
      slugIndex: buildSlugIndex(parsed.data.slug),
      description: parsed.data.description,
      thumbnail: parsed.data.thumbnail,
      type: parsed.data.type,
      parentId: parsed.data.parentId ?? null,
      sortOrder: parsed.data.sortOrder,
      active: parsed.data.active,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Tạo danh mục',
      summary: `${parsed.data.name?.vi || parsed.data.name?.en || created._id.toString()} (${parsed.data.type})`,
      targetCode: created._id.toString(),
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeCategory(
          created.toObject() as Parameters<typeof serializeCategory>[0]
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate category slug' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'categories.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create category' },
      { status: 500, headers: baseHeaders }
    );
  }
}

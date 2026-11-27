import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import { getCategoryModel, type CategoryDoc } from '@/server/models/Category';
import { buildSlugIndex, mapToRecord } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createCategorySchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function serializeCategory(doc: CategoryDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    name: mapToRecord(doc.name),
    slug: mapToRecord(doc.slug),
    type: doc.type,
    parentId: doc.parentId ?? null,
    sortOrder: doc.sortOrder ?? 0,
    active: doc.active ?? true,
  };
}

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
  const filter: Record<string, unknown> = {};
  if (typeParam === 'post' || typeParam === 'product') {
    filter.type = typeParam;
  }

  try {
    const Category = getCategoryModel(conn);
    const docs = await Category.find(filter).sort({ sortOrder: 1, createdAt: 1 }).limit(300).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeCategory(d as unknown as CategoryDoc & { _id: { toString: () => string } })
        ),
      },
      { headers: baseHeaders }
    );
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
      type: parsed.data.type,
      parentId: parsed.data.parentId ?? null,
      sortOrder: parsed.data.sortOrder,
      active: parsed.data.active,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeCategory(
          created.toObject() as unknown as CategoryDoc & { _id: { toString: () => string } }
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

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getAttributeModel,
  serializeAttribute,
  slugifyAttributeTitle,
} from '@/server/models/Attribute';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import {
  buildCatalogCacheKey,
  getCatalogCached,
  invalidateCatalogCache,
} from '@/server/cache/catalogCache';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createAttributeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeAttributeValues(values: readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values ?? []) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const { searchParams } = req.nextUrl;
    const type = searchParams.get('type')?.trim();
    const q = (searchParams.get('q') || '').trim().slice(0, 120);
    const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 500));

    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    if (type && ['item', 'content', 'category'].includes(type)) {
      filter.type = type;
    }
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: rx }, { slug: rx }, { values: rx }];
    }

    const Attribute = getAttributeModel(conn);
    const cacheKey = buildCatalogCacheKey(conn.name, 'attributes', { type: type ?? '', q, limit });
    const { value: items, hit } = await getCatalogCached(cacheKey, async () => {
      const docs = await Attribute.find(filter).sort({ sort: 1, createdAt: -1 }).limit(limit).lean();
      return docs.map((doc) =>
        serializeAttribute(
          doc as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        )
      );
    });

    return NextResponse.json(
      { connected: true, items },
      { headers: { ...baseHeaders, 'X-Catalog-Cache': hit ? 'HIT' : 'MISS' } }
    );
  } catch (err) {
    logServerEvent('error', 'attributes.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load attributes' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createAttributeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attribute payload', details: parsed.error.flatten().fieldErrors },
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
    const data = parsed.data;
    const title = data.title.trim();
    const slug = (data.slug.trim() || slugifyAttributeTitle(title)).toLowerCase();
    if (!slug) {
      return NextResponse.json(
        { error: 'Attribute slug is required' },
        { status: 400, headers: baseHeaders }
      );
    }

    const Attribute = getAttributeModel(conn);
    const created = await Attribute.create({
      title,
      slug,
      type: data.type,
      values: normalizeAttributeValues(data.values),
      sort: data.sort,
      isDeleted: false,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Tạo thuộc tính',
      summary: `${created.type} · ${created.title}`,
      targetCode: created.slug,
      severity: 'info',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:attributes:`);

    return NextResponse.json(
      {
        connected: true,
        item: serializeAttribute(
          created.toObject() as unknown as Record<string, unknown> & {
            _id: { toString: () => string };
          }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Attribute title or slug already exists for this type' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'attributes.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create attribute' },
      { status: 500, headers: baseHeaders }
    );
  }
}

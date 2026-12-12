import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  cleanOptionValues,
  getOptionModel,
  serializeOption,
  slugifyOptionCode,
} from '@/server/models/Option';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import {
  buildCatalogCacheKey,
  getCatalogCached,
  invalidateCatalogCache,
} from '@/server/cache/catalogCache';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createOptionSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const UI_TYPES = ['text', 'color', 'image', 'dropdown', 'radio', 'checkbox'];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
    const q = (searchParams.get('q') || '').trim().slice(0, 120);
    const uiType = searchParams.get('uiType')?.trim();
    const trash = searchParams.get('trash') === '1' || searchParams.get('trash') === 'true';
    const limit = Math.min(500, Math.max(1, Number(searchParams.get('limit')) || 500));

    const filter: Record<string, unknown> = { isDeleted: trash ? true : { $ne: true } };
    if (uiType && UI_TYPES.includes(uiType)) {
      filter.ui_type = uiType;
    }
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: rx }, { code: rx }, { 'values.label': rx }, { 'values.value': rx }];
    }

    const Option = getOptionModel(conn);
    const cacheKey = buildCatalogCacheKey(conn.name, 'options', {
      uiType: uiType ?? '',
      q,
      trash: trash ? 1 : 0,
      limit,
    });
    const { value: items, hit } = await getCatalogCached(cacheKey, async () => {
      const docs = await Option.find(filter).sort({ updatedAt: -1 }).limit(limit).lean();
      return docs.map((doc) =>
        serializeOption(
          doc as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        )
      );
    });

    return NextResponse.json(
      { connected: true, items },
      { headers: { ...baseHeaders, 'X-Catalog-Cache': hit ? 'HIT' : 'MISS' } }
    );
  } catch (err) {
    logServerEvent('error', 'options.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load options' }, { status: 500, headers: baseHeaders });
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

  const parsed = createOptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid option payload', details: parsed.error.flatten().fieldErrors },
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
    const code = (data.code.trim() || slugifyOptionCode(title)).toLowerCase();
    if (!code) {
      return NextResponse.json({ error: 'Option code is required' }, { status: 400, headers: baseHeaders });
    }

    const Option = getOptionModel(conn);
    const created = await Option.create({
      title,
      code,
      ui_type: data.uiType,
      values: cleanOptionValues(data.values),
      isDeleted: false,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Tạo bộ lựa chọn',
      summary: `${created.ui_type} · ${created.title}`,
      targetCode: created.code,
      severity: 'info',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:options:`);

    return NextResponse.json(
      {
        connected: true,
        item: serializeOption(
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
        { error: 'Option code already exists' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'options.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to create option' }, { status: 500, headers: baseHeaders });
  }
}

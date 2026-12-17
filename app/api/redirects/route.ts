import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getContentRedirectModel,
  normalizeRedirectFromPath,
  normalizeRedirectToPath,
  serializeContentRedirect,
} from '@/server/models/ContentRedirect';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createContentRedirectSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], total: 0 },
      { headers: baseHeaders }
    );
  }

  try {
    const params = req.nextUrl.searchParams;
    const search = (params.get('q') ?? '').trim().slice(0, 160);
    const statusParam = params.get('statusCode') ?? '';
    const activeParam = params.get('active') ?? '';

    const ContentRedirect = getContentRedirectModel(conn);
    const query: Record<string, unknown> = { isDeleted: { $ne: true } };

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      query.$or = [
        { fromPath: rx },
        { toPath: rx },
        { from: rx },
        { to: rx },
        { source: rx },
        { target: rx },
        { oldPath: rx },
        { newPath: rx },
        { note: rx },
      ];
    }

    const docs = await ContentRedirect.find(query)
      .sort({ updatedAt: -1, _id: -1 })
      .limit(1000)
      .lean();

    let serialized = docs.map((d) =>
      serializeContentRedirect(
        d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
      )
    );

    if (statusParam === '301' || statusParam === '302' || statusParam === '307' || statusParam === '308') {
      const code = Number(statusParam);
      serialized = serialized.filter((item) => item.statusCode === code);
    }

    if (activeParam === 'true') {
      serialized = serialized.filter((item) => item.active);
    } else if (activeParam === 'false') {
      serialized = serialized.filter((item) => !item.active);
    }

    return NextResponse.json(
      {
        connected: true,
        total: serialized.length,
        items: serialized,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'redirects.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load SEO redirects' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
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

  const parsed = createContentRedirectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const fromPath = normalizeRedirectFromPath(parsed.data.fromPath);
  const toPath = normalizeRedirectToPath(parsed.data.toPath);

  if (!fromPath || !toPath) {
    return NextResponse.json(
      { error: 'Invalid source or target path' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (fromPath.toLowerCase() === toPath.toLowerCase()) {
    return NextResponse.json(
      { error: 'Source path and target path cannot be identical (redirect loop)' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const ContentRedirect = getContentRedirectModel(conn);
    const duplicate = await ContentRedirect.findOne({
      isDeleted: { $ne: true },
      $or: [
        { fromPath },
        { from: fromPath },
        { source: fromPath },
        { oldPath: fromPath },
      ],
    })
      .select('_id')
      .lean();

    if (duplicate) {
      return NextResponse.json(
        { error: 'A redirect rule for this source path already exists' },
        { status: 409, headers: baseHeaders }
      );
    }

    // Cycle check (up to 6 hops): verify that following existing active redirects from toPath never loops back to fromPath
    let cursorPath = normalizeRedirectFromPath(toPath);
    const visited = new Set<string>([fromPath.toLowerCase()]);
    for (let hop = 0; hop < 6 && cursorPath && !cursorPath.startsWith('http'); hop++) {
      if (visited.has(cursorPath.toLowerCase())) {
        return NextResponse.json(
          { error: 'Redirect loop detected: destination chains back to an earlier path' },
          { status: 409, headers: baseHeaders }
        );
      }
      visited.add(cursorPath.toLowerCase());
      const nextRule = await ContentRedirect.findOne({
        isDeleted: { $ne: true },
        active: { $ne: false },
        $or: [
          { fromPath: cursorPath },
          { from: cursorPath },
          { source: cursorPath },
          { oldPath: cursorPath },
        ],
      })
        .select('toPath to target newPath')
        .lean();
      if (!nextRule) break;
      const rawNext = String(
        nextRule.toPath || nextRule.to || nextRule.target || nextRule.newPath || ''
      );
      cursorPath = rawNext.startsWith('http') ? rawNext : normalizeRedirectFromPath(rawNext);
    }

    const created = await ContentRedirect.create({
      fromPath,
      toPath,
      from: fromPath,
      to: toPath,
      statusCode: parsed.data.statusCode,
      matchType: parsed.data.matchType,
      active: parsed.data.active,
      isActive: parsed.data.active,
      hits: 0,
      note: parsed.data.note,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Tạo chuyển hướng SEO',
      summary: `${fromPath} → ${toPath} (${parsed.data.statusCode})`,
      targetCode: fromPath,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeContentRedirect(
          created.toObject() as unknown as Record<string, unknown> & {
            _id: { toString: () => string };
          }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'redirects.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create redirect rule' },
      { status: 500, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getAuditLogModel,
  serializeAuditLog,
  type AuditLogDoc,
} from '@/server/models/AuditLog';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { createAuditLogSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'audit', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 200,
    maxLimit: 500,
    defaultSort: { createdAt: -1 },
    sortMap: {
      createdAt: 'createdAt',
      module: 'module',
      severity: 'severity',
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
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = {};
    const mod = pickTrimmedParam(searchParams, 'module', 32);
    const severity = pickAllowedParam(
      searchParams,
      'severity',
      new Set(['info', 'warning', 'critical'])
    );
    const actorId = pickTrimmedParam(searchParams, 'actorId', 64);
    if (mod) filter.module = mod;
    if (severity) filter.severity = severity;
    if (actorId) filter.actorId = actorId;
    applySearchFilter(filter, query.q, ['actor', 'action', 'target', 'detail', 'module']);

    const AuditLog = getAuditLogModel(conn);
    const [docs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeAuditLog(d as unknown as AuditLogDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'audit.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load activity logs' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'audit', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createAuditLogSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid activity log payload' },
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
    const AuditLog = getAuditLogModel(conn);
    const created = await AuditLog.create(parsed.data);
    return NextResponse.json(
      {
        connected: true,
        item: serializeAuditLog(
          created.toObject() as unknown as AuditLogDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'audit.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to record activity log' },
      { status: 500, headers: baseHeaders }
    );
  }
}

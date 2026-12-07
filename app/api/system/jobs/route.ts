import { NextRequest, NextResponse } from 'next/server';
import { buildPaginationMeta, parseListQuery, pickAllowedParam } from '@/server/api/listQuery';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  canUserAccessJobType,
  enqueueBackgroundJob,
  serializeBackgroundJob,
} from '@/server/jobs/jobService';
import {
  getBackgroundJobModel,
  type BackgroundJobDoc,
  type BackgroundJobType,
} from '@/server/models/BackgroundJob';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { resolveUserPermissions } from '@/server/policies/permissions';
import { createBackgroundJobSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALL_JOB_TYPES: BackgroundJobType[] = [
  'export_orders',
  'export_finance',
  'export_inventory',
  'export_stock_movements',
  'snapshot_backup',
];

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json(
      { error: 'Workspace access required' },
      { status: 403, headers }
    );
  }

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 50,
    maxLimit: 200,
    defaultSort: { createdAt: -1 },
    sortMap: { createdAt: 'createdAt', completedAt: 'completedAt', status: 'status' },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], ...buildPaginationMeta(0, query.page, query.limit) },
      { status: 200, headers }
    );
  }

  try {
    const permissions = await resolveUserPermissions(auth.user, conn);
    const allowedTypes = ALL_JOB_TYPES.filter((t) =>
      canUserAccessJobType(auth.user, t, permissions)
    );
    if (allowedTypes.length === 0) {
      return NextResponse.json(
        { connected: true, items: [], ...buildPaginationMeta(0, query.page, query.limit) },
        { status: 200, headers }
      );
    }

    const { searchParams } = req.nextUrl;
    const requestedType = pickAllowedParam(
      searchParams,
      'type',
      new Set<string>(allowedTypes)
    ) as BackgroundJobType | '';
    const requestedStatus = pickAllowedParam(
      searchParams,
      'status',
      new Set(['queued', 'running', 'completed', 'failed'])
    );

    const filter: Record<string, unknown> = {
      type: requestedType ? requestedType : { $in: allowedTypes },
    };
    if (requestedStatus) filter.status = requestedStatus;

    const BackgroundJob = getBackgroundJobModel(conn);
    const [docs, total] = await Promise.all([
      BackgroundJob.find(filter)
        .select('-content')
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      BackgroundJob.countDocuments(filter),
    ]);

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeBackgroundJob(
            d as unknown as Omit<BackgroundJobDoc, 'content'> & {
              _id: { toString: () => string };
            }
          )
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'system.jobs.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load background jobs' },
      { status: 500, headers }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json(
      { error: 'Workspace access required' },
      { status: 403, headers }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = createBackgroundJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid background job payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const permissions = await resolveUserPermissions(auth.user, conn);
    if (!canUserAccessJobType(auth.user, parsed.data.type, permissions)) {
      return NextResponse.json(
        { error: 'Permission denied for this job type' },
        { status: 403, headers }
      );
    }

    const job = await enqueueBackgroundJob(conn, {
      type: parsed.data.type,
      filters: parsed.data.filters,
      trigger: 'manual',
      user: auth.user,
      requestId,
      dispatchAsync: true,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action:
        parsed.data.type === 'snapshot_backup'
          ? 'Khởi tạo sao lưu dữ liệu'
          : 'Khởi tạo xuất báo cáo',
      summary: `${job.jobCode} · ${job.type}`,
      targetCode: job.jobCode,
      severity: 'info',
      requestId,
    });

    return NextResponse.json({ connected: true, job }, { status: 202, headers });
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'system.jobs.create_failed',
      fallbackMessage: 'Unable to create background job',
      headers,
    });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { handleServiceRouteError } from '@/server/api/serviceError';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAdminOrServiceKey } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  serializeBackgroundJob,
  triggerScheduledBackup,
} from '@/server/jobs/jobService';
import {
  getBackgroundJobModel,
  type BackgroundJobDoc,
} from '@/server/models/BackgroundJob';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimitAsync } from '@/server/security/rateLimit';
import { triggerScheduledBackupSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/system/backups/scheduled
 * Lists recent scheduled/manual snapshot backup jobs (metadata only).
 * Accessible by `root` user sessions or an authorized `X-Service-Key` cron caller.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.mode === 'admin-session' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Root administrator access required for snapshot backups' },
      { status: 403, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers }
    );
  }

  try {
    const BackgroundJob = getBackgroundJobModel(conn);
    const docs = await BackgroundJob.find({ type: 'snapshot_backup' })
      .select('-content')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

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
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'system.backups.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load backup history' },
      { status: 500, headers }
    );
  }
}

/**
 * POST /api/system/backups/scheduled
 * Idempotent scheduled snapshot backup trigger for external cron jobs (`X-Service-Key`)
 * or `root` administrators. Skips duplicate runs within `minIntervalHours` unless `force: true`.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = await checkRateLimitAsync(req, 'system:backups:scheduled', 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many backup trigger requests' },
      { status: 429, headers: { ...headers, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireAdminOrServiceKey(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.mode === 'admin-session' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Root administrator access required for snapshot backups' },
      { status: 403, headers }
    );
  }

  let rawBody: unknown = {};
  const text = await req.text().catch(() => '');
  if (text.trim()) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
    }
  }

  const parsed = triggerScheduledBackupSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid scheduled backup payload', details: parsed.error.flatten().fieldErrors },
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
    const actor =
      auth.mode === 'admin-session'
        ? auth.user
        : { id: 'service-scheduler', displayName: 'Scheduled Backup Service', email: '' };

    const result = await triggerScheduledBackup(conn, {
      ...parsed.data,
      user: actor,
      requestId,
    });

    if (!result.skipped) {
      await recordAuditLog(conn, {
        user: {
          id: actor.id,
          displayName: actor.displayName,
          email: actor.email,
        },
        module: 'settings',
        action: 'Sao lưu định kỳ',
        summary: `${result.job.jobCode} · retention ${parsed.data.retentionDays}d`,
        targetCode: result.job.jobCode,
        severity: 'info',
        requestId,
      });
    }

    return NextResponse.json(
      { connected: true, ...result },
      { status: result.skipped ? 200 : parsed.data.sync ? 201 : 202, headers }
    );
  } catch (err) {
    return handleServiceRouteError(err, {
      requestId,
      event: 'system.backups.scheduled_failed',
      fallbackMessage: 'Unable to trigger scheduled backup',
      headers,
    });
  }
}

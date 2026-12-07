import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { requireAuthenticatedUser, requireRootUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { canUserAccessJobType, serializeBackgroundJob } from '@/server/jobs/jobService';
import {
  getBackgroundJobModel,
  type BackgroundJobDoc,
} from '@/server/models/BackgroundJob';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { resolveUserPermissions } from '@/server/policies/permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json({ error: 'Workspace access required' }, { status: 403, headers });
  }

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid job ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const BackgroundJob = getBackgroundJobModel(conn);
    const doc = await BackgroundJob.findById(id).select('-content').lean();
    if (!doc) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404, headers });
    }

    const permissions = await resolveUserPermissions(auth.user, conn);
    if (!canUserAccessJobType(auth.user, doc.type, permissions)) {
      return NextResponse.json(
        { error: 'Permission denied for this job' },
        { status: 403, headers }
      );
    }

    return NextResponse.json(
      {
        connected: true,
        job: serializeBackgroundJob(
          doc as unknown as Omit<BackgroundJobDoc, 'content'> & {
            _id: { toString: () => string };
          }
        ),
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'system.jobs.get_failed', requestId, {
      jobId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load job status' }, { status: 500, headers });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireRootUser(req, requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid job ID' }, { status: 400, headers });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers }
    );
  }

  try {
    const BackgroundJob = getBackgroundJobModel(conn);
    const deleted = await BackgroundJob.findByIdAndDelete(id).select('-content').lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404, headers });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'Xóa tác vụ nền',
      summary: `${deleted.jobCode} · ${deleted.type}`,
      targetCode: deleted.jobCode,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json({ connected: true, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'system.jobs.delete_failed', requestId, {
      jobId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to delete job' }, { status: 500, headers });
  }
}

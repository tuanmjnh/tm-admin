import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { canUserAccessJobType } from '@/server/jobs/jobService';
import { getBackgroundJobModel } from '@/server/models/BackgroundJob';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { resolveUserPermissions } from '@/server/policies/permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeDownloadFilename(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'export.csv';
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const jsonHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role === 'customer' || auth.user.role === 'supplier') {
    return NextResponse.json({ error: 'Workspace access required' }, { status: 403, headers: jsonHeaders });
  }

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid job ID' }, { status: 400, headers: jsonHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: jsonHeaders }
    );
  }

  try {
    const BackgroundJob = getBackgroundJobModel(conn);
    const doc = await BackgroundJob.findById(id).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Job not found' }, { status: 404, headers: jsonHeaders });
    }

    const permissions = await resolveUserPermissions(auth.user, conn);
    if (!canUserAccessJobType(auth.user, doc.type, permissions)) {
      return NextResponse.json(
        { error: 'Permission denied for this job download' },
        { status: 403, headers: jsonHeaders }
      );
    }

    if (doc.status !== 'completed') {
      return NextResponse.json(
        { error: `Job is currently "${doc.status}" and not ready for download` },
        { status: 409, headers: jsonHeaders }
      );
    }

    const filename = sanitizeDownloadFilename(doc.fileName);
    const contentType = doc.mimeType || 'text/csv; charset=utf-8';

    return new Response(doc.content ?? '', {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': `attachment; filename="${filename}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
        ...(doc.sha256 ? { 'X-Content-Sha256': doc.sha256 } : {}),
      },
    });
  } catch (err) {
    logServerEvent('error', 'system.jobs.download_failed', requestId, {
      jobId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to download job output' }, { status: 500, headers: jsonHeaders });
  }
}

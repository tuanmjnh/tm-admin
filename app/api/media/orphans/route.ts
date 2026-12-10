import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { findOrphanMediaAssets } from '@/server/media/usageService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Dry-run orphan media report: lists assets with zero references in `media_asset_usages`.
 * Never deletes any document or object storage file.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        dryRun: true,
        totalScanned: 0,
        orphanCount: 0,
        totalReclaimableBytes: 0,
        items: [],
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || '100');
    const includeArchived = req.nextUrl.searchParams.get('includeArchived') === 'true';
    const report = await findOrphanMediaAssets(conn, {
      limit: Number.isFinite(rawLimit) ? rawLimit : 100,
      includeArchived,
    });

    return NextResponse.json(
      {
        connected: true,
        ...report,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.orphans_report_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to generate orphan media report' },
      { status: 500, headers: baseHeaders }
    );
  }
}

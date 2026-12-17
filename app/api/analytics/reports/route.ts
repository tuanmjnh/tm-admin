import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  getReportsAnalytics,
  VALID_REPORTS_RANGES,
} from '@/server/services/analyticsService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const rangeSchema = z.enum(VALID_REPORTS_RANGES);

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'finance', 'view', requestId);
  if (!auth.ok) return auth.response;

  const rawRange = req.nextUrl.searchParams.get('range');
  const parsedRange = rawRange ? rangeSchema.safeParse(rawRange) : { success: true as const, data: '30d' as const };
  if (!parsedRange.success) {
    return NextResponse.json(
      { error: 'Invalid range parameter', validRanges: VALID_REPORTS_RANGES },
      { status: 400, headers }
    );
  }

  const range = parsedRange.data;
  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, range, data: null },
      { status: 200, headers }
    );
  }

  try {
    const data = await getReportsAnalytics(conn, range);
    return NextResponse.json({ connected: true, range, data }, { status: 200, headers });
  } catch (err) {
    logServerEvent('error', 'analytics.reports.failed', requestId, {
      range,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to aggregate executive reports analytics' },
      { status: 500, headers }
    );
  }
}

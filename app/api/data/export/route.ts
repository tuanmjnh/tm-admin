import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { exportEntity } from '@/server/dataTransfer/engine';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { dataExportSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'data', 'export', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = dataExportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid export payload', details: parsed.error.flatten().fieldErrors },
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
    const result = await exportEntity(conn, parsed.data.entity, parsed.data.format);
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'data',
      action: 'Xuất dữ liệu',
      summary: `${parsed.data.entity} · ${parsed.data.format.toUpperCase()} · ${result.rowCount} dòng`,
      targetCode: parsed.data.entity,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      { connected: true, ...result },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'data.export_failed', requestId, {
      entity: parsed.data.entity,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to export data' },
      { status: 400, headers: baseHeaders }
    );
  }
}

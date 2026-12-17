import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { commitImport, ImportLimitError } from '@/server/dataTransfer/engine';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { dataImportCommitSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'data', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = dataImportCommitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid import payload', details: parsed.error.flatten().fieldErrors },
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
    const result = await commitImport(
      conn,
      parsed.data.entity,
      parsed.data.format,
      parsed.data.text,
      parsed.data.mode,
      { sheetName: parsed.data.sheetName }
    );
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'data',
      action: 'Nhập dữ liệu',
      summary: `${parsed.data.entity} · ${parsed.data.format.toUpperCase()} · tạo ${result.created}, cập nhật ${result.updated}, bỏ qua ${result.skipped}, lỗi ${result.failed}`,
      targetCode: parsed.data.entity,
      severity: result.failed > 0 ? 'warning' : 'info',
      requestId,
    });
    return NextResponse.json({ connected: true, ...result }, { headers: baseHeaders });
  } catch (err) {
    const status = err instanceof ImportLimitError ? 413 : 400;
    logServerEvent('error', 'data.import_failed', requestId, {
      entity: parsed.data.entity,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to import data' },
      { status, headers: baseHeaders }
    );
  }
}

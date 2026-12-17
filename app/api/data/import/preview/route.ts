import { NextRequest, NextResponse } from 'next/server';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { ImportLimitError, previewImport } from '@/server/dataTransfer/engine';
import { getRequestId } from '@/server/observability/logger';
import { dataImportPreviewSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'data', 'view', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = dataImportPreviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid import payload', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const preview = await previewImport(parsed.data.entity, parsed.data.format, parsed.data.text, {
      sheetName: parsed.data.sheetName,
    });
    return NextResponse.json({ connected: true, ...preview }, { headers: baseHeaders });
  } catch (err) {
    const status = err instanceof ImportLimitError ? 413 : 400;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to preview import' },
      { status, headers: baseHeaders }
    );
  }
}

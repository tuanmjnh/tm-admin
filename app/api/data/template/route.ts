import { NextRequest, NextResponse } from 'next/server';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { buildTemplate } from '@/server/dataTransfer/engine';
import { getRequestId } from '@/server/observability/logger';
import { dataFormatSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'data', 'view', requestId);
  if (!auth.ok) return auth.response;

  const entity = (req.nextUrl.searchParams.get('entity') || '').trim();
  const formatParsed = dataFormatSchema.safeParse(req.nextUrl.searchParams.get('format'));
  if (!entity || !formatParsed.success) {
    return NextResponse.json(
      { error: 'entity and format are required' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const result = await buildTemplate(entity, formatParsed.data);
    return NextResponse.json({ connected: true, ...result }, { headers: baseHeaders });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to build template' },
      { status: 400, headers: baseHeaders }
    );
  }
}

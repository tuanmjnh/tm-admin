import { NextRequest, NextResponse } from 'next/server';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { listEntitySummaries, SUPPORTED_FORMATS } from '@/server/dataTransfer/registry';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'data', 'view', requestId);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      connected: true,
      entities: listEntitySummaries(),
      formats: SUPPORTED_FORMATS,
    },
    { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
  );
}

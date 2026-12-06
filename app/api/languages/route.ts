import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { loadCompatLanguages } from '@/server/db/legacyCompat';
import { getLanguageModel } from '@/server/models/Language';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createLanguageSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const items = await loadCompatLanguages(conn, false);
    return NextResponse.json(
      {
        connected: true,
        items,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'languages.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load languages' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'settings', 'edit', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createLanguageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid language payload' },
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
    const Language = getLanguageModel(conn);
    const existingCount = await Language.countDocuments();
    const created = await Language.create({
      code: parsed.data.code,
      name: parsed.data.name,
      nativeName: parsed.data.nativeName,
      enabled: true,
      isDefault: existingCount === 0,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'settings',
      action: 'Thêm ngôn ngữ',
      summary: `${created.code} · ${created.name}`,
      targetCode: created.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: {
          code: created.code,
          name: created.name,
          nativeName: created.nativeName,
          enabled: created.enabled,
          isDefault: created.isDefault,
        },
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Language code already exists' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'languages.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create language' },
      { status: 500, headers: baseHeaders }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getLanguageModel } from '@/server/models/Language';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { localeCodeSchema, updateLanguageSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'settings', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { code: rawCode } = await context.params;
  const codeCheck = localeCodeSchema.safeParse(rawCode);
  if (!codeCheck.success) {
    return NextResponse.json(
      { error: 'Invalid language code' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
  const code = codeCheck.data;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateLanguageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid language update' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Language = getLanguageModel(conn);
    const target = await Language.findOne({ code });
    if (!target) {
      return NextResponse.json(
        { error: 'Language not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (target.isDefault && parsed.data.enabled === false) {
      return NextResponse.json(
        { error: 'Cannot disable the default language' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (parsed.data.isDefault === true) {
      await Language.updateMany({}, { $set: { isDefault: false } });
      target.isDefault = true;
      target.enabled = true;
    } else if (parsed.data.enabled !== undefined && !target.isDefault) {
      target.enabled = parsed.data.enabled;
    }

    await target.save();

    await getAuditLogModel(conn)
      .create({
        module: 'settings',
        action: 'language_updated',
        summary: `Cập nhật ngôn ngữ ${target.name} (${target.code}) · mặc định: ${target.isDefault ? 'Có' : 'Không'}`,
        actor: auth.user?.displayName || 'Hệ thống',
        targetCode: target.code,
        severity: 'info',
      })
      .catch(() => {});

    return NextResponse.json(
      {
        connected: true,
        item: {
          code: target.code,
          name: target.name,
          nativeName: target.nativeName,
          enabled: target.enabled,
          isDefault: target.isDefault,
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'languages.update_failed', requestId, {
      code,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update language' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

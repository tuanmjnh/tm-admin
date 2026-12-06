import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { ProviderGroup } from '@/lib/providerCatalog';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId } from '@/server/observability/logger';
import {
  listProvidersForAdmin,
  upsertProviderConfig,
} from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const providerModelSchema = z.object({
  id: z.string().min(1).max(180),
  name: z.string().max(180).optional(),
  ownedBy: z.string().max(120).optional(),
  description: z.string().max(320).optional(),
  contextWindow: z.number().int().positive().max(100_000_000).optional(),
});

const putProviderSchema = z.object({
  key: z.string().min(2).max(64),
  enabled: z.boolean(),
  config: z.record(z.string(), z.string()).default({}),
  secrets: z.record(z.string(), z.string()).optional(),
  clearSecrets: z.array(z.string()).optional(),
  models: z.array(providerModelSchema).max(500).optional(),
  modelsSyncedAt: z.string().nullable().optional(),
});

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const guard = await requireWorkspacePermission(req, 'settings', 'view', requestId);
  if (!guard.ok) return guard.response;

  const groupParam = req.nextUrl.searchParams.get('category');
  const group: ProviderGroup | undefined =
    groupParam === 'ai' || groupParam === 'infra' ? groupParam : undefined;

  const data = await listProvidersForAdmin(group);
  return NextResponse.json(
    {
      ...data,
      requestId,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
      },
    }
  );
}

export async function PUT(req: NextRequest) {
  const requestId = getRequestId(req);
  const guard = await requireWorkspacePermission(req, 'settings', 'edit', requestId);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload', requestId },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = putProviderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', issues: parsed.error.issues, requestId },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const result = await upsertProviderConfig({
      key: parsed.data.key,
      enabled: parsed.data.enabled,
      config: parsed.data.config,
      secrets: parsed.data.secrets,
      clearSecrets: parsed.data.clearSecrets,
      models: parsed.data.models,
      modelsSyncedAt: parsed.data.modelsSyncedAt,
      updatedBy: guard.user?.email || 'bootstrap-admin',
    });

    if (!result.item) {
      return NextResponse.json(
        {
          connected: false,
          error: 'MongoDB is not configured. Configure MONGODB_URI to persist provider keys.',
          requestId,
        },
        { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    if (result.connected) {
      const conn = await getMongoConnection();
      await recordAuditLog(conn, {
        user: guard.user,
        module: 'settings',
        action: 'Cập nhật cấu hình Provider',
        summary: `${parsed.data.key} (enabled=${String(parsed.data.enabled)})`,
        targetCode: parsed.data.key,
        severity: 'warning',
        requestId,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        connected: result.connected,
        persisted: result.connected ? 'database' : 'session',
        item: result.item,
        requestId,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save provider config';
    return NextResponse.json(
      { error: message, requestId },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

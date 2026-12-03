import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PROVIDER_CATALOG } from '@/lib/providerCatalog';
import { discoverAiModels } from '@/server/ai/client';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import { saveProviderModels } from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loadModelsSchema = z.object({
  key: z.string().min(2).max(64),
  baseUrl: z.string().max(512).optional(),
  apiKey: z.string().max(512).optional(),
  persist: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const guard = await requireWorkspacePermission(req, 'settings', 'edit', requestId);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON payload', requestId },
      { status: 400, headers }
    );
  }

  const parsed = loadModelsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid request parameters', requestId },
      { status: 400, headers }
    );
  }

  const { key, baseUrl: overrideBaseUrl, apiKey: overrideApiKey, persist } = parsed.data;
  const def = PROVIDER_CATALOG.find((d) => d.key === key && d.group === 'ai');
  if (!def) {
    return NextResponse.json(
      { ok: false, error: 'Unknown AI provider', requestId },
      { status: 404, headers }
    );
  }

  try {
    const { models } = await discoverAiModels(def.key, {
      baseUrl: overrideBaseUrl,
      apiKey: overrideApiKey,
    });

    const syncedAt = new Date().toISOString();
    let updatedItem = undefined;
    if (persist) {
      const saved = await saveProviderModels({
        key: def.key,
        models,
        defaultModelIfEmpty: models[0]?.id,
        updatedBy: guard.user?.email || 'standalone-admin',
      });
      updatedItem = saved.item;
    }

    return NextResponse.json(
      {
        ok: true,
        count: models.length,
        models,
        syncedAt,
        item: updatedItem,
        requestId,
      },
      { status: 200, headers }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : `Failed to load models from ${def.name}`;
    const isClientInputErr =
      message.includes('Missing API Key') ||
      message.includes('Missing Endpoint') ||
      message.includes('Private') ||
      message.includes('Invalid');
    return NextResponse.json(
      { ok: false, error: message, requestId },
      { status: isClientInputErr ? 400 : 502, headers }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  PROVIDER_CATALOG,
  type ProviderDefinition,
  type ProviderModelItem,
} from '@/lib/providerCatalog';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import {
  resolveProviderRuntime,
  sanitizeProviderModels,
  saveProviderModels,
} from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loadModelsSchema = z.object({
  key: z.string().min(2).max(64),
  baseUrl: z.string().max(512).optional(),
  apiKey: z.string().max(512).optional(),
  persist: z.boolean().optional().default(true),
});

function isMetadataOrLinkLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'metadata.google.internal' ||
    lower === 'metadata' ||
    lower === '0.0.0.0' ||
    lower === '::'
  ) {
    return true;
  }
  if (lower.startsWith('169.254.')) return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) {
    return true;
  }
  return false;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '::1' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  if (/^127\./.test(lower)) return true;
  if (/^10\./.test(lower)) return true;
  if (/^192\.168\./.test(lower)) return true;
  const match172 = lower.match(/^172\.(\d{1,3})\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function validateOutboundBaseUrl(
  rawUrl: string,
  allowLocalHttp: boolean
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return { ok: false, error: 'Missing Endpoint Base URL' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid Endpoint Base URL format' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'Credentials embedded in URL are not allowed' };
  }

  if (isMetadataOrLinkLocalHost(parsed.hostname)) {
    return { ok: false, error: 'Blocked endpoint host' };
  }

  if (allowLocalHttp) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, error: 'Only http:// and https:// endpoints are allowed' };
    }
  } else {
    if (parsed.protocol !== 'https:') {
      return { ok: false, error: 'Endpoint Base URL must use HTTPS' };
    }
    if (isPrivateOrLoopbackHost(parsed.hostname)) {
      return { ok: false, error: 'Private or local network hosts are not allowed for cloud providers' };
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

async function fetchGeminiModels(apiKey: string): Promise<ProviderModelItem[]> {
  const res = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',
    {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    }
  );
  if (!res.ok) {
    throw new Error(`Gemini API returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    models?: Array<{
      name?: string;
      displayName?: string;
      description?: string;
      inputTokenLimit?: number;
      supportedGenerationMethods?: string[];
    }>;
  };
  const rawModels = Array.isArray(data.models) ? data.models : [];
  const mapped = rawModels
    .map((m) => {
      const id = typeof m.name === 'string' ? m.name.replace(/^models\//, '').trim() : '';
      const supportsGenerate = Array.isArray(m.supportedGenerationMethods)
        ? m.supportedGenerationMethods.includes('generateContent')
        : false;
      return {
        id,
        name: typeof m.displayName === 'string' ? m.displayName : undefined,
        description: typeof m.description === 'string' ? m.description : undefined,
        contextWindow: typeof m.inputTokenLimit === 'number' ? m.inputTokenLimit : undefined,
        ownedBy: 'Google',
        _priority: supportsGenerate ? 0 : 1,
      };
    })
    .filter((m) => Boolean(m.id))
    .sort((a, b) => a._priority - b._priority || a.id.localeCompare(b.id));

  return sanitizeProviderModels(mapped);
}

async function fetchAnthropicModels(apiKey: string): Promise<ProviderModelItem[]> {
  const res = await fetch('https://api.anthropic.com/v1/models?limit=100', {
    method: 'GET',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    throw new Error(`Anthropic API returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      display_name?: string;
    }>;
  };
  const rawModels = Array.isArray(data.data) ? data.data : [];
  const mapped = rawModels
    .map((m) => ({
      id: typeof m.id === 'string' ? m.id.trim() : '',
      name: typeof m.display_name === 'string' ? m.display_name : undefined,
      ownedBy: 'Anthropic',
    }))
    .filter((m) => Boolean(m.id));

  return sanitizeProviderModels(mapped);
}

async function fetchOpenAICompatibleModels(
  def: ProviderDefinition,
  baseUrl: string,
  apiKey: string
): Promise<ProviderModelItem[]> {
  const checked = validateOutboundBaseUrl(baseUrl, Boolean(def.keyless));
  if (!checked.ok) {
    throw new Error(checked.error);
  }

  const reqHeaders: Record<string, string> = {
    Accept: 'application/json',
  };
  if (apiKey) {
    reqHeaders.Authorization = `Bearer ${apiKey}`;
  }

  const res = await fetch(`${checked.url}/models`, {
    method: 'GET',
    headers: reqHeaders,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) {
    throw new Error(`${def.name} returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      name?: string;
      owned_by?: string;
      description?: string;
      context_length?: number;
      max_context_length?: number;
    }>;
    models?: Array<{
      id?: string;
      name?: string;
      model?: string;
      description?: string;
    }>;
  };

  const items: ProviderModelItem[] = [];
  if (Array.isArray(data.data)) {
    for (const m of data.data) {
      const id = typeof m.id === 'string' ? m.id.trim() : '';
      if (!id) continue;
      items.push({
        id,
        name: typeof m.name === 'string' && m.name !== id ? m.name : undefined,
        ownedBy: typeof m.owned_by === 'string' ? m.owned_by : undefined,
        description: typeof m.description === 'string' ? m.description : undefined,
        contextWindow:
          typeof m.context_length === 'number'
            ? m.context_length
            : typeof m.max_context_length === 'number'
              ? m.max_context_length
              : undefined,
      });
    }
  } else if (Array.isArray(data.models)) {
    for (const m of data.models) {
      const id =
        (typeof m.id === 'string' && m.id.trim()) ||
        (typeof m.model === 'string' && m.model.trim()) ||
        (typeof m.name === 'string' && m.name.trim()) ||
        '';
      if (!id) continue;
      items.push({
        id,
        name: typeof m.name === 'string' && m.name !== id ? m.name : undefined,
        description: typeof m.description === 'string' ? m.description : undefined,
      });
    }
  }

  items.sort((a, b) => a.id.localeCompare(b.id));
  return sanitizeProviderModels(items);
}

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

  const runtimeCfg = await resolveProviderRuntime(key);
  const resolvedApiKey = (overrideApiKey?.trim() || runtimeCfg.secrets.apiKey || '').trim();
  const resolvedBaseUrl = (
    overrideBaseUrl?.trim() ||
    runtimeCfg.config.baseUrl ||
    def.defaultBaseUrl ||
    ''
  ).trim();

  if (!def.keyless && !resolvedApiKey) {
    return NextResponse.json(
      { ok: false, error: `Missing API Key for ${def.name}`, requestId },
      { status: 400, headers }
    );
  }

  try {
    let models: ProviderModelItem[] = [];
    if (def.adapterType === 'google_gemini') {
      models = await fetchGeminiModels(resolvedApiKey);
    } else if (def.adapterType === 'anthropic') {
      models = await fetchAnthropicModels(resolvedApiKey);
    } else {
      models = await fetchOpenAICompatibleModels(def, resolvedBaseUrl, resolvedApiKey);
    }

    const syncedAt = new Date().toISOString();
    let updatedItem = undefined;
    if (persist) {
      const saved = await saveProviderModels({
        key: def.key,
        models,
        defaultModelIfEmpty: models[0]?.id,
        updatedBy: guard.user?.email || 'bootstrap-admin',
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
    return NextResponse.json(
      { ok: false, error: message, requestId },
      { status: 502, headers }
    );
  }
}

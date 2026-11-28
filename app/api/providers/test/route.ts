import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PROVIDER_CATALOG } from '@/lib/providerCatalog';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId } from '@/server/observability/logger';
import { resolveProviderRuntime } from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testSchema = z.object({
  key: z.string().min(2).max(64),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const guard = await requireWorkspacePermission(req, 'settings', 'view', requestId);
  if (!guard.ok) return guard.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON payload', requestId },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid provider key', requestId },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const { key } = parsed.data;
  const def = PROVIDER_CATALOG.find((d) => d.key === key);
  const runtimeCfg = await resolveProviderRuntime(key);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  if (key === 'ai:gemini') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing Gemini API Key', requestId }, { status: 400, headers });
    }
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
        { method: 'GET', cache: 'no-store' }
      );
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? 'Gemini API connection verified' : `Gemini API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: 'Network error reaching Gemini API', requestId }, { status: 200, headers });
    }
  }

  if (key === 'ai:anthropic') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing Anthropic API Key', requestId }, { status: 400, headers });
    }
    try {
      const res = await fetch('https://api.anthropic.com/v1/models', {
        headers: {
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        cache: 'no-store',
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? 'Anthropic API connection verified' : `Anthropic API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: 'Network error reaching Anthropic API', requestId }, { status: 200, headers });
    }
  }

  if (def?.adapterType === 'openai_compatible') {
    const apiKey = runtimeCfg.secrets.apiKey;
    const baseUrl = (runtimeCfg.config.baseUrl || def.defaultBaseUrl || '').replace(/\/+$/, '');
    if (!def.keyless && !apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing API Key', requestId }, { status: 400, headers });
    }
    if (!baseUrl) {
      return NextResponse.json({ ok: false, message: 'Missing Endpoint Base URL', requestId }, { status: 400, headers });
    }
    try {
      const reqHeaders: Record<string, string> = {};
      if (apiKey) reqHeaders.Authorization = `Bearer ${apiKey}`;
      const res = await fetch(`${baseUrl}/models`, {
        headers: reqHeaders,
        cache: 'no-store',
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? `${def.name} endpoint verified` : `Endpoint returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: `Network error reaching ${def.name}`, requestId }, { status: 200, headers });
    }
  }

  if (key === 'infra:resend') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing Resend API Key', requestId }, { status: 400, headers });
    }
    try {
      const res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: 'no-store',
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? 'Resend API connection verified' : `Resend API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: 'Network error reaching Resend API', requestId }, { status: 200, headers });
    }
  }

  if (key === 'infra:brevo') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing Brevo API Key', requestId }, { status: 400, headers });
    }
    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: { 'api-key': apiKey },
        cache: 'no-store',
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? 'Brevo API connection verified' : `Brevo API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: 'Network error reaching Brevo API', requestId }, { status: 200, headers });
    }
  }

  const hasRequired =
    Object.values(runtimeCfg.secrets).some(Boolean) ||
    Object.values(runtimeCfg.config).some(Boolean);

  return NextResponse.json(
    {
      ok: hasRequired,
      message: hasRequired
        ? 'Configuration present and ready for runtime use'
        : 'No credentials or configuration values found',
      requestId,
    },
    { status: 200, headers }
  );
}

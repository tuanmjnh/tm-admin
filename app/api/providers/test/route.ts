import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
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

  if (key === 'ai:openai' || key === 'ai:openrouter') {
    const apiKey = runtimeCfg.secrets.apiKey;
    const baseUrl = (runtimeCfg.config.baseUrl || (key === 'ai:openai' ? 'https://api.openai.com/v1' : 'https://openrouter.ai/api/v1')).replace(/\/+$/, '');
    if (!apiKey) {
      return NextResponse.json({ ok: false, message: 'Missing API Key', requestId }, { status: 400, headers });
    }
    try {
      const res = await fetch(`${baseUrl}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: 'no-store',
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok ? 'Provider endpoint verified' : `Endpoint returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json({ ok: false, message: 'Network error reaching provider endpoint', requestId }, { status: 200, headers });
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

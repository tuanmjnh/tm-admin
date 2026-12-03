import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { PROVIDER_CATALOG } from '@/lib/providerCatalog';
import { testAiProviderConnection } from '@/server/ai/client';
import { requireWorkspacePermission } from '@/server/auth/guard';
import {
  testCloudinaryConnection,
  testObjectStorageConnection,
} from '@/server/media/storage';
import { getRequestId } from '@/server/observability/logger';
import { resolveProviderRuntime } from '@/server/providers/runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const testSchema = z.object({
  key: z.string().min(2).max(64),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const guard = await requireWorkspacePermission(req, 'settings', 'view', requestId);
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

  const parsed = testSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid provider key', requestId },
      { status: 400, headers }
    );
  }

  const { key } = parsed.data;
  const def = PROVIDER_CATALOG.find((d) => d.key === key);
  if (!def) {
    return NextResponse.json(
      { ok: false, message: 'Unknown provider key', requestId },
      { status: 404, headers }
    );
  }

  if (def.group === 'ai') {
    const result = await testAiProviderConnection(key);
    return NextResponse.json(
      { ok: result.ok, message: result.message, requestId },
      { status: result.status, headers }
    );
  }

  if (key === 'infra:cloudflare_r2' || key === 'infra:s3') {
    const result = await testObjectStorageConnection(key);
    return NextResponse.json(
      { ok: result.ok, message: result.message, requestId },
      { status: result.status, headers }
    );
  }

  if (key === 'infra:cloudinary') {
    const result = await testCloudinaryConnection();
    return NextResponse.json(
      { ok: result.ok, message: result.message, requestId },
      { status: result.status, headers }
    );
  }

  const runtimeCfg = await resolveProviderRuntime(key);

  if (key === 'infra:resend') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, message: 'Missing Resend API Key', requestId },
        { status: 400, headers }
      );
    }
    try {
      const res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${apiKey}` },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok
            ? 'Resend API connection verified'
            : `Resend API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json(
        { ok: false, message: 'Network error reaching Resend API', requestId },
        { status: 200, headers }
      );
    }
  }

  if (key === 'infra:brevo') {
    const apiKey = runtimeCfg.secrets.apiKey;
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, message: 'Missing Brevo API Key', requestId },
        { status: 400, headers }
      );
    }
    try {
      const res = await fetch('https://api.brevo.com/v3/account', {
        headers: { 'api-key': apiKey },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
      return NextResponse.json(
        {
          ok: res.ok,
          message: res.ok
            ? 'Brevo API connection verified'
            : `Brevo API returned HTTP ${res.status}`,
          requestId,
        },
        { status: 200, headers }
      );
    } catch {
      return NextResponse.json(
        { ok: false, message: 'Network error reaching Brevo API', requestId },
        { status: 200, headers }
      );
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

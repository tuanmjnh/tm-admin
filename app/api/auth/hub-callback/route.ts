import { NextRequest, NextResponse } from 'next/server';
import { getTmHubStatus } from '@/server/auth/tmHub';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower === '127.0.0.1' ||
    lower === '::1' ||
    lower === '::' ||
    lower === '169.254.169.254' ||
    lower === 'metadata.google.internal' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.startsWith('127.') ||
    lower.startsWith('10.') ||
    lower.startsWith('192.168.') ||
    lower.startsWith('169.254.') ||
    lower.startsWith('::ffff:127.') ||
    lower.startsWith('fe80:') ||
    lower.startsWith('fc') ||
    lower.startsWith('fd') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)
  );
}

/**
 * TM-Hub SSO OAuth Callback Boundary.
 * Keeps TM_HUB_APP_SECRET strictly on the server and fails closed whenever Hub is
 * unconfigured or unreachable — never bypassing authentication.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'auth:hub-callback', 15, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many authentication callback attempts.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const status = getTmHubStatus();
  const baseUrl = process.env.TM_HUB_BASE_URL?.trim() ?? '';
  const appId = process.env.TM_HUB_APP_ID?.trim() ?? '';
  const appSecret = process.env.TM_HUB_APP_SECRET?.trim() ?? '';

  if (!status.configured || !baseUrl || !appId || !appSecret) {
    return NextResponse.json(
      {
        error: 'TM-Hub authentication is not configured on this server.',
        hubConfigured: false,
      },
      { status: 503, headers: baseHeaders }
    );
  }

  const hubError = req.nextUrl.searchParams.get('error');
  if (hubError) {
    return NextResponse.json(
      { error: 'Authentication was cancelled or denied by TM-Hub.' },
      { status: 400, headers: baseHeaders }
    );
  }

  const code = (req.nextUrl.searchParams.get('code') ?? '').trim();
  if (!code || code.length > 512) {
    return NextResponse.json(
      { error: 'Missing or invalid authorization code from TM-Hub.' },
      { status: 400, headers: baseHeaders }
    );
  }

  let tokenUrl: URL;
  try {
    const parsedBase = new URL(baseUrl);
    if (
      (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') ||
      isBlockedPrivateHost(parsedBase.hostname)
    ) {
      return NextResponse.json(
        { error: 'Invalid TM-Hub endpoint configuration.' },
        { status: 503, headers: baseHeaders }
      );
    }
    tokenUrl = new URL('/oauth/token', parsedBase.origin);
  } catch {
    return NextResponse.json(
      { error: 'Invalid TM-Hub endpoint configuration.' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const res = await fetch(tokenUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        client_id: appId,
        client_secret: appSecret,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: 'TM-Hub rejected the authorization exchange. Please sign in again.' },
        { status: 502, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      { ok: true, message: 'TM-Hub callback verified.' },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'auth.hub_callback.failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'TM-Hub identity service is currently unreachable.' },
      { status: 503, headers: baseHeaders }
    );
  }
}

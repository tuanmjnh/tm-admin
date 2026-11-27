import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';
import { resolveProviderRuntime } from '@/server/providers/runtime';
import { buildPublicCorsHeaders } from '@/server/security/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public Web Push VAPID capability endpoint.
 * Resolves from DB-backed ProviderConfig first, falling back to process.env.
 * Strictly NEVER exposes VAPID_PRIVATE_KEY.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);
  const vapid = await resolveProviderRuntime('infra:vapid');
  const vapidPublicKey = vapid.config.publicKey?.trim() || '';
  const hasPrivateKey = Boolean(vapid.secrets.privateKey?.trim());

  return NextResponse.json(
    {
      enabled: Boolean(vapid.enabled && vapidPublicKey && hasPrivateKey),
      vapidPublicKey,
      requestId,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
        ...corsHeaders,
      },
    }
  );
}

import { NextRequest, NextResponse } from 'next/server';
import type { PublicPushConfigResponse } from '@tuanmjnh/tm-admin-contracts/public/v1';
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

  const payload: PublicPushConfigResponse = {
    enabled: Boolean(vapid.enabled && vapidPublicKey && hasPrivateKey),
    vapidPublicKey,
    requestId,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': 'no-store',
      'X-Request-Id': requestId,
      ...corsHeaders,
    },
  });
}

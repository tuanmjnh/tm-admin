import { NextRequest, NextResponse } from 'next/server';
import { buildPublicCorsHeaders } from '@/server/security/cors';
import { getRequestId } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public Web Push readiness endpoint.
 * Returns only whether VAPID keys are configured server-side and the public key if enabled.
 * Strictly NEVER exposes VAPID_PRIVATE_KEY.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);

  const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const hasPrivateKey = Boolean(process.env.VAPID_PRIVATE_KEY?.trim());
  const enabled = Boolean(vapidPublicKey && hasPrivateKey);

  return NextResponse.json(
    {
      enabled,
      vapidPublicKey: enabled ? vapidPublicKey : null,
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

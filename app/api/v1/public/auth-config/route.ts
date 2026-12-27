import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';
import { resolveProviderRuntime } from '@/server/providers/runtime';
import { buildPublicCorsHeaders } from '@/server/security/cors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public Google OAuth capability endpoint for tm-site storefront.
 * Resolves from DB-backed ProviderConfig (`infra:google`) first, falling back to process.env.
 * Strictly NEVER exposes `clientSecret` or `mapsApiKey`.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);
  const google = await resolveProviderRuntime('infra:google');
  const googleClientId = google.config.clientId?.trim() || '';
  const hasClientSecret = Boolean(google.secrets.clientSecret?.trim());

  return NextResponse.json(
    {
      googleEnabled: Boolean(google.enabled && googleClientId && hasClientSecret),
      googleClientId,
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

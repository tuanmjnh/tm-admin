import { NextRequest, NextResponse } from 'next/server';
import { getRequestId } from '@/server/observability/logger';
import { buildPublicCorsHeaders } from '@/server/security/cors';
import { getTenantBranding } from '@/server/tenant/branding';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public Tenant Branding Asset Resolver API for TM-Site and PWA clients.
 * Resolves branding asset URLs server-side strictly from TM_TENANT_CODE (never trusting user paths).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);
  const branding = getTenantBranding();

  return NextResponse.json(
    {
      version: 'v1',
      tenantCode: branding.tenantCode,
      brand: branding.brand,
      assets: branding.assets,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        'X-Request-Id': requestId,
        ...corsHeaders,
      },
    }
  );
}

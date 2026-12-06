import { NextRequest, NextResponse } from 'next/server';
import { PUBLIC_API_CONTRACT_VERSION } from '@tuanmjnh/tm-admin-contracts/common';
import type { PublicBrandingResponse } from '@tuanmjnh/tm-admin-contracts/public/v1';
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

  const payload: PublicBrandingResponse = {
    version: PUBLIC_API_CONTRACT_VERSION,
    tenantCode: branding.tenantCode,
    brand: branding.brand,
    assets: branding.assets,
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      'X-Request-Id': requestId,
      ...corsHeaders,
    },
  });
}

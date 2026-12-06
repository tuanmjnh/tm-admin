import { NextRequest, NextResponse } from 'next/server';
import { normalizeRedirectFromPath } from '@tuanmjnh/tm-core';
import type {
  PublicRedirectListResponse,
  PublicRedirectLookupResponse,
} from '@tuanmjnh/tm-admin-contracts/public/v1';
import { getMongoConnection } from '@/server/db/mongodb';
import { loadCompatSystemConfig } from '@/server/db/legacyCompat';
import {
  getContentRedirectModel,
  serializeContentRedirect,
} from '@/server/models/ContentRedirect';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { buildPublicCorsHeaders } from '@/server/security/cors';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Public read-only SEO Redirects lookup API for TM-Site edge middleware / server routing.
 * - Supports single-path resolution (`?path=/old-slug`) or full active redirect table export.
 * - Only returns active, non-deleted redirects with safe fields (`fromPath`, `toPath`, `statusCode`, `matchType`).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const corsHeaders = buildPublicCorsHeaders(req);
  const rl = checkRateLimit(req, 'public:redirects', 180, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests. Please slow down.' },
      {
        status: 429,
        headers: {
          ...corsHeaders,
          'Retry-After': String(rl.retryAfterSec),
          'Cache-Control': 'no-store',
          'X-Request-Id': requestId,
        },
      }
    );
  }

  const params = req.nextUrl.searchParams;
  const rawPath = params.get('path') ?? '';
  if (rawPath.length > 512) {
    return NextResponse.json(
      { error: 'Invalid path parameter' },
      { status: 400, headers: { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { error: 'Service unavailable' },
      { status: 503, headers: { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { config: configDoc } = await loadCompatSystemConfig(conn);
    if (configDoc && configDoc.publishToWebsite === false) {
      return NextResponse.json(
        { error: 'Public API disabled' },
        { status: 404, headers: { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const ContentRedirect = getContentRedirectModel(conn);
    const docs = await ContentRedirect.find({ isDeleted: { $ne: true } })
      .sort({ updatedAt: -1 })
      .limit(2000)
      .lean();

    const activeItems = docs
      .map((d) =>
        serializeContentRedirect(
          d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        )
      )
      .filter((item) => item.active && item.fromPath && item.toPath);

    if (rawPath.trim()) {
      const normalized = normalizeRedirectFromPath(rawPath);
      const lower = normalized.toLowerCase();

      let match = activeItems.find(
        (item) => item.matchType === 'exact' && item.fromPath.toLowerCase() === lower
      );
      if (!match) {
        // Longest prefix match wins
        const prefixMatches = activeItems
          .filter(
            (item) =>
              item.matchType === 'prefix' &&
              (lower === item.fromPath.toLowerCase() ||
                lower.startsWith(`${item.fromPath.toLowerCase()}/`))
          )
          .sort((a, b) => b.fromPath.length - a.fromPath.length);
        match = prefixMatches[0];
      }

      const lookupPayload: PublicRedirectLookupResponse = {
        matched: Boolean(match),
        path: normalized,
        redirect: match
          ? {
              fromPath: match.fromPath,
              toPath: match.toPath,
              statusCode: match.statusCode,
              matchType: match.matchType,
            }
          : null,
      };

      return NextResponse.json(lookupPayload, {
        headers: {
          ...corsHeaders,
          'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
          'X-Request-Id': requestId,
        },
      });
    }

    const listPayload: PublicRedirectListResponse = {
      total: activeItems.length,
      items: activeItems.map((item) => ({
        fromPath: item.fromPath,
        toPath: item.toPath,
        statusCode: item.statusCode,
        matchType: item.matchType,
      })),
    };

    return NextResponse.json(listPayload, {
      headers: {
        ...corsHeaders,
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=600',
        'X-Request-Id': requestId,
      },
    });
  } catch (err) {
    logServerEvent('error', 'public.redirects.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load public redirects' },
      { status: 500, headers: { ...corsHeaders, 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

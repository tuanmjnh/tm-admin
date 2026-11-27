import 'server-only';
import type { NextRequest } from 'next/server';

/**
 * Parses TM_SITE_ALLOWED_ORIGINS (comma-separated) into a strict origin allowlist.
 * Never allows wildcards (*) or non-http(s) schemes.
 */
export function getAllowedCorsOrigins(): Set<string> {
  const raw = process.env.TM_SITE_ALLOWED_ORIGINS?.trim() ?? '';
  const origins = new Set<string>();
  if (!raw) return origins;

  for (const entry of raw.split(',')) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed entries
    }
  }
  return origins;
}

/**
 * Returns strict CORS response headers only when the request Origin is explicitly allowlisted.
 */
export function buildPublicCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin')?.trim();
  if (!origin) return {};

  const allowed = getAllowedCorsOrigins();
  if (!allowed.has(origin)) return {};

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Request-Id',
    Vary: 'Origin',
  };
}

import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import {
  isRedisConfigured,
  redisSlidingWindowLimit,
} from '@/server/cache/redisClient';

interface BucketEntry {
  timestamps: number[];
}

declare global {
  var __tmRateLimitStore: Map<string, BucketEntry> | undefined;
}

const store = global.__tmRateLimitStore ?? new Map<string, BucketEntry>();
if (!global.__tmRateLimitStore) {
  global.__tmRateLimitStore = store;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

/**
 * Sliding-window in-memory rate limiter for auth and public endpoints.
 */
export function checkRateLimit(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const key = `${bucket}:${getClientIp(req)}`;
  const cutoff = now - windowMs;

  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => t > cutoff);

  if (entry.timestamps.length >= maxRequests) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    store.set(key, entry);
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  entry.timestamps.push(now);
  store.set(key, entry);

  // Periodic cleanup to keep memory bounded
  if (store.size > 2000) {
    for (const [k, v] of store.entries()) {
      if (v.timestamps.length === 0 || (v.timestamps[v.timestamps.length - 1] ?? 0) <= cutoff) {
        store.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - entry.timestamps.length),
    retryAfterSec: 0,
  };
}

/**
 * Convenience wrapper that enforces `checkRateLimit` and returns a standardized
 * 429 JSON response with `Retry-After`, `Cache-Control: no-store`, and `X-Request-Id`.
 */
export function enforceRateLimit(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number,
  requestId?: string
): NextResponse | null {
  const rl = checkRateLimit(req, bucket, maxRequests, windowMs);
  if (rl.allowed) return null;

  const headers: Record<string, string> = {
    'Retry-After': String(rl.retryAfterSec),
    'Cache-Control': 'no-store',
  };
  if (requestId) {
    headers['X-Request-Id'] = requestId;
  }

  return NextResponse.json(
    { error: 'Too many requests. Please slow down.' },
    { status: 429, headers }
  );
}

/**
 * Multi-instance sliding-window rate limiter backed by Redis Lua when `REDIS_URL`
 * is configured, automatically falling back to per-process memory when unconfigured
 * or when Redis is temporarily unreachable.
 */
export async function checkRateLimitAsync(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number
): Promise<RateLimitResult> {
  if (isRedisConfigured()) {
    const key = `tm:rl:${bucket}:${getClientIp(req)}`;
    const redisRes = await redisSlidingWindowLimit(key, maxRequests, windowMs);
    if (redisRes) {
      return redisRes;
    }
  }
  return checkRateLimit(req, bucket, maxRequests, windowMs);
}

export async function enforceRateLimitAsync(
  req: NextRequest,
  bucket: string,
  maxRequests: number,
  windowMs: number,
  requestId?: string
): Promise<NextResponse | null> {
  const rl = await checkRateLimitAsync(req, bucket, maxRequests, windowMs);
  if (rl.allowed) return null;

  const headers: Record<string, string> = {
    'Retry-After': String(rl.retryAfterSec),
    'Cache-Control': 'no-store',
  };
  if (requestId) {
    headers['X-Request-Id'] = requestId;
  }

  return NextResponse.json(
    { error: 'Too many requests. Please slow down.' },
    { status: 429, headers }
  );
}

import 'server-only';
import type { NextRequest } from 'next/server';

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

import 'server-only';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

const REDACTED_KEYS = new Set([
  'password',
  'passwordhash',
  'secret',
  'token',
  'authorization',
  'cookie',
  'mongodb_uri',
  'x-service-key',
  'tm_hub_app_secret',
  'admin_passcode',
  'tm_admin_service_key',
]);

/**
 * Extracts a safe correlation ID from incoming request headers or generates a fresh UUID.
 */
export function getRequestId(req?: NextRequest): string {
  const incoming = req?.headers.get('x-request-id')?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{6,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(k.toLowerCase())) {
      clean[k] = '[REDACTED]';
    } else if (typeof v === 'string' && v.includes('mongodb+srv://')) {
      clean[k] = '[REDACTED_URI]';
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export function logServerEvent(
  level: 'info' | 'warn' | 'error',
  event: string,
  requestId: string,
  meta?: Record<string, unknown>
): void {
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'tm-admin',
    requestId,
    event,
    ...(meta ? { meta: sanitizeMeta(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.info(line);
  }
}

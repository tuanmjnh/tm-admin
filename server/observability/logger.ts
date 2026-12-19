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
  'auth_session_secret',
  'tm_provider_secret_key',
  'tm_provider_secret_key_previous',
  'vapidprivatekey',
  'apikey',
  'clientsecret',
]);

export type AuthMetricKey =
  | 'login_success'
  | 'login_failed'
  | 'login_inactive'
  | 'login_locked'
  | 'login_mfa_challenge'
  | 'login_mfa_failed'
  | 'login_rate_limited'
  | 'refresh_success'
  | 'refresh_failed'
  | 'logout_success';

declare global {
  var __tmAuthMetrics: Record<AuthMetricKey, number> | undefined;
}

function getAuthMetricsStore(): Record<AuthMetricKey, number> {
  if (!global.__tmAuthMetrics) {
    global.__tmAuthMetrics = {
      login_success: 0,
      login_failed: 0,
      login_inactive: 0,
      login_locked: 0,
      login_mfa_challenge: 0,
      login_mfa_failed: 0,
      login_rate_limited: 0,
      refresh_success: 0,
      refresh_failed: 0,
      logout_success: 0,
    };
  }
  return global.__tmAuthMetrics;
}

export function recordAuthMetric(key: AuthMetricKey): number {
  const store = getAuthMetricsStore();
  store[key] = (store[key] ?? 0) + 1;
  return store[key];
}

export function getAuthMetricsSnapshot(): Readonly<Record<AuthMetricKey, number>> {
  return { ...getAuthMetricsStore() };
}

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
    } else if (
      typeof v === 'string' &&
      (v.includes('mongodb+srv://') || v.includes('mongodb://'))
    ) {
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

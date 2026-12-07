import { NextResponse } from 'next/server';
import { logServerEvent } from '@/server/observability/logger';
import { ServiceError } from '@/server/services/errors';

export function handleServiceRouteError(
  err: unknown,
  options: {
    requestId: string;
    event: string;
    fallbackMessage: string;
    headers: Record<string, string>;
    extraMeta?: Record<string, unknown>;
  }
) {
  if (err instanceof ServiceError) {
    return NextResponse.json(
      err.details ? { error: err.message, details: err.details } : { error: err.message },
      { status: err.status, headers: options.headers }
    );
  }

  logServerEvent('error', options.event, options.requestId, {
    ...options.extraMeta,
    reason: err instanceof Error ? err.message : 'unknown',
  });
  return NextResponse.json(
    { error: options.fallbackMessage },
    { status: 500, headers: options.headers }
  );
}

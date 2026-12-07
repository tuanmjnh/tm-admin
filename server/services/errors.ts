/**
 * Domain service error carrying an HTTP-compatible status code so API route
 * handlers can translate domain rejections cleanly without coupling services
 * to Next.js request/response primitives.
 */
export class ServiceError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    options?: { code?: string; details?: unknown }
  ) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.code = options?.code ?? `ERR_${status}`;
    this.details = options?.details;
  }
}

export interface ServiceActor {
  id?: string;
  displayName?: string;
  email?: string;
}

export function resolveActorLabel(
  user?: ServiceActor | null,
  fallback = 'Hệ thống'
): string {
  return user?.displayName?.trim() || user?.email?.trim() || fallback;
}

export function toAuditActor(user?: ServiceActor | null): {
  id: string;
  email: string;
  displayName: string;
} {
  return {
    id: user?.id ?? '',
    email: user?.email ?? '',
    displayName: user?.displayName ?? resolveActorLabel(user),
  };
}

export function formatShortDate(
  d: Date | string | undefined | null,
  emptyWhenMissing = false
): string {
  if (!d && emptyWhenMissing) return '';
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

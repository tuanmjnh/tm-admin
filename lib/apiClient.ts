'use client';

/**
 * Client-side API helper that propagates the active in-memory Bearer token
 * from AuthProvider to same-origin `/api/*` requests without touching browser storage.
 */
let activeClientToken: string | null = null;

export function setClientAuthToken(token: string | null): void {
  activeClientToken = token;
}

export function getClientAuthHeaders(): Record<string, string> {
  return activeClientToken ? { Authorization: `Bearer ${activeClientToken}` } : {};
}

export function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (
    activeClientToken &&
    input.startsWith('/api/') &&
    !headers.has('Authorization')
  ) {
    headers.set('Authorization', `Bearer ${activeClientToken}`);
  }
  return fetch(input, {
    credentials: init?.credentials ?? 'include',
    ...init,
    headers,
  });
}

/**
 * Pure validation helpers for self-service account profile updates.
 * Shared across API routes, UI, and unit tests without server-only imports.
 */

export const MAX_AVATAR_URL_LENGTH = 2048;
export const MAX_PROFILE_BIO_LENGTH = 300;
export const MAX_PROFILE_PHONE_LENGTH = 32;
export const MAX_PROFILE_DISPLAY_NAME_LENGTH = 120;
export const MAX_AVATAR_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB self-service cap

const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

/**
 * Validates that an avatar URL is either empty (to clear), a single-slash
 * relative path (excluding protocol-relative `//...`), or a clean `http:`/`https:` URL
 * without embedded credentials or control characters.
 */
export function isSafeAvatarUrl(raw: string): boolean {
  const value = raw.trim();
  if (value === '') return true;
  if (value.length > MAX_AVATAR_URL_LENGTH) return false;
  if (CONTROL_CHAR_RE.test(value)) return false;

  if (value.startsWith('/')) {
    if (value.startsWith('//')) return false;
    if (value.includes('\\')) return false;
    return true;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    if (!parsed.hostname) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeAvatarUrl(raw: string): string {
  const value = raw.trim();
  return isSafeAvatarUrl(value) ? value : '';
}

export function normalizeProfilePhone(raw: string): string {
  return raw.trim().slice(0, MAX_PROFILE_PHONE_LENGTH);
}

export function isValidProfilePhone(raw: string): boolean {
  const value = raw.trim();
  if (value === '') return true;
  if (value.length > MAX_PROFILE_PHONE_LENGTH) return false;
  return /^[0-9+\-().\s]{6,32}$/.test(value);
}

export function getInitials(displayName?: string | null, email?: string | null): string {
  const source = (displayName || email || '').trim();
  if (!source) return '';
  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[words.length - 1][0] ?? ''}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

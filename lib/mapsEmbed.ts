import type { LocalizedText } from '@/lib/i18n/messages';

export interface CompanyAddressItem {
  id: string;
  label: LocalizedText;
  address: LocalizedText;
  fullAddress: LocalizedText;
  phone: string;
  email: string;
  mapEmbed: string | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

const TRUSTED_GOOGLE_MAPS_HOSTS = new Set([
  'www.google.com',
  'maps.google.com',
  'google.com',
  'www.google.com.vn',
  'maps.google.com.vn',
]);

export interface MapEmbedExtractionResult {
  ok: boolean;
  url: string | null;
  extractedFromIframe: boolean;
  reason?: string;
}

/**
 * Validates that a URL is a strict HTTPS Google Maps embed URL (never raw HTML,
 * javascript:, data:, http:, credentials, or untrusted third-party origins).
 */
export function isTrustedGoogleMapsEmbedUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[<>]/.test(trimmed) || /[\r\n\0]/.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!TRUSTED_GOOGLE_MAPS_HOSTS.has(host)) return false;

  const pathname = parsed.pathname.toLowerCase();
  const isEmbedPath = pathname.startsWith('/maps/embed');
  const isOutputEmbed =
    (pathname === '/maps' || pathname.startsWith('/maps/')) &&
    parsed.searchParams.get('output')?.toLowerCase() === 'embed';

  return isEmbedPath || isOutputEmbed;
}

/**
 * Accepts either a clean HTTPS Google Maps embed URL or a pasted `<iframe>` snippet,
 * safely extracts the `src` attribute, and validates it. Never returns raw HTML.
 */
export function extractGoogleMapsEmbedUrl(
  input: string | null | undefined
): MapEmbedExtractionResult {
  if (input === null || input === undefined) {
    return { ok: true, url: null, extractedFromIframe: false };
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: true, url: null, extractedFromIframe: false };
  }

  let candidate = trimmed;
  let extractedFromIframe = false;

  if (/<iframe\b/i.test(trimmed)) {
    const match = trimmed.match(/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
    const extracted = (match?.[1] ?? match?.[2] ?? '').trim().replace(/&amp;/g, '&');
    if (!extracted) {
      return {
        ok: false,
        url: null,
        extractedFromIframe: true,
        reason: 'Không tìm thấy thuộc tính src hợp lệ trong mã iframe Google Maps.',
      };
    }
    candidate = extracted;
    extractedFromIframe = true;
  } else if (/[<>]/.test(trimmed)) {
    return {
      ok: false,
      url: null,
      extractedFromIframe: false,
      reason: 'Không lưu HTML thô. Hãy dán URL Google Maps Embed HTTPS hoặc thẻ iframe chuẩn.',
    };
  }

  if (!isTrustedGoogleMapsEmbedUrl(candidate)) {
    return {
      ok: false,
      url: null,
      extractedFromIframe,
      reason:
        'URL bản đồ phải dùng HTTPS thuộc Google Maps Embed (ví dụ: https://www.google.com/maps/embed?pb=...).',
    };
  }

  return {
    ok: true,
    url: new URL(candidate).toString(),
    extractedFromIframe,
  };
}

/**
 * Safe fallback link opening Google Maps Search for an address string.
 */
export function buildGoogleMapsSearchUrl(addressText: string): string {
  const cleaned = addressText.trim();
  if (!cleaned) return 'https://www.google.com/maps';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleaned)}`;
}

export interface GoogleMapsEmbedMeta {
  lat: number | null;
  lng: number | null;
  cid: string | null;
  ftid: string | null;
  placeName: string | null;
  query: string | null;
}

function decodeBase64UrlUtf8(raw: string): string | null {
  try {
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    if (typeof atob === 'function') {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim() || null;
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(padded, 'base64').toString('utf8').trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

function parseLatLngPair(raw: string | null | undefined): { lat: number; lng: number } | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * Extracts exact coordinates, place CID/FTID, and place name from a validated
 * Google Maps Embed URL (`pb=...`, `/maps/embed/v1/*`, or `?q=...&output=embed`).
 */
export function parseGoogleMapsEmbedMeta(
  embedUrl: string | null | undefined
): GoogleMapsEmbedMeta {
  const empty: GoogleMapsEmbedMeta = {
    lat: null,
    lng: null,
    cid: null,
    ftid: null,
    placeName: null,
    query: null,
  };
  const extracted = extractGoogleMapsEmbedUrl(embedUrl);
  if (!extracted.ok || !extracted.url) return empty;

  let parsed: URL;
  try {
    parsed = new URL(extracted.url);
  } catch {
    return empty;
  }

  let lat: number | null = null;
  let lng: number | null = null;
  let cid: string | null = null;
  let ftid: string | null = null;
  let placeName: string | null = null;
  let query: string | null = null;

  const pb = parsed.searchParams.get('pb');
  if (pb) {
    const lngMatch = pb.match(/!2d(-?\d+(?:\.\d+)?)/);
    const latMatch = pb.match(/!3d(-?\d+(?:\.\d+)?)/);
    if (latMatch && lngMatch) {
      const parsedLat = Number(latMatch[1]);
      const parsedLng = Number(lngMatch[1]);
      if (
        Number.isFinite(parsedLat) &&
        Number.isFinite(parsedLng) &&
        parsedLat >= -90 &&
        parsedLat <= 90 &&
        parsedLng >= -180 &&
        parsedLng <= 180
      ) {
        lat = parsedLat;
        lng = parsedLng;
      }
    }

    const ftidMatch = pb.match(/!1s(0x[0-9a-f]+(?::|%3a)0x[0-9a-f]+)/i);
    if (ftidMatch) {
      const normalizedFtid = ftidMatch[1].replace(/%3a/i, ':');
      ftid = normalizedFtid;
      const hexPart = normalizedFtid.split(':')[1];
      if (hexPart) {
        try {
          cid = BigInt(hexPart).toString(10);
        } catch {
          cid = null;
        }
      }
    }

    const b64NameMatch = pb.match(/!2z([A-Za-z0-9_-]+)/);
    if (b64NameMatch) {
      placeName = decodeBase64UrlUtf8(b64NameMatch[1]);
    } else {
      const plainNameMatch = pb.match(/!2s([^!]+)/);
      if (plainNameMatch) {
        try {
          placeName = decodeURIComponent(plainNameMatch[1].replace(/\+/g, ' ')).trim() || null;
        } catch {
          placeName = plainNameMatch[1].trim() || null;
        }
      }
    }
  }

  const qParam = parsed.searchParams.get('q')?.trim() || null;
  if (qParam) {
    query = qParam;
    if (lat === null || lng === null) {
      const pair = parseLatLngPair(qParam);
      if (pair) {
        lat = pair.lat;
        lng = pair.lng;
      }
    }
  }

  if (lat === null || lng === null) {
    const llPair =
      parseLatLngPair(parsed.searchParams.get('ll')) ||
      parseLatLngPair(parsed.searchParams.get('center'));
    if (llPair) {
      lat = llPair.lat;
      lng = llPair.lng;
    }
  }

  return { lat, lng, cid, ftid, placeName, query };
}

/**
 * Builds the most accurate external Google Maps URL:
 * 1. Exact Google Business Place (`cid` + optional `ll` coordinates) from `mapEmbed`
 * 2. Exact pinned coordinates (`lat,lng`) from `mapEmbed`
 * 3. Query string (`q`) from `mapEmbed`
 * 4. Fallback search URL from the address string
 */
export function buildGoogleMapsOpenUrl(
  embedUrl: string | null | undefined,
  fallbackAddress?: string | null
): string {
  const meta = parseGoogleMapsEmbedMeta(embedUrl);

  if (meta.cid) {
    if (meta.lat !== null && meta.lng !== null) {
      return `https://maps.google.com/maps?ll=${meta.lat},${meta.lng}&z=17&cid=${meta.cid}`;
    }
    return `https://maps.google.com/?cid=${meta.cid}`;
  }

  if (meta.lat !== null && meta.lng !== null) {
    return `https://www.google.com/maps/search/?api=1&query=${meta.lat},${meta.lng}`;
  }

  if (meta.query) {
    return buildGoogleMapsSearchUrl(meta.query);
  }

  return buildGoogleMapsSearchUrl(fallbackAddress ?? '');
}

function cleanLocalized(input: unknown): LocalizedText {
  if (!input) return {};
  if (typeof input === 'string') {
    const t = input.trim();
    return t ? { vi: t } : {};
  }
  if (typeof input === 'object' && !Array.isArray(input)) {
    const out: LocalizedText = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  }
  return {};
}

export function pickFirstLocalizedValue(
  rec: LocalizedText | undefined,
  preferredLocale = 'vi'
): string {
  if (!rec) return '';
  if (rec[preferredLocale]?.trim()) return rec[preferredLocale].trim();
  if (rec.vi?.trim()) return rec.vi.trim();
  if (rec.en?.trim()) return rec.en.trim();
  for (const val of Object.values(rec)) {
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

/**
 * Returns the saved address for the active locale, falling back to any other
 * locale value when that variant is empty.
 */
export function joinLocalizedAddressValues(
  rec: LocalizedText | undefined,
  preferredLocale = 'vi'
): string {
  if (!rec) return '';
  const preferred = rec[preferredLocale]?.trim();
  if (preferred) return preferred;
  const parts = Array.from(
    new Set(
      Object.values(rec)
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
    )
  );
  return parts.join(', ');
}

/**
 * Normalizes company locations:
 * - Guarantees unique stable IDs
 * - Strips invalid/raw HTML mapEmbed (keeps only validated HTTPS Google Maps embed URLs or null)
 * - Enforces at most ONE active default location
 * - Sorts ascending by `sortOrder` and normalizes sequential sort orders
 */
export function normalizeCompanyAddresses(
  input: ReadonlyArray<Partial<CompanyAddressItem>> | null | undefined
): CompanyAddressItem[] {
  if (!Array.isArray(input) || input.length === 0) return [];

  const seenIds = new Set<string>();
  const normalized: CompanyAddressItem[] = input.slice(0, 50).map((item, idx) => {
    const rawId = typeof item.id === 'string' ? item.id.trim().slice(0, 80) : '';
    let id = rawId && /^[a-zA-Z0-9_-]+$/.test(rawId) ? rawId : `loc-${idx + 1}`;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${rawId || 'loc'}-${idx + suffix}`;
      suffix++;
    }
    seenIds.add(id);

    const parsedMap = extractGoogleMapsEmbedUrl(item.mapEmbed ?? null);
    const isActive = item.isActive !== false;
    const isDefault = Boolean(item.isDefault) && isActive;
    const sortOrder =
      typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder)
        ? Math.max(0, Math.round(item.sortOrder))
        : idx;

    return {
      id,
      label: cleanLocalized(item.label),
      address: cleanLocalized(item.address),
      fullAddress: cleanLocalized(item.fullAddress),
      phone: typeof item.phone === 'string' ? item.phone.trim().slice(0, 40) : '',
      email: typeof item.email === 'string' ? item.email.trim().slice(0, 160) : '',
      mapEmbed: parsedMap.ok ? parsedMap.url : null,
      isDefault,
      isActive,
      sortOrder,
    };
  });

  normalized.sort((a, b) => a.sortOrder - b.sortOrder);

  // Enforce at most one active default location
  let hasDefault = false;
  for (const loc of normalized) {
    if (loc.isDefault && loc.isActive) {
      if (!hasDefault) {
        hasDefault = true;
      } else {
        loc.isDefault = false;
      }
    } else {
      loc.isDefault = false;
    }
  }
  if (!hasDefault) {
    const firstActive = normalized.find((loc) => loc.isActive);
    if (firstActive) {
      firstActive.isDefault = true;
    }
  }

  return normalized.map((loc, idx) => ({ ...loc, sortOrder: idx }));
}

export function derivePrimaryAddressString(
  addresses: ReadonlyArray<CompanyAddressItem>,
  fallbackLegacy = ''
): string {
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return fallbackLegacy.trim();
  }
  const preferred =
    addresses.find((a) => a.isDefault && a.isActive) ??
    addresses.find((a) => a.isActive) ??
    addresses[0];
  if (!preferred) return fallbackLegacy.trim();
  return (
    pickFirstLocalizedValue(preferred.fullAddress) ||
    pickFirstLocalizedValue(preferred.address) ||
    pickFirstLocalizedValue(preferred.label) ||
    fallbackLegacy.trim()
  );
}

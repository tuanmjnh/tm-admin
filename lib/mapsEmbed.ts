import type { LocalizedText } from '@/lib/i18n/messages';
import {
  buildGoogleMapsOpenUrl,
  buildGoogleMapsSearchUrl,
  extractGoogleMapsEmbedUrl,
  isTrustedGoogleMapsEmbedUrl,
  migrateCompanyLegacyMapEmbed,
  parseGoogleMapsEmbedMeta,
  type GoogleMapsEmbedMeta,
  type MapEmbedExtractionResult,
} from '@tuanmjnh/tm-utils';

export {
  buildGoogleMapsOpenUrl,
  buildGoogleMapsSearchUrl,
  extractGoogleMapsEmbedUrl,
  isTrustedGoogleMapsEmbedUrl,
  migrateCompanyLegacyMapEmbed,
  parseGoogleMapsEmbedMeta,
  type GoogleMapsEmbedMeta,
  type MapEmbedExtractionResult,
};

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

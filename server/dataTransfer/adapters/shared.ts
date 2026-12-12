import 'server-only';
import { ImportRowError, type DataRow } from '../types';

export function asText(value: unknown): string {
  if (value == null) return '';
  return String(value).trim();
}

export function asBoolean(value: unknown, fallback = true): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'boolean') return value;
  const raw = asText(value).toLowerCase();
  if (['1', 'true', 'yes', 'y', 'on', 'active', 'published', 'enabled'].includes(raw)) return true;
  if (['0', 'false', 'no', 'n', 'off', 'inactive', 'draft', 'disabled'].includes(raw)) return false;
  return fallback;
}

export function asNumber(value: unknown, fallback = 0): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(String(value).replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function asInt(value: unknown, fallback = 0): number {
  return Math.trunc(asNumber(value, fallback));
}

export function asEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  fallback: T,
  label: string
): T {
  const raw = asText(value).toLowerCase();
  if (!raw) return fallback;
  if ((allowed as readonly string[]).includes(raw)) return raw as T;
  throw new ImportRowError(`${label} không hợp lệ: "${raw}" (${allowed.join(' | ')})`);
}

export function normalizeSlug(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

export interface LocalizedPair {
  vi: string;
  en: string;
}

export function readLocalized(row: DataRow, base: string): LocalizedPair {
  return {
    vi: asText(row[`${base}Vi`] ?? row[`${base}_vi`] ?? row[`${base}vi`]),
    en: asText(row[`${base}En`] ?? row[`${base}_en`] ?? row[`${base}en`]),
  };
}

export function toLocalizedMap(pair: LocalizedPair): Record<string, string> {
  const out: Record<string, string> = {};
  if (pair.vi) out.vi = pair.vi;
  if (pair.en) out.en = pair.en;
  return out;
}

export function parseTagList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((entry) => asText(entry)).filter(Boolean);
  }
  const text = asText(value);
  if (!text) return [];
  if (text.startsWith('[')) {
    try {
      return parseTagList(JSON.parse(text) as unknown);
    } catch {
      return [];
    }
  }
  return text
    .split(/[,\n|]/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function restorePatch() {
  return { isDeleted: false, deletedAt: null as Date | null, deletedBy: '' };
}

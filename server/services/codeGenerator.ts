import 'server-only';
import type { Connection } from 'mongoose';
import { loadCompatSystemConfig } from '@/server/db/legacyCompat';
import { getCounterModel } from '@/server/models/Counter';

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeCodePrefix(raw: string | undefined, fallback: string): string {
  const cleaned = (raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return fallback;
  return cleaned.endsWith('-') ? cleaned : `${cleaned}-`;
}

export function getYearMonthToken(date = new Date()): string {
  const yy = date.getFullYear().toString().slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${yy}${mm}`;
}

export interface ConfiguredCodePrefixes {
  orderPrefix: string;
  purchasePrefix: string;
  financePrefix: string;
}

export async function getConfiguredPrefixes(
  conn: Connection
): Promise<ConfiguredCodePrefixes> {
  try {
    const { config } = await loadCompatSystemConfig(conn);
    const fin = config?.finance;
    return {
      orderPrefix: normalizeCodePrefix(fin?.orderPrefix, 'DH-'),
      purchasePrefix: normalizeCodePrefix(fin?.purchasePrefix, 'PN-'),
      financePrefix: normalizeCodePrefix(fin?.financePrefix, 'TC-'),
    };
  } catch {
    return {
      orderPrefix: 'DH-',
      purchasePrefix: 'PN-',
      financePrefix: 'TC-',
    };
  }
}

/**
 * Generates an atomic, collision-free sequential code like `DH-2612-0001`.
 * When the counter key has not been initialized yet for the current month/prefix,
 * scans existing documents matching `${key}-<digits>` (if collectionName & fieldName provided)
 * so new sequential numbers always sit strictly above any legacy or random-suffix records.
 */
const mockMemoryCounters = new Map<string, number>();

export async function generateNextSequentialCode(
  conn: Connection,
  options: {
    prefix: string;
    period?: string;
    padWidth?: number;
    collectionName?: string;
    codeField?: string;
    minStart?: number;
  }
): Promise<string> {
  const prefix = normalizeCodePrefix(options.prefix, 'DOC-');
  const period = options.period ?? getYearMonthToken();
  const key = `${prefix}${period}`;
  const padWidth = Math.max(4, options.padWidth ?? 4);

  const hasMongooseConn =
    conn &&
    (Boolean((conn as unknown as { models?: unknown }).models) ||
      typeof (conn as unknown as { model?: unknown }).model === 'function');
  if (!hasMongooseConn) {
    const next = Math.max(options.minStart ?? 0, mockMemoryCounters.get(key) ?? 0) + 1;
    mockMemoryCounters.set(key, next);
    return `${key}-${String(next).padStart(padWidth, '0')}`;
  }

  const Counter = getCounterModel(conn);

  const incremented = await Counter.findOneAndUpdate(
    { key },
    { $inc: { seq: 1 } },
    { new: true }
  ).lean();

  if (incremented) {
    return `${key}-${String(incremented.seq).padStart(padWidth, '0')}`;
  }

  // First time generating for this key in the current period: compute safe seed above existing docs
  let seedBase = Math.max(0, options.minStart ?? 0);
  if (options.collectionName && options.codeField && conn.db) {
    try {
      const rx = new RegExp(`^${escapeRegex(key)}-(\\d+)$`, 'i');
      const existingDocs = await conn.db
        .collection(options.collectionName)
        .find({ [options.codeField]: rx }, { projection: { [options.codeField]: 1 } })
        .sort({ [options.codeField]: -1 })
        .limit(50)
        .toArray();
      for (const doc of existingDocs) {
        const val = String((doc as Record<string, unknown>)[options.codeField] ?? '');
        const match = val.match(rx);
        if (match) {
          const num = Number.parseInt(match[1], 10);
          if (Number.isFinite(num) && num > seedBase) {
            seedBase = num;
          }
        }
      }
    } catch {
      // Non-fatal: fall back to minStart
    }
  }

  const nextSeq = seedBase + 1;
  try {
    const created = await Counter.create({ key, seq: nextSeq });
    return `${key}-${String(created.seq).padStart(padWidth, '0')}`;
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      const raced = await Counter.findOneAndUpdate(
        { key },
        { $inc: { seq: 1 } },
        { new: true }
      ).lean();
      if (raced) {
        return `${key}-${String(raced.seq).padStart(padWidth, '0')}`;
      }
    }
    throw err;
  }
}

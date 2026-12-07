import crypto from 'node:crypto';
import { Types, type Connection } from 'mongoose';

/**
 * Strict allowlist of business & CMS collections eligible for Root snapshot export/restore.
 * Security-sensitive collections (`accounts`, `provider_configs`, `revoked_sessions`, `audit_logs`)
 * are intentionally excluded so password hashes, sessions, and encrypted provider secrets
 * are never exported or overwritten via snapshot files.
 */
export const ALLOWED_SNAPSHOT_COLLECTIONS = [
  'companies',
  'system_configs',
  'languages',
  'categories',
  'posts',
  'static_pages',
  'content_redirects',
  'menus',
  'menu_items',
  'products',
  'customers',
  'customer_segments',
  'suppliers',
  'warehouses',
  'promotions',
  'shipping_carriers',
  'roles',
] as const;

export const MAX_SNAPSHOT_DOCS_PER_COLLECTION = 2000;
const MAX_SANITIZE_DEPTH = 16;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function serializeForSnapshot(value: unknown, depth = 0): unknown {
  if (depth > MAX_SANITIZE_DEPTH || value === null || value === undefined) {
    return value ?? null;
  }
  if (value instanceof Types.ObjectId) {
    return value.toHexString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object' && '_bsontype' in (value as Record<string, unknown>)) {
    const bsonVal = value as {
      _bsontype?: string;
      toHexString?: () => string;
      toString?: () => string;
    };
    if (bsonVal._bsontype === 'ObjectId' && typeof bsonVal.toHexString === 'function') {
      return bsonVal.toHexString();
    }
    return typeof bsonVal.toString === 'function' ? bsonVal.toString() : null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeForSnapshot(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      out[key] = serializeForSnapshot(val, depth + 1);
    }
    return out;
  }
  return value;
}

export function computeCollectionsSha256(collections: Record<string, unknown[]>): string {
  return crypto.createHash('sha256').update(JSON.stringify(collections)).digest('hex');
}

export interface WorkspaceSnapshotPayload {
  version: '1.0';
  exportedAt: string;
  exportedBy: string;
  sha256: string;
  totalDocuments: number;
  counts: Record<string, number>;
  collections: Record<string, Record<string, unknown>[]>;
}

export async function buildWorkspaceSnapshotPayload(
  conn: Connection,
  exportedBy: string,
  onCollectionDone?: (doneCount: number, totalCollections: number, docsSoFar: number) => Promise<void> | void
): Promise<WorkspaceSnapshotPayload> {
  if (!conn.db) {
    throw new Error('MongoDB native database handle is unavailable');
  }
  const db = conn.db;
  const collections: Record<string, Record<string, unknown>[]> = {};
  const counts: Record<string, number> = {};
  let totalDocuments = 0;

  for (let i = 0; i < ALLOWED_SNAPSHOT_COLLECTIONS.length; i++) {
    const name = ALLOWED_SNAPSHOT_COLLECTIONS[i];
    const docs = await db
      .collection(name)
      .find({})
      .limit(MAX_SNAPSHOT_DOCS_PER_COLLECTION)
      .toArray();
    const serialized = docs.map((doc) => serializeForSnapshot(doc) as Record<string, unknown>);
    collections[name] = serialized;
    counts[name] = serialized.length;
    totalDocuments += serialized.length;

    if (onCollectionDone) {
      await onCollectionDone(i + 1, ALLOWED_SNAPSHOT_COLLECTIONS.length, totalDocuments);
    }
  }

  return {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    exportedBy,
    sha256: computeCollectionsSha256(collections),
    totalDocuments,
    counts,
    collections,
  };
}

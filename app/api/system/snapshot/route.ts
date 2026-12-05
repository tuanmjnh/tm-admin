import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { requireRootUser } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Strict allowlist of business & CMS collections eligible for Root snapshot export/restore.
 * Security-sensitive collections (`accounts`, `provider_configs`, `revoked_sessions`, `audit_logs`)
 * are intentionally excluded so password hashes, sessions, and encrypted provider secrets
 * are never exported or overwritten via snapshot files.
 */
const ALLOWED_SNAPSHOT_COLLECTIONS = [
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

const MAX_DOCS_PER_COLLECTION = 2000;
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_SANITIZE_DEPTH = 16;
const OBJECT_ID_HEX_RE = /^[0-9a-fA-F]{24}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/;
const DATE_FIELD_NAMES = new Set([
  'createdAt',
  'updatedAt',
  'publishedAt',
  'startsAt',
  'endsAt',
  'lastLoginAt',
  'deletedAt',
]);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const snapshotRestoreSchema = z.object({
  mode: z.enum(['dry_run', 'merge_upsert']),
  snapshot: z.object({
    version: z.literal('1.0'),
    sha256: z
      .string()
      .regex(/^[0-9a-fA-F]{64}$/)
      .optional(),
    collections: z.record(
      z.string(),
      z.array(z.record(z.string(), z.unknown())).max(MAX_DOCS_PER_COLLECTION)
    ),
  }),
});

function serializeForSnapshot(value: unknown, depth = 0): unknown {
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
    const bsonVal = value as { _bsontype?: string; toHexString?: () => string; toString?: () => string };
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

function sanitizeIncomingValue(value: unknown, keyHint: string, depth = 0): unknown {
  if (depth > MAX_SANITIZE_DEPTH) return null;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (DATE_FIELD_NAMES.has(keyHint) && ISO_DATE_RE.test(value)) {
      const parsedDate = new Date(value);
      if (!Number.isNaN(parsedDate.getTime())) {
        return parsedDate;
      }
    }
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeIncomingValue(item, '', depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k) || k.startsWith('$') || k.includes('.')) {
        continue;
      }
      out[k] = sanitizeIncomingValue(v, k, depth + 1);
    }
    return out;
  }
  return null;
}

function computeCollectionsSha256(collections: Record<string, unknown[]>): string {
  return crypto.createHash('sha256').update(JSON.stringify(collections)).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), 'utf8');
  const bufB = Buffer.from(b.toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * GET /api/system/snapshot
 * Root-only JSON backup snapshot export of safe business & CMS collections with SHA-256 checksum.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'root:snapshot:get', 6, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many snapshot requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireRootUser(req, requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn?.db) {
    return NextResponse.json(
      { error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const db = conn.db;
    const entries = await Promise.all(
      ALLOWED_SNAPSHOT_COLLECTIONS.map(async (name) => {
        const docs = await db.collection(name).find({}).limit(MAX_DOCS_PER_COLLECTION).toArray();
        const serialized = docs.map((doc) => serializeForSnapshot(doc) as Record<string, unknown>);
        return [name, serialized] as const;
      })
    );

    const collections: Record<string, Record<string, unknown>[]> = {};
    const counts: Record<string, number> = {};
    let totalDocuments = 0;

    for (const [name, docs] of entries) {
      collections[name] = docs;
      counts[name] = docs.length;
      totalDocuments += docs.length;
    }

    const sha256 = computeCollectionsSha256(collections);
    const exportedAt = new Date().toISOString();

    try {
      const AuditLog = getAuditLogModel(conn);
      await AuditLog.create({
        actor: auth.user.displayName,
        module: 'settings',
        action: 'snapshot_export',
        targetCode: 'ROOT-SNAPSHOT',
        summary: `Exported workspace snapshot (${ALLOWED_SNAPSHOT_COLLECTIONS.length} collections, ${totalDocuments} docs, sha256:${sha256.slice(0, 12)})`,
        severity: 'info',
      });
    } catch {
      // Non-blocking audit log
    }

    return NextResponse.json(
      {
        version: '1.0',
        exportedAt,
        exportedBy: auth.user.username,
        sha256,
        totalDocuments,
        counts,
        collections,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'system.snapshot.export_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to export workspace snapshot' },
      { status: 500, headers: baseHeaders }
    );
  }
}

interface CollectionRestoreSummary {
  collection: string;
  incoming: number;
  willInsert: number;
  willUpdate: number;
  skipped: number;
  applied: number;
}

/**
 * POST /api/system/snapshot
 * Root-only dry-run inspection or non-destructive merge-upsert restore of allowlisted collections.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'root:snapshot:post', 6, 5 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many snapshot restore requests. Please wait.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireRootUser(req, requestId);
  if (!auth.ok) return auth.response;

  const contentLengthHeader = req.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: 'Snapshot payload exceeds the 8 MB limit' },
        { status: 413, headers: baseHeaders }
      );
    }
  }

  let rawText = '';
  try {
    rawText = await req.text();
  } catch {
    return NextResponse.json(
      { error: 'Unable to read request body' },
      { status: 400, headers: baseHeaders }
    );
  }

  if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Snapshot payload exceeds the 8 MB limit' },
      { status: 413, headers: baseHeaders }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON snapshot payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const parsed = snapshotRestoreSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid snapshot structure or unsupported version' },
      { status: 400, headers: baseHeaders }
    );
  }

  const { mode, snapshot } = parsed.data;

  // Verify SHA-256 integrity if checksum was included in the snapshot
  let checksumVerified = false;
  if (snapshot.sha256) {
    const actualSha = computeCollectionsSha256(snapshot.collections);
    if (!timingSafeHexEqual(actualSha, snapshot.sha256)) {
      return NextResponse.json(
        { error: 'Snapshot SHA-256 checksum mismatch' },
        { status: 400, headers: baseHeaders }
      );
    }
    checksumVerified = true;
  }

  const conn = await getMongoConnection();
  if (!conn?.db) {
    return NextResponse.json(
      { error: 'Database unavailable' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const db = conn.db;
    const results: CollectionRestoreSummary[] = [];

    for (const collectionName of ALLOWED_SNAPSHOT_COLLECTIONS) {
      const incomingDocs = snapshot.collections[collectionName];
      if (!Array.isArray(incomingDocs) || incomingDocs.length === 0) {
        continue;
      }

      let skipped = 0;
      const dedupedDocs = new Map<string, Record<string, unknown>>();

      for (const rawDoc of incomingDocs) {
        const rawId = typeof rawDoc._id === 'string' ? rawDoc._id.trim() : '';
        if (!OBJECT_ID_HEX_RE.test(rawId)) {
          skipped += 1;
          continue;
        }

        const sanitized: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(rawDoc)) {
          if (k === '_id' || FORBIDDEN_KEYS.has(k) || k.startsWith('$') || k.includes('.')) {
            continue;
          }
          sanitized[k] = sanitizeIncomingValue(v, k, 1);
        }
        sanitized._id = new Types.ObjectId(rawId);
        dedupedDocs.set(rawId, sanitized);
      }

      const validEntries = Array.from(dedupedDocs.entries());
      const validObjectIds = validEntries.map(([id]) => new Types.ObjectId(id));

      const col = db.collection(collectionName);
      const existingDocs =
        validObjectIds.length > 0
          ? await col
              .find({ _id: { $in: validObjectIds } }, { projection: { _id: 1 } })
              .toArray()
          : [];
      const existingIdSet = new Set(existingDocs.map((d) => String(d._id)));

      let willInsert = 0;
      let willUpdate = 0;
      for (const [id] of validEntries) {
        if (existingIdSet.has(id)) {
          willUpdate += 1;
        } else {
          willInsert += 1;
        }
      }

      let applied = 0;
      if (mode === 'merge_upsert' && validEntries.length > 0) {
        const ops = validEntries.map(([, doc]) => ({
          replaceOne: {
            filter: { _id: doc._id as Types.ObjectId },
            replacement: doc,
            upsert: true,
          },
        }));
        const writeResult = await col.bulkWrite(ops, { ordered: false });
        applied =
          (writeResult.upsertedCount ?? 0) +
          (writeResult.modifiedCount ?? 0) +
          (writeResult.matchedCount ?? 0);
        // Cap applied to validEntries.length in case matched+modified overlap
        applied = Math.min(validEntries.length, applied || validEntries.length);
      }

      results.push({
        collection: collectionName,
        incoming: incomingDocs.length,
        willInsert,
        willUpdate,
        skipped,
        applied,
      });
    }

    const totals = results.reduce(
      (acc, r) => ({
        incoming: acc.incoming + r.incoming,
        willInsert: acc.willInsert + r.willInsert,
        willUpdate: acc.willUpdate + r.willUpdate,
        skipped: acc.skipped + r.skipped,
        applied: acc.applied + r.applied,
      }),
      { incoming: 0, willInsert: 0, willUpdate: 0, skipped: 0, applied: 0 }
    );

    if (mode === 'merge_upsert') {
      try {
        const AuditLog = getAuditLogModel(conn);
        await AuditLog.create({
          actor: auth.user.displayName,
          module: 'settings',
          action: 'snapshot_restore',
          targetCode: 'ROOT-SNAPSHOT',
          summary: `Restored workspace snapshot via merge-upsert (${results.length} collections, +${totals.willInsert} inserted, ${totals.willUpdate} updated, ${totals.skipped} skipped)`,
          severity: 'warning',
        });
      } catch {
        // Non-blocking audit log
      }
    }

    return NextResponse.json(
      {
        ok: true,
        mode,
        executedAt: new Date().toISOString(),
        checksumVerified,
        collections: results,
        totals,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'system.snapshot.restore_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
      mode,
    });
    return NextResponse.json(
      { error: 'Unable to process workspace snapshot' },
      { status: 500, headers: baseHeaders }
    );
  }
}

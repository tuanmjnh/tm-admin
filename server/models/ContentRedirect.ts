import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type RedirectStatusCode = 301 | 302 | 307 | 308;
export type RedirectMatchType = 'exact' | 'prefix';

export interface ContentRedirectDoc {
  fromPath: string;
  toPath: string;
  /** Legacy field aliases preserved for backward compatibility with nuxt4-cms */
  from?: string;
  to?: string;
  source?: string;
  target?: string;
  oldPath?: string;
  newPath?: string;
  statusCode: RedirectStatusCode;
  code?: number;
  matchType: RedirectMatchType;
  active: boolean;
  isActive?: boolean;
  hits: number;
  hitCount?: number;
  note: string;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SerializedContentRedirect {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: RedirectStatusCode;
  matchType: RedirectMatchType;
  active: boolean;
  hits: number;
  note: string;
  legacySource: boolean;
  updatedAt: string;
  createdAt: string;
}

/**
 * Normalizes a relative source path to always start with a single `/` and have no trailing slash
 * (except root `/`). Rejects protocol-relative `//` or control characters.
 */
export function normalizeRedirectFromPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  let path = trimmed;
  if (/^https?:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      path = `${parsed.pathname}${parsed.search}`;
    } catch {
      return '';
    }
  }
  path = path.replace(/^\/+/, '/');
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  if (path.length > 1 && path.endsWith('/')) {
    path = path.replace(/\/+$/, '');
  }
  return path;
}

/**
 * Normalizes a redirect destination path or safe http(s) URL.
 */
export function normalizeRedirectToPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  let path = trimmed.replace(/^\/+/, '/');
  if (!path.startsWith('/')) {
    path = `/${path}`;
  }
  if (path.length > 1 && path.endsWith('/')) {
    path = path.replace(/\/+$/, '');
  }
  return path;
}

const contentRedirectSchema = new Schema<ContentRedirectDoc>(
  {
    fromPath: { type: String, trim: true, index: true },
    toPath: { type: String, trim: true },
    from: { type: String, trim: true },
    to: { type: String, trim: true },
    source: { type: String, trim: true },
    target: { type: String, trim: true },
    statusCode: { type: Number, enum: [301, 302, 307, 308], default: 301 },
    matchType: { type: String, enum: ['exact', 'prefix'], default: 'exact' },
    active: { type: Boolean, default: true, index: true },
    hits: { type: Number, min: 0, default: 0 },
    note: { type: String, default: '', trim: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'content_redirects',
    strict: false,
  }
);

contentRedirectSchema.index({ active: 1, updatedAt: -1 });
contentRedirectSchema.index({ active: 1, matchType: 1, fromPath: 1 });
contentRedirectSchema.index({ fromPath: 1, matchType: 1, active: 1 });

export function getContentRedirectModel(conn: Connection): Model<ContentRedirectDoc> {
  return (
    (conn.models.ContentRedirect as Model<ContentRedirectDoc> | undefined) ??
    conn.model<ContentRedirectDoc>('ContentRedirect', contentRedirectSchema)
  );
}

function readFirstString(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = raw[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function resolveStatusCode(raw: Record<string, unknown>): RedirectStatusCode {
  const candidates = [raw.statusCode, raw.code, raw.httpStatus, raw.status];
  for (const c of candidates) {
    const num = Number(c);
    if (num === 301 || num === 302 || num === 307 || num === 308) {
      return num;
    }
  }
  return 301;
}

function resolveActive(raw: Record<string, unknown>): boolean {
  if (typeof raw.active === 'boolean') return raw.active;
  if (typeof raw.isActive === 'boolean') return raw.isActive;
  if (typeof raw.enabled === 'boolean') return raw.enabled;
  if (typeof raw.status === 'string') {
    const lower = raw.status.toLowerCase();
    if (lower === 'inactive' || lower === 'disabled' || lower === 'draft') return false;
  }
  return true;
}

function formatDate(d: unknown): string {
  if (!d) return '';
  const date = new Date(d as string | number | Date);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function serializeContentRedirect(
  rawDoc: Record<string, unknown> & { _id: { toString: () => string } }
): SerializedContentRedirect {
  const rawFrom = readFirstString(rawDoc, [
    'fromPath',
    'from',
    'source',
    'oldPath',
    'oldUrl',
    'sourcePath',
    'path',
  ]);
  const rawTo = readFirstString(rawDoc, [
    'toPath',
    'to',
    'target',
    'newPath',
    'newUrl',
    'targetPath',
    'destination',
  ]);

  const fromPath = normalizeRedirectFromPath(rawFrom);
  const toPath = normalizeRedirectToPath(rawTo);
  const statusCode = resolveStatusCode(rawDoc);
  const matchType: RedirectMatchType =
    rawDoc.matchType === 'prefix' || rawDoc.type === 'prefix' ? 'prefix' : 'exact';
  const active = resolveActive(rawDoc);
  const hitsRaw = Number(rawDoc.hits ?? rawDoc.hitCount ?? 0);
  const hits = Number.isFinite(hitsRaw) && hitsRaw >= 0 ? Math.floor(hitsRaw) : 0;
  const note = readFirstString(rawDoc, ['note', 'reason', 'description']);
  const legacySource = !rawDoc.fromPath && Boolean(rawFrom);

  return {
    id: rawDoc._id.toString(),
    fromPath,
    toPath,
    statusCode,
    matchType,
    active,
    hits,
    note,
    legacySource,
    updatedAt: formatDate(rawDoc.updatedAt ?? rawDoc.createdAt),
    createdAt: formatDate(rawDoc.createdAt ?? rawDoc.updatedAt),
  };
}

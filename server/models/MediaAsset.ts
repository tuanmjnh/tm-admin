import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { mapToRecord } from './Post';

export type MediaFolder =
  | 'products'
  | 'posts'
  | 'branding'
  | 'banners'
  | 'documents'
  | 'general';

export type MediaProvider = 'local' | 'link' | 'cloudinary' | 's3' | 'external';

export type MediaResourceType =
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'model3d'
  | 'other';

export type MediaAssetStatus =
  | 'uploading'
  | 'processing'
  | 'ready'
  | 'failed'
  | 'archived';

export interface MediaAssetAiMeta {
  sourceAssetId?: string;
  provider?: string;
  model?: string;
  promptSummary?: string;
  approvedAt?: Date | null;
  approvedBy?: string;
}

export interface MediaAssetDoc {
  name: string;
  url: string;
  provider: MediaProvider;
  storageKey: string;
  folder: MediaFolder;
  resourceType: MediaResourceType;
  mimeType: string;
  sizeKb: number;
  sizeBytes: number;
  extension: string;
  format: string;
  width: number;
  height: number;
  checksum: string;
  originHost: string;
  sourceNote: string;
  isFavorite: boolean;
  usageCount: number;
  lastUsedAt: Date | null;
  status: MediaAssetStatus;
  version: number;
  parentAssetId: string | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  deletedBy: string;
  aiMeta?: MediaAssetAiMeta;
  /** Internal storage provider metadata — NEVER exposed in public or default API serializers */
  providerMeta: Record<string, unknown>;
  alt: Map<string, string>;
  tags: string[];
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const mediaAiMetaSchema = new Schema<MediaAssetAiMeta>(
  {
    sourceAssetId: { type: String, default: '', trim: true },
    provider: { type: String, default: '', trim: true },
    model: { type: String, default: '', trim: true },
    promptSummary: { type: String, default: '', trim: true },
    approvedAt: { type: Date, default: null },
    approvedBy: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const mediaAssetSchema = new Schema<MediaAssetDoc>(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    provider: {
      type: String,
      enum: ['local', 'link', 'cloudinary', 's3', 'external'],
      default: 'link',
      index: true,
    },
    storageKey: { type: String, default: '', trim: true },
    folder: {
      type: String,
      enum: ['products', 'posts', 'branding', 'banners', 'documents', 'general'],
      default: 'general',
      index: true,
    },
    resourceType: {
      type: String,
      enum: ['image', 'video', 'audio', 'document', 'model3d', 'other'],
      default: 'image',
      index: true,
    },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeKb: { type: Number, default: 0, min: 0 },
    sizeBytes: { type: Number, default: 0, min: 0 },
    extension: { type: String, default: '', trim: true },
    format: { type: String, default: '', trim: true },
    width: { type: Number, default: 0, min: 0 },
    height: { type: Number, default: 0, min: 0 },
    checksum: { type: String, default: '', trim: true },
    originHost: { type: String, default: '', trim: true },
    sourceNote: { type: String, default: '', trim: true },
    isFavorite: { type: Boolean, default: false, index: true },
    usageCount: { type: Number, default: 0, min: 0 },
    lastUsedAt: { type: Date, default: () => new Date() },
    status: {
      type: String,
      enum: ['uploading', 'processing', 'ready', 'failed', 'archived'],
      default: 'ready',
      index: true,
    },
    version: { type: Number, default: 1, min: 1 },
    parentAssetId: { type: String, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '', trim: true },
    aiMeta: { type: mediaAiMetaSchema, default: undefined },
    providerMeta: { type: Schema.Types.Mixed, default: {} },
    alt: { type: Map, of: String, default: {} },
    tags: { type: [String], default: [] },
    uploadedBy: { type: String, default: 'Admin' },
  },
  {
    timestamps: true,
    collection: 'media_assets',
  }
);

mediaAssetSchema.index({ isFavorite: -1, createdAt: -1 });
mediaAssetSchema.index({ provider: 1, folder: 1, createdAt: -1 });
mediaAssetSchema.index({ folder: 1, createdAt: -1 });
mediaAssetSchema.index({ resourceType: 1, status: 1, createdAt: -1 });
mediaAssetSchema.index({ isDeleted: 1, status: 1 });
mediaAssetSchema.index({ url: 1 });
mediaAssetSchema.index({ checksum: 1 });
mediaAssetSchema.index({ storageKey: 1 });
mediaAssetSchema.index({ isFavorite: -1, updatedAt: -1 });

export function getMediaAssetModel(conn: Connection): Model<MediaAssetDoc> {
  return (
    (conn.models.MediaAsset as Model<MediaAssetDoc>) ||
    conn.model<MediaAssetDoc>('MediaAsset', mediaAssetSchema)
  );
}

function inferProviderFromUrl(url: string, explicit?: string): MediaProvider {
  if (
    explicit === 'local' ||
    explicit === 'link' ||
    explicit === 'cloudinary' ||
    explicit === 's3' ||
    explicit === 'external'
  ) {
    return explicit;
  }
  const lower = (url || '').toLowerCase();
  if (lower.startsWith('/api/media/file/') || lower.startsWith('/uploads/')) return 'local';
  if (lower.includes('res.cloudinary.com/')) return 'cloudinary';
  if (lower.includes('.r2.dev/') || lower.includes('.amazonaws.com/')) return 's3';
  return 'link';
}

function inferHost(url: string, explicit?: string): string {
  if (explicit && explicit.trim()) return explicit.trim();
  if (url.startsWith('/')) return 'local';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function inferExtension(url?: string, name?: string, explicit?: string): string {
  if (explicit && explicit.trim()) {
    return explicit.trim().toLowerCase().replace(/^\./, '');
  }
  const candidate = (url || name || '').split('?')[0].split('#')[0];
  const dot = candidate.lastIndexOf('.');
  if (dot >= 0 && dot < candidate.length - 1) {
    const ext = candidate.slice(dot + 1).toLowerCase();
    if (/^[a-z0-9]{2,8}$/.test(ext)) return ext;
  }
  return '';
}

function inferResourceType(
  mimeType?: string,
  explicit?: string,
  url?: string,
  name?: string
): MediaResourceType {
  if (
    explicit === 'image' ||
    explicit === 'video' ||
    explicit === 'audio' ||
    explicit === 'document' ||
    explicit === 'model3d' ||
    explicit === 'other'
  ) {
    return explicit;
  }
  const m = (mimeType || '').toLowerCase();
  if (
    m === 'model/gltf-binary' ||
    m === 'model/gltf+json' ||
    m === 'model/vnd.usdz+zip'
  ) {
    return 'model3d';
  }
  const ext = inferExtension(url, name);
  if (ext === 'glb' || ext === 'gltf' || ext === 'usdz') return 'model3d';
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'application/pdf' || m.includes('document') || m.includes('sheet')) return 'document';
  return 'other';
}

function normalizeStatus(raw?: string, isDeleted?: boolean): MediaAssetStatus {
  if (
    raw === 'uploading' ||
    raw === 'processing' ||
    raw === 'ready' ||
    raw === 'failed' ||
    raw === 'archived'
  ) {
    return raw;
  }
  return isDeleted ? 'archived' : 'ready';
}

function formatViDate(value?: Date | string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function serializeMediaAsset(
  doc: MediaAssetDoc & { _id: { toString: () => string } },
  options?: { usageRefCount?: number }
) {
  const createdAt = formatViDate(doc.createdAt) || formatViDate(new Date());
  const lastUsedAt = doc.lastUsedAt ? new Date(doc.lastUsedAt).toISOString() : null;
  const provider = inferProviderFromUrl(doc.url, doc.provider);
  const folder: MediaFolder =
    doc.folder === 'products' ||
    doc.folder === 'posts' ||
    doc.folder === 'branding' ||
    doc.folder === 'banners' ||
    doc.folder === 'documents' ||
    doc.folder === 'general'
      ? doc.folder
      : 'general';

  const extension = inferExtension(doc.url, doc.name, doc.extension);
  const format = (doc.format || extension || '').toLowerCase();
  const sizeKb = typeof doc.sizeKb === 'number' && doc.sizeKb >= 0 ? doc.sizeKb : 0;
  const sizeBytes =
    typeof doc.sizeBytes === 'number' && doc.sizeBytes > 0
      ? doc.sizeBytes
      : sizeKb > 0
        ? sizeKb * 1024
        : 0;
  const isDeleted = Boolean(doc.isDeleted);
  const status = normalizeStatus(doc.status, isDeleted);

  const aiMeta =
    doc.aiMeta && typeof doc.aiMeta === 'object'
      ? {
          ...(doc.aiMeta.sourceAssetId ? { sourceAssetId: String(doc.aiMeta.sourceAssetId) } : {}),
          ...(doc.aiMeta.provider ? { provider: String(doc.aiMeta.provider) } : {}),
          ...(doc.aiMeta.model ? { model: String(doc.aiMeta.model) } : {}),
          ...(doc.aiMeta.promptSummary ? { promptSummary: String(doc.aiMeta.promptSummary) } : {}),
          ...(doc.aiMeta.approvedAt
            ? { approvedAt: new Date(doc.aiMeta.approvedAt).toISOString() }
            : {}),
          ...(doc.aiMeta.approvedBy ? { approvedBy: String(doc.aiMeta.approvedBy) } : {}),
        }
      : undefined;

  // Note: `providerMeta` is intentionally omitted here per MEDIA_PRIVATE_FIELDS contract.
  return {
    id: doc._id.toString(),
    name: doc.name,
    url: doc.url,
    provider,
    storageKey: doc.storageKey ?? '',
    folder,
    resourceType: inferResourceType(doc.mimeType, doc.resourceType, doc.url, doc.name),
    mimeType: doc.mimeType ?? 'image/jpeg',
    sizeKb,
    sizeBytes,
    extension,
    format,
    width: doc.width ?? 0,
    height: doc.height ?? 0,
    checksum: doc.checksum ?? '',
    originHost: inferHost(doc.url, doc.originHost),
    sourceNote: doc.sourceNote ?? '',
    isFavorite: Boolean(doc.isFavorite),
    usageCount:
      typeof options?.usageRefCount === 'number'
        ? options.usageRefCount
        : typeof doc.usageCount === 'number'
          ? doc.usageCount
          : 0,
    usageRefCount:
      typeof options?.usageRefCount === 'number'
        ? options.usageRefCount
        : typeof doc.usageCount === 'number'
          ? doc.usageCount
          : 0,
    lastUsedAt,
    status,
    version: typeof doc.version === 'number' && doc.version >= 1 ? doc.version : 1,
    parentAssetId: doc.parentAssetId ?? null,
    isDeleted,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt).toISOString() : null,
    deletedBy: doc.deletedBy ?? '',
    ...(aiMeta && Object.keys(aiMeta).length > 0 ? { aiMeta } : {}),
    alt: mapToRecord(doc.alt),
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    uploadedBy: doc.uploadedBy ?? 'Admin',
    createdAt,
  };
}

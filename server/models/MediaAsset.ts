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

export type MediaResourceType = 'image' | 'video' | 'audio' | 'document' | 'other';

export interface MediaAssetDoc {
  name: string;
  url: string;
  provider: MediaProvider;
  storageKey: string;
  folder: MediaFolder;
  resourceType: MediaResourceType;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
  checksum: string;
  originHost: string;
  sourceNote: string;
  isFavorite: boolean;
  usageCount: number;
  lastUsedAt: Date | null;
  providerMeta: Record<string, unknown>;
  alt: Map<string, string>;
  tags: string[];
  uploadedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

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
      enum: ['image', 'video', 'audio', 'document', 'other'],
      default: 'image',
      index: true,
    },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeKb: { type: Number, default: 0, min: 0 },
    width: { type: Number, default: 0, min: 0 },
    height: { type: Number, default: 0, min: 0 },
    checksum: { type: String, default: '', trim: true },
    originHost: { type: String, default: '', trim: true },
    sourceNote: { type: String, default: '', trim: true },
    isFavorite: { type: Boolean, default: false, index: true },
    usageCount: { type: Number, default: 1, min: 0 },
    lastUsedAt: { type: Date, default: () => new Date() },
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

function inferResourceType(mimeType?: string, explicit?: string): MediaResourceType {
  if (
    explicit === 'image' ||
    explicit === 'video' ||
    explicit === 'audio' ||
    explicit === 'document' ||
    explicit === 'other'
  ) {
    return explicit;
  }
  const m = (mimeType || '').toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m === 'application/pdf' || m.includes('document') || m.includes('sheet')) return 'document';
  return 'other';
}

function formatViDate(value?: Date | string | null): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function serializeMediaAsset(
  doc: MediaAssetDoc & { _id: { toString: () => string } }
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

  return {
    id: doc._id.toString(),
    name: doc.name,
    url: doc.url,
    provider,
    storageKey: doc.storageKey ?? '',
    folder,
    resourceType: inferResourceType(doc.mimeType, doc.resourceType),
    mimeType: doc.mimeType ?? 'image/jpeg',
    sizeKb: doc.sizeKb ?? 0,
    width: doc.width ?? 0,
    height: doc.height ?? 0,
    checksum: doc.checksum ?? '',
    originHost: inferHost(doc.url, doc.originHost),
    sourceNote: doc.sourceNote ?? '',
    isFavorite: Boolean(doc.isFavorite),
    usageCount: typeof doc.usageCount === 'number' ? doc.usageCount : 1,
    lastUsedAt,
    providerMeta:
      doc.providerMeta && typeof doc.providerMeta === 'object' ? doc.providerMeta : {},
    alt: mapToRecord(doc.alt),
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    uploadedBy: doc.uploadedBy ?? 'Admin',
    createdAt,
  };
}

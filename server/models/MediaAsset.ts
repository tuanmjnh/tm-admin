import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { mapToRecord } from './Post';

export type MediaFolder = 'products' | 'posts' | 'branding' | 'general';

export interface MediaAssetDoc {
  name: string;
  url: string;
  folder: MediaFolder;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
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
    folder: {
      type: String,
      enum: ['products', 'posts', 'branding', 'general'],
      default: 'general',
      index: true,
    },
    mimeType: { type: String, default: 'image/jpeg' },
    sizeKb: { type: Number, default: 120, min: 0 },
    width: { type: Number, default: 1200, min: 0 },
    height: { type: Number, default: 800, min: 0 },
    alt: { type: Map, of: String, default: {} },
    tags: { type: [String], default: [] },
    uploadedBy: { type: String, default: 'Minh Tuấn' },
  },
  {
    timestamps: true,
    collection: 'media_assets',
  }
);

mediaAssetSchema.index({ folder: 1, createdAt: -1 });

export function getMediaAssetModel(conn: Connection): Model<MediaAssetDoc> {
  return (
    (conn.models.MediaAsset as Model<MediaAssetDoc>) ||
    conn.model<MediaAssetDoc>('MediaAsset', mediaAssetSchema)
  );
}

export function serializeMediaAsset(
  doc: MediaAssetDoc & { _id: { toString: () => string } }
) {
  const date = doc.createdAt ? new Date(doc.createdAt) : new Date();
  const createdAt = Number.isNaN(date.getTime())
    ? '25/11/2026'
    : `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  return {
    id: doc._id.toString(),
    name: doc.name,
    url: doc.url,
    folder: doc.folder,
    mimeType: doc.mimeType ?? 'image/jpeg',
    sizeKb: doc.sizeKb ?? 0,
    width: doc.width ?? 0,
    height: doc.height ?? 0,
    alt: mapToRecord(doc.alt),
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    uploadedBy: doc.uploadedBy ?? 'Minh Tuấn',
    createdAt,
  };
}

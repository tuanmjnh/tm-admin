import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type MediaAssetOwnerCollection =
  | 'products'
  | 'posts'
  | 'static_pages'
  | 'companies'
  | 'banners';

export type MediaAssetUsageRole =
  | 'primary'
  | 'gallery'
  | 'poster'
  | 'ar'
  | 'inline';

export interface MediaAssetUsageDoc {
  assetId: string;
  ownerCollection: MediaAssetOwnerCollection;
  ownerId: string;
  ownerLabel: string;
  fieldPath: string;
  role: MediaAssetUsageRole;
  createdAt: Date;
  updatedAt: Date;
}

const mediaAssetUsageSchema = new Schema<MediaAssetUsageDoc>(
  {
    assetId: { type: String, required: true, trim: true, index: true },
    ownerCollection: {
      type: String,
      required: true,
      enum: ['products', 'posts', 'static_pages', 'companies', 'banners'],
    },
    ownerId: { type: String, required: true, trim: true },
    ownerLabel: { type: String, default: '', trim: true },
    fieldPath: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['primary', 'gallery', 'poster', 'ar', 'inline'],
      default: 'primary',
    },
  },
  {
    timestamps: true,
    collection: 'media_asset_usages',
  }
);

mediaAssetUsageSchema.index(
  { assetId: 1, ownerCollection: 1, ownerId: 1, fieldPath: 1 },
  { unique: true }
);
mediaAssetUsageSchema.index({ ownerCollection: 1, ownerId: 1 });

export function getMediaAssetUsageModel(conn: Connection): Model<MediaAssetUsageDoc> {
  return (
    (conn.models.MediaAssetUsage as Model<MediaAssetUsageDoc>) ||
    conn.model<MediaAssetUsageDoc>('MediaAssetUsage', mediaAssetUsageSchema)
  );
}

export function serializeMediaAssetUsage(
  doc: MediaAssetUsageDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    assetId: doc.assetId,
    ownerCollection: doc.ownerCollection,
    ownerId: doc.ownerId,
    ownerLabel: doc.ownerLabel || doc.ownerId,
    fieldPath: doc.fieldPath,
    role: doc.role,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : undefined,
  };
}

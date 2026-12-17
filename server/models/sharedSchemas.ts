import 'server-only';
import { Schema } from 'mongoose';

export interface ProductModel3DEntry {
  url: string;
  format: 'glb' | 'gltf';
  posterUrl: string;
  usdzUrl?: string;
  assetId?: string;
  posterAssetId?: string;
  usdzAssetId?: string;
  autoRotate: boolean;
  cameraControls: boolean;
  autoPlayAnimation: boolean;
  fileSizeBytes?: number;
  checksum?: string;
}

/**
 * Shared sub-schema for GLB/GLTF + USDZ 3D attachments across Products, Posts, and StaticPages.
 */
export const sharedModel3DSchema = new Schema<ProductModel3DEntry>(
  {
    url: { type: String, required: true, trim: true },
    format: { type: String, enum: ['glb', 'gltf'], required: true },
    posterUrl: { type: String, required: true, trim: true },
    usdzUrl: { type: String, default: undefined, trim: true },
    assetId: { type: String, default: undefined, trim: true },
    posterAssetId: { type: String, default: undefined, trim: true },
    usdzAssetId: { type: String, default: undefined, trim: true },
    autoRotate: { type: Boolean, default: false },
    cameraControls: { type: Boolean, default: true },
    autoPlayAnimation: { type: Boolean, default: false },
    fileSizeBytes: { type: Number, min: 0, default: undefined },
    checksum: { type: String, default: undefined, trim: true },
  },
  { _id: false }
);

/**
 * Normalizes VND money values to non-negative integers (or signed integers when allowNegative=true).
 */
export function roundVnd(value: unknown, fallback = 0, allowNegative = false): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  return allowNegative ? rounded : Math.max(0, rounded);
}

import 'server-only';
import { isValidObjectId, type Connection } from 'mongoose';
import { getMediaAssetModel } from '@/server/models/MediaAsset';
import type { ProductModel3DEntry } from '@/server/models/Product';
import { validateExternalMediaUrl } from '@/server/media/storage';
import type { MediaUsageRefInput } from '@/server/media/usageService';

export interface ProductModel3DInput {
  url: string;
  format: 'glb' | 'gltf';
  posterUrl: string;
  usdzUrl?: string;
  assetId?: string;
  posterAssetId?: string;
  usdzAssetId?: string;
  autoRotate?: boolean;
  cameraControls?: boolean;
  autoPlayAnimation?: boolean;
  fileSizeBytes?: number;
  checksum?: string;
}

export async function validateAndPrepareProductModel3D(
  conn: Connection,
  input: ProductModel3DInput
): Promise<{ ok: true; model3d: ProductModel3DEntry } | { ok: false; error: string }> {
  const validModelUrl = validateExternalMediaUrl(input.url);
  if (!validModelUrl) {
    return { ok: false, error: 'URL tệp mô hình 3D không hợp lệ hoặc bị chặn bảo mật' };
  }

  const validPosterUrl = validateExternalMediaUrl(input.posterUrl);
  if (!validPosterUrl) {
    return {
      ok: false,
      error: 'Ảnh Poster đại diện (fallback) bắt buộc và phải là URL hợp lệ',
    };
  }

  let cleanUsdzUrl: string | undefined;
  if (input.usdzUrl && input.usdzUrl.trim()) {
    const validUsdz = validateExternalMediaUrl(input.usdzUrl);
    if (!validUsdz) {
      return { ok: false, error: 'URL tệp USDZ (Apple AR) không hợp lệ hoặc bị chặn bảo mật' };
    }
    cleanUsdzUrl = validUsdz.url;
  }

  const MediaAsset = getMediaAssetModel(conn);
  let fileSizeBytes = input.fileSizeBytes;
  let checksum = input.checksum;

  const verifyAssetRef = async (
    rawId: string | undefined,
    expectedType: 'model3d' | 'image',
    label: string
  ): Promise<{ ok: true; sizeBytes?: number; checksum?: string } | { ok: false; error: string }> => {
    const trimmed = (rawId || '').trim();
    if (!trimmed) return { ok: true };
    if (!isValidObjectId(trimmed)) {
      return { ok: false, error: `ID tài nguyên ${label} không hợp lệ` };
    }
    const asset = await MediaAsset.findById(trimmed, {
      resourceType: 1,
      status: 1,
      isDeleted: 1,
      sizeBytes: 1,
      sizeKb: 1,
      checksum: 1,
    }).lean();
    if (!asset) {
      return { ok: false, error: `Không tìm thấy tài nguyên ${label} trong Trung tâm Media` };
    }
    if (asset.isDeleted || asset.status === 'archived' || asset.status === 'failed') {
      return {
        ok: false,
        error: `Tài nguyên ${label} đã bị lưu trữ hoặc lỗi, không thể gắn vào sản phẩm`,
      };
    }
    if (expectedType === 'model3d' && asset.resourceType !== 'model3d') {
      return { ok: false, error: `Tài nguyên ${label} phải là tệp mô hình 3D (GLB/GLTF/USDZ)` };
    }
    if (expectedType === 'image' && asset.resourceType !== 'image') {
      return { ok: false, error: `Tài nguyên ${label} phải là hình ảnh hợp lệ` };
    }
    return {
      ok: true,
      sizeBytes:
        typeof asset.sizeBytes === 'number' && asset.sizeBytes > 0
          ? asset.sizeBytes
          : typeof asset.sizeKb === 'number' && asset.sizeKb > 0
            ? asset.sizeKb * 1024
            : undefined,
      checksum: typeof asset.checksum === 'string' && asset.checksum ? asset.checksum : undefined,
    };
  };

  const [mainCheck, posterCheck, usdzCheck] = await Promise.all([
    verifyAssetRef(input.assetId, 'model3d', 'Mô hình 3D'),
    verifyAssetRef(input.posterAssetId, 'image', 'Ảnh Poster 3D'),
    verifyAssetRef(input.usdzAssetId, 'model3d', 'Tệp USDZ'),
  ]);

  if (!mainCheck.ok) return mainCheck;
  if (!posterCheck.ok) return posterCheck;
  if (!usdzCheck.ok) return usdzCheck;

  if (fileSizeBytes === undefined && mainCheck.sizeBytes !== undefined) {
    fileSizeBytes = mainCheck.sizeBytes;
  }
  if (!checksum && mainCheck.checksum) {
    checksum = mainCheck.checksum;
  }

  return {
    ok: true,
    model3d: {
      url: validModelUrl.url,
      format: input.format,
      posterUrl: validPosterUrl.url,
      ...(cleanUsdzUrl ? { usdzUrl: cleanUsdzUrl } : {}),
      ...(input.assetId?.trim() ? { assetId: input.assetId.trim() } : {}),
      ...(input.posterAssetId?.trim() ? { posterAssetId: input.posterAssetId.trim() } : {}),
      ...(input.usdzAssetId?.trim() ? { usdzAssetId: input.usdzAssetId.trim() } : {}),
      autoRotate: Boolean(input.autoRotate),
      cameraControls: input.cameraControls !== false,
      autoPlayAnimation: Boolean(input.autoPlayAnimation),
      ...(fileSizeBytes !== undefined ? { fileSizeBytes } : {}),
      ...(checksum ? { checksum } : {}),
    },
  };
}

export function collectProductMediaRefs(product: {
  thumbnail?: string;
  gallery?: string[];
  variants?: Array<{ thumbnail?: string }>;
  model3d?: ProductModel3DEntry | null;
}): MediaUsageRefInput[] {
  const refs: MediaUsageRefInput[] = [];
  if (product.thumbnail) {
    refs.push({ url: product.thumbnail, fieldPath: 'thumbnail', role: 'primary' });
  }
  if (Array.isArray(product.gallery)) {
    product.gallery.forEach((url, idx) => {
      if (url) refs.push({ url, fieldPath: `gallery.${idx}`, role: 'gallery' });
    });
  }
  if (Array.isArray(product.variants)) {
    product.variants.forEach((v, idx) => {
      if (v.thumbnail) {
        refs.push({ url: v.thumbnail, fieldPath: `variants.${idx}.thumbnail`, role: 'gallery' });
      }
    });
  }
  if (product.model3d) {
    refs.push({
      assetId: product.model3d.assetId,
      url: product.model3d.url,
      fieldPath: 'model3d.url',
      role: 'primary',
    });
    refs.push({
      assetId: product.model3d.posterAssetId,
      url: product.model3d.posterUrl,
      fieldPath: 'model3d.posterUrl',
      role: 'poster',
    });
    if (product.model3d.usdzUrl) {
      refs.push({
        assetId: product.model3d.usdzAssetId,
        url: product.model3d.usdzUrl,
        fieldPath: 'model3d.usdzUrl',
        role: 'ar',
      });
    }
  }
  return refs;
}

import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
} from '@/server/models/MediaAsset';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  deleteFromCloudinary,
  deleteFromS3,
  deleteLocalUpload,
  listCloudinaryResources,
  listLocalUploads,
  listS3Objects,
  type RemoteStorageObject,
  type RemoteStoragePage,
} from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type BrowseProvider = 'local' | 'cloudinary' | 's3';

function parseProvider(raw: string | null): BrowseProvider | null {
  if (raw === 'local' || raw === 'cloudinary' || raw === 's3') return raw;
  return null;
}

function clampLimit(raw: string | null): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 20;
  return Math.min(Math.max(Math.floor(parsed), 1), 60);
}

function parseCursor(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512 || /[\r\n\0]/.test(trimmed)) return undefined;
  return trimmed;
}

async function listProviderPage(
  provider: BrowseProvider,
  options: { cursor?: string; limit: number; query?: string }
): Promise<RemoteStoragePage> {
  if (provider === 'local') {
    return listLocalUploads({
      cursor: options.cursor,
      limit: options.limit,
      query: options.query,
    });
  }
  if (provider === 's3') {
    return listS3Objects({
      cursor: options.cursor,
      limit: options.limit,
      prefix: options.query,
    });
  }
  const cloud = await listCloudinaryResources({
    cursor: options.cursor,
    maxResults: options.limit,
    folderPrefix: options.query,
  });
  const objects: RemoteStorageObject[] = cloud.resources.map((resource) => ({
    provider: 'cloudinary',
    key: resource.publicId,
    url: resource.url,
    name: resource.name,
    folder: resource.folder,
    resourceType: resource.resourceType,
    mimeType: resource.mimeType,
    sizeKb: resource.sizeKb,
    width: resource.width,
    height: resource.height,
    originHost: 'res.cloudinary.com',
    createdAt: resource.createdAt,
  }));
  return {
    objects,
    nextCursor: cloud.nextCursor,
    hasMore: Boolean(cloud.nextCursor),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const provider = parseProvider(req.nextUrl.searchParams.get('provider'));
  if (!provider) {
    return NextResponse.json(
      { error: 'Unsupported storage provider' },
      { status: 400, headers: baseHeaders }
    );
  }

  const cursor = parseCursor(req.nextUrl.searchParams.get('cursor'));
  const query = req.nextUrl.searchParams.get('q')?.trim() || undefined;
  const limit = clampLimit(req.nextUrl.searchParams.get('limit'));

  let page: RemoteStoragePage;
  try {
    page = await listProviderPage(provider, { cursor, limit, query });
  } catch (err) {
    logServerEvent('error', 'media.browse_failed', requestId, {
      provider,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to browse storage provider' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  const byKey = new Map<string, ReturnType<typeof serializeMediaAsset>>();
  const byUrl = new Map<string, ReturnType<typeof serializeMediaAsset>>();

  if (conn && page.objects.length > 0) {
    try {
      const MediaAsset = getMediaAssetModel(conn);
      const docs = await MediaAsset.find({
        isDeleted: { $ne: true },
        $or: [
          { storageKey: { $in: page.objects.map((object) => object.key) } },
          { url: { $in: page.objects.map((object) => object.url) } },
        ],
      }).lean();
      for (const doc of docs) {
        const serialized = serializeMediaAsset(
          doc as unknown as MediaAssetDoc & { _id: { toString: () => string } }
        );
        if (serialized.storageKey) byKey.set(serialized.storageKey, serialized);
        if (serialized.url) byUrl.set(serialized.url, serialized);
      }
    } catch {
      // Library metadata is optional — remote listing still works without it
    }
  }

  const items = page.objects.map((object) => {
    const linked = byKey.get(object.key) ?? byUrl.get(object.url);
    return {
      id: linked?.id ?? `${object.provider}:${object.key}`,
      libraryId: linked?.id,
      name: linked?.name || object.name,
      url: object.url,
      provider: object.provider,
      storageKey: object.key,
      folder: linked?.folder ?? object.folder,
      resourceType: linked?.resourceType ?? object.resourceType,
      mimeType: linked?.mimeType ?? object.mimeType,
      sizeKb: linked?.sizeKb ?? object.sizeKb,
      sizeBytes: linked?.sizeBytes ?? object.sizeKb * 1024,
      extension: linked?.extension ?? '',
      format: linked?.format ?? '',
      width: linked?.width ?? object.width,
      height: linked?.height ?? object.height,
      checksum: linked?.checksum ?? '',
      originHost: linked?.originHost ?? object.originHost,
      sourceNote: linked?.sourceNote ?? '',
      isFavorite: linked?.isFavorite ?? false,
      usageCount: linked?.usageCount ?? 0,
      usageRefCount: linked?.usageRefCount ?? 0,
      lastUsedAt: linked?.lastUsedAt ?? null,
      status: linked?.status ?? 'ready',
      version: linked?.version ?? 1,
      parentAssetId: linked?.parentAssetId ?? null,
      isDeleted: false,
      deletedAt: null,
      deletedBy: '',
      alt: linked?.alt ?? {},
      tags: linked?.tags ?? [],
      uploadedBy: linked?.uploadedBy ?? object.provider,
      createdAt: linked?.createdAt || object.createdAt || new Date().toISOString(),
    };
  });

  return NextResponse.json(
    {
      connected: Boolean(conn),
      provider,
      items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
    },
    { headers: baseHeaders }
  );
}

export async function DELETE(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const provider = parseProvider(req.nextUrl.searchParams.get('provider'));
  const key = (req.nextUrl.searchParams.get('key') || '').trim();
  if (!provider || !key || key.length > 1024 || /[\r\n\0]/.test(key)) {
    return NextResponse.json(
      { error: 'Invalid storage provider or object key' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const deleted =
      provider === 'local'
        ? await deleteLocalUpload(key)
        : provider === 's3'
          ? await deleteFromS3(key)
          : await deleteFromCloudinary(key, 'image');

    if (!deleted) {
      return NextResponse.json(
        { error: 'Unable to delete the remote object' },
        { status: 400, headers: baseHeaders }
      );
    }

    const conn = await getMongoConnection();
    if (conn) {
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'Xoá tệp trên kho lưu trữ',
        summary: `${provider}:${key}`,
        targetCode: provider,
        severity: 'warning',
        requestId,
      });
    }

    return NextResponse.json({ ok: true, provider, key }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'media.browse_delete_failed', requestId, {
      provider,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to delete the remote object' },
      { status: 500, headers: baseHeaders }
    );
  }
}

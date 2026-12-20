import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
  type MediaProvider,
} from '@/server/models/MediaAsset';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
} from '@/server/api/listQuery';
import { bulkMediaLinksSchema, createMediaSchema } from '@/server/validation/schemas';
import {
  getMediaProvidersStatus,
  normalizeMediaFolder,
  saveLocalUpload,
  uploadToCloudinary,
  uploadToS3,
  validateExternalMediaUrl,
} from '@/server/media/storage';
import { getUsageCountsByAssetIds } from '@/server/media/usageService';
import { getMediaAssetUsageModel } from '@/server/models/MediaAssetUsage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseTagsCsv(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().slice(0, 40))
    .filter(Boolean)
    .slice(0, 25);
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 100,
    maxLimit: 2000,
    defaultSort: { isFavorite: -1, createdAt: -1, _id: -1 },
    sortMap: {
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
      sizeKb: 'sizeKb',
      name: 'name',
      favorite: { isFavorite: -1, createdAt: -1, _id: -1 },
    },
  });
  // Stable tie-breaker so page-based infinite scroll never repeats or skips rows.
  if (query.sort._id === undefined) query.sort._id = -1;

  const providers = await getMediaProvidersStatus();
  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        total: 0,
        filteredTotal: 0,
        page: query.page,
        limit: query.limit,
        totalPages: 0,
        hasMore: false,
        stats: { total: 0, totalSizeKb: 0, byProvider: {}, byFolder: {} },
        providers,
      },
      { status: 200, headers: baseHeaders }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const providerParam = (searchParams.get('provider') || '').trim();
    const folderParam = (searchParams.get('folder') || '').trim();
    const resourceTypeParam = (searchParams.get('resourceType') || '').trim();
    const statusParam = (searchParams.get('status') || '').trim();
    const usageParam = (searchParams.get('usage') || '').trim();
    const includeArchived = searchParams.get('includeArchived') === 'true';
    const favoriteParam = searchParams.get('favorite');

    const filter: Record<string, unknown> = {};
    if (
      providerParam === 'local' ||
      providerParam === 'link' ||
      providerParam === 'cloudinary' ||
      providerParam === 's3' ||
      providerParam === 'external'
    ) {
      filter.provider = providerParam;
    }
    if (
      folderParam === 'products' ||
      folderParam === 'posts' ||
      folderParam === 'branding' ||
      folderParam === 'banners' ||
      folderParam === 'documents' ||
      folderParam === 'general'
    ) {
      filter.folder = folderParam;
    }
    if (
      resourceTypeParam === 'image' ||
      resourceTypeParam === 'video' ||
      resourceTypeParam === 'audio' ||
      resourceTypeParam === 'document' ||
      resourceTypeParam === 'model3d' ||
      resourceTypeParam === 'other'
    ) {
      filter.resourceType = resourceTypeParam;
    }
    if (
      statusParam === 'uploading' ||
      statusParam === 'processing' ||
      statusParam === 'ready' ||
      statusParam === 'failed' ||
      statusParam === 'archived'
    ) {
      filter.status = statusParam;
    } else if (!includeArchived) {
      filter.isDeleted = { $ne: true };
      filter.status = { $ne: 'archived' };
    }
    if (favoriteParam === 'true') {
      filter.isFavorite = true;
    }
    if (usageParam === 'used' || usageParam === 'orphan') {
      const Usage = getMediaAssetUsageModel(conn);
      const usedAssetIds = await Usage.distinct('assetId');
      if (usageParam === 'used') {
        filter._id = { $in: usedAssetIds };
      } else {
        filter._id = { $nin: usedAssetIds };
      }
    }
    applySearchFilter(filter, query.q, ['name', 'url', 'originHost', 'sourceNote', 'tags']);

    const MediaAsset = getMediaAssetModel(conn);
    const activeSummaryFilter = includeArchived
      ? {}
      : { isDeleted: { $ne: true }, status: { $ne: 'archived' as const } };
    const [docs, filteredTotal, allSummary] = await Promise.all([
      MediaAsset.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      MediaAsset.countDocuments(filter),
      MediaAsset.find(activeSummaryFilter, {
        provider: 1,
        folder: 1,
        resourceType: 1,
        mimeType: 1,
        name: 1,
        sizeKb: 1,
        url: 1,
      }).lean(),
    ]);

    const docIds = docs.map((d) => d._id.toString());
    const usageCountMap = await getUsageCountsByAssetIds(conn, docIds);

    const byProvider: Record<string, number> = {
      local: 0,
      link: 0,
      cloudinary: 0,
      s3: 0,
      external: 0,
    };
    const byFolder: Record<string, number> = {
      products: 0,
      posts: 0,
      branding: 0,
      banners: 0,
      documents: 0,
      general: 0,
    };
    const byResourceType: Record<string, number> = {
      image: 0,
      model3d: 0,
      video: 0,
      audio: 0,
      document: 0,
      other: 0,
    };
    let totalSizeKb = 0;

    for (const row of allSummary) {
      const serialized = serializeMediaAsset(
        row as unknown as MediaAssetDoc & { _id: { toString: () => string } }
      );
      byProvider[serialized.provider] = (byProvider[serialized.provider] || 0) + 1;
      byFolder[serialized.folder] = (byFolder[serialized.folder] || 0) + 1;
      byResourceType[serialized.resourceType] = (byResourceType[serialized.resourceType] || 0) + 1;
      totalSizeKb += serialized.sizeKb;
    }

    const pagination = buildPaginationMeta(filteredTotal, query.page, query.limit);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeMediaAsset(
            d as unknown as MediaAssetDoc & { _id: { toString: () => string } },
            { usageRefCount: usageCountMap.get(d._id.toString()) ?? 0 }
          )
        ),
        total: allSummary.length,
        filteredTotal: pagination.total,
        page: pagination.page,
        limit: pagination.limit,
        totalPages: pagination.totalPages,
        hasMore: pagination.hasMore,
        stats: {
          total: allSummary.length,
          totalSizeKb,
          byProvider,
          byFolder,
          byResourceType,
        },
        providers,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.get_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load media library' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  const contentType = (req.headers.get('content-type') || '').toLowerCase();
  const actorName = auth.user.displayName || auth.user.email || 'Admin';
  const MediaAsset = getMediaAssetModel(conn);

  // 1) MULTIPART FILE UPLOAD (Local Storage / Cloudinary / S3-R2)
  if (contentType.includes('multipart/form-data')) {
    try {
      const formData = await req.formData();
      const rawProvider = String(formData.get('provider') || 'local').trim().toLowerCase();
      const targetProvider: MediaProvider =
        rawProvider === 'cloudinary' || rawProvider === 's3' ? rawProvider : 'local';
      const folder = normalizeMediaFolder(String(formData.get('folder') || 'general'));
      const tags = parseTagsCsv(String(formData.get('tags') || ''));
      const sourceNote = String(formData.get('sourceNote') || '').trim().slice(0, 300);
      const altVi = String(formData.get('altVi') || '').trim().slice(0, 240);
      const altEn = String(formData.get('altEn') || '').trim().slice(0, 240);
      const customName = String(formData.get('name') || '').trim().slice(0, 180);

      const fileEntries = [
        ...formData.getAll('files'),
        ...formData.getAll('file'),
      ].filter((v): v is File => v instanceof File && v.size > 0);

      if (fileEntries.length === 0) {
        return NextResponse.json(
          { error: 'Vui lòng chọn ít nhất một tệp để tải lên' },
          { status: 400, headers: baseHeaders }
        );
      }
      if (fileEntries.length > 10) {
        return NextResponse.json(
          { error: 'Chỉ hỗ trợ tải lên tối đa 10 tệp mỗi lần' },
          { status: 400, headers: baseHeaders }
        );
      }

      const createdItems: ReturnType<typeof serializeMediaAsset>[] = [];
      const errors: Array<{ file: string; error: string }> = [];

      for (const file of fileEntries) {
        try {
          const arrayBuffer = await file.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const originalName =
            fileEntries.length === 1 && customName ? customName : file.name || 'upload';

          const stored =
            targetProvider === 'cloudinary'
              ? await uploadToCloudinary({
                  buffer,
                  originalName,
                  declaredMime: file.type,
                  folder,
                })
              : targetProvider === 's3'
                ? await uploadToS3({
                    buffer,
                    originalName,
                    declaredMime: file.type,
                    folder,
                  })
                : await saveLocalUpload({
                    buffer,
                    originalName,
                    declaredMime: file.type,
                    folder,
                  });

          const altRecord: Record<string, string> = {};
          if (altVi) altRecord.vi = altVi;
          if (altEn) altRecord.en = altEn;

          const created = await MediaAsset.create({
            name: stored.name,
            url: stored.url,
            provider: stored.provider,
            storageKey: stored.storageKey,
            folder: stored.folder,
            resourceType: stored.resourceType,
            mimeType: stored.mimeType,
            sizeKb: stored.sizeKb,
            sizeBytes: stored.sizeBytes,
            extension: stored.extension,
            format: stored.format,
            width: stored.width,
            height: stored.height,
            checksum: stored.checksum,
            originHost: stored.originHost,
            sourceNote,
            isFavorite: false,
            usageCount: 0,
            lastUsedAt: new Date(),
            status: 'ready',
            version: 1,
            parentAssetId: null,
            isDeleted: false,
            providerMeta: stored.providerMeta,
            alt: altRecord,
            tags,
            uploadedBy: actorName,
          });

          createdItems.push(
            serializeMediaAsset(
              created.toObject() as unknown as MediaAssetDoc & { _id: { toString: () => string } }
            )
          );
        } catch (fileErr) {
          errors.push({
            file: file.name || 'file',
            error: fileErr instanceof Error ? fileErr.message : 'Upload failed',
          });
        }
      }

      if (createdItems.length === 0) {
        return NextResponse.json(
          {
            error: errors[0]?.error || 'Không thể tải tệp lên',
            errors,
          },
          { status: 400, headers: baseHeaders }
        );
      }

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'Tải lên media',
        summary: `${createdItems.length} tệp (${targetProvider}/${folder})`,
        targetCode: createdItems[0]?.id ?? targetProvider,
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          item: createdItems[0],
          items: createdItems,
          createdCount: createdItems.length,
          errors,
        },
        { status: 201, headers: baseHeaders }
      );
    } catch (err) {
      logServerEvent('error', 'media.upload_failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Không thể xử lý tệp tải lên' },
        { status: 500, headers: baseHeaders }
      );
    }
  }

  // 2) JSON PAYLOAD — SINGLE OR BULK LINK HISTORY
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  // 2a) Bulk link history import ({ urls: string[], folder, tags, sourceNote })
  if (body && typeof body === 'object' && Array.isArray((body as Record<string, unknown>).urls)) {
    const bulkParsed = bulkMediaLinksSchema.safeParse(body);
    if (!bulkParsed.success) {
      return NextResponse.json(
        { error: 'Danh sách URL không hợp lệ (tối đa 30 link mỗi lần)' },
        { status: 400, headers: baseHeaders }
      );
    }

    try {
      const savedItems: ReturnType<typeof serializeMediaAsset>[] = [];
      let createdCount = 0;
      let deduplicatedCount = 0;
      const rejected: string[] = [];

      const uniqueUrls = Array.from(new Set(bulkParsed.data.urls.map((u) => u.trim())));
      for (const rawUrl of uniqueUrls) {
        const validated = validateExternalMediaUrl(rawUrl);
        if (!validated) {
          rejected.push(rawUrl);
          continue;
        }

        const existing = await MediaAsset.findOneAndUpdate(
          { url: validated.url },
          {
            $inc: { usageCount: 1 },
            $set: { lastUsedAt: new Date() },
            ...(bulkParsed.data.tags.length > 0
              ? { $addToSet: { tags: { $each: bulkParsed.data.tags } } }
              : {}),
          },
          { new: true }
        ).lean();

        if (existing) {
          deduplicatedCount++;
          savedItems.push(
            serializeMediaAsset(
              existing as unknown as MediaAssetDoc & { _id: { toString: () => string } }
            )
          );
          continue;
        }

        const created = await MediaAsset.create({
          name: validated.inferredName,
          url: validated.url,
          provider: validated.provider,
          storageKey: '',
          folder: bulkParsed.data.folder,
          resourceType: validated.resourceType,
          mimeType: validated.inferredMime,
          sizeKb: 0,
          width: 0,
          height: 0,
          originHost: validated.originHost,
          sourceNote: bulkParsed.data.sourceNote,
          isFavorite: false,
          usageCount: 1,
          lastUsedAt: new Date(),
          alt: {},
          tags: bulkParsed.data.tags,
          uploadedBy: actorName,
        });
        createdCount++;
        savedItems.push(
          serializeMediaAsset(
            created.toObject() as unknown as MediaAssetDoc & { _id: { toString: () => string } }
          )
        );
      }

      if (savedItems.length === 0) {
        return NextResponse.json(
          { error: 'Không có URL hợp lệ để lưu (URL nội bộ/private bị chặn để bảo mật)', rejected },
          { status: 400, headers: baseHeaders }
        );
      }

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'Nhập liên kết media hàng loạt',
        summary: `${createdCount} mới / ${deduplicatedCount} trùng`,
        targetCode: savedItems[0]?.id ?? 'media-bulk',
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          items: savedItems,
          item: savedItems[0],
          createdCount,
          deduplicatedCount,
          rejected,
        },
        { status: 201, headers: baseHeaders }
      );
    } catch (err) {
      logServerEvent('error', 'media.bulk_links_failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: 'Unable to save link history' },
        { status: 500, headers: baseHeaders }
      );
    }
  }

  // 2b) Single link history entry
  const parsed = createMediaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid media asset payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const validated = validateExternalMediaUrl(parsed.data.url);
  if (!validated) {
    return NextResponse.json(
      { error: 'URL không hợp lệ hoặc thuộc địa chỉ mạng nội bộ không được phép' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    // Deduplicate existing link in Link History (bump usageCount + lastUsedAt)
    const existing = await MediaAsset.findOneAndUpdate(
      { url: validated.url },
      {
        $inc: { usageCount: 1 },
        $set: {
          lastUsedAt: new Date(),
          ...(parsed.data.name ? { name: parsed.data.name } : {}),
          ...(parsed.data.sourceNote ? { sourceNote: parsed.data.sourceNote } : {}),
        },
      },
      { new: true }
    ).lean();

    if (existing) {
      return NextResponse.json(
        {
          connected: true,
          deduplicated: true,
          item: serializeMediaAsset(
            existing as unknown as MediaAssetDoc & { _id: { toString: () => string } }
          ),
        },
        { status: 200, headers: baseHeaders }
      );
    }

    const created = await MediaAsset.create({
      name: parsed.data.name || validated.inferredName,
      url: validated.url,
      provider: parsed.data.provider ?? validated.provider,
      storageKey: '',
      folder: parsed.data.folder,
      resourceType: parsed.data.resourceType ?? validated.resourceType,
      mimeType: parsed.data.mimeType ?? validated.inferredMime,
      sizeKb: parsed.data.sizeKb,
      width: parsed.data.width,
      height: parsed.data.height,
      originHost: validated.originHost,
      sourceNote: parsed.data.sourceNote,
      isFavorite: parsed.data.isFavorite,
      usageCount: 1,
      lastUsedAt: new Date(),
      alt: parsed.data.alt,
      tags: parsed.data.tags,
      uploadedBy: parsed.data.uploadedBy || actorName,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Thêm tài nguyên media',
      summary: `${created.name} (${created.provider})`,
      targetCode: created._id.toString(),
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        deduplicated: false,
        item: serializeMediaAsset(
          created.toObject() as unknown as MediaAssetDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.post_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to save media asset' },
      { status: 500, headers: baseHeaders }
    );
  }
}

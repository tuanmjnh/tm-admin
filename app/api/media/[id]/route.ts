import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
} from '@/server/models/MediaAsset';
import { getMediaAssetUsageModel } from '@/server/models/MediaAssetUsage';
import { getAssetUsages } from '@/server/media/usageService';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateMediaSchema } from '@/server/validation/schemas';
import {
  deleteFromCloudinary,
  deleteFromS3,
  deleteLocalUpload,
  validateExternalMediaUrl,
} from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const [doc, usageInfo] = await Promise.all([
      MediaAsset.findById(id).lean(),
      getAssetUsages(conn, id),
    ]);

    if (!doc) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      {
        connected: true,
        item: serializeMediaAsset(
          doc as unknown as MediaAssetDoc & { _id: { toString: () => string } },
          { usageRefCount: usageInfo.count }
        ),
        usageCount: usageInfo.count,
        usages: usageInfo.usages,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.get_one_failed', requestId, {
      assetId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load media asset details' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateMediaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid media update payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const { trackUsage, url: nextUrl, ...restFields } = parsed.data;
  const setPayload: Record<string, unknown> = { ...restFields };

  if (nextUrl !== undefined) {
    const validated = validateExternalMediaUrl(nextUrl);
    if (!validated) {
      return NextResponse.json(
        { error: 'URL không hợp lệ hoặc thuộc địa chỉ mạng nội bộ không được phép' },
        { status: 400, headers: baseHeaders }
      );
    }
    setPayload.url = validated.url;
    setPayload.originHost = validated.originHost;
  }

  // Synchronize soft-archive flags
  if (setPayload.status === 'archived' || setPayload.isDeleted === true) {
    setPayload.status = 'archived';
    setPayload.isDeleted = true;
    setPayload.deletedAt = new Date();
    setPayload.deletedBy = auth.user.displayName || auth.user.email || 'Admin';
  } else if (setPayload.status === 'ready' && setPayload.isDeleted === false) {
    setPayload.deletedAt = null;
    setPayload.deletedBy = '';
  }

  const updateOps: Record<string, unknown> = {};
  if (Object.keys(setPayload).length > 0) {
    updateOps.$set = setPayload;
  }
  if (trackUsage) {
    updateOps.$inc = { usageCount: 1 };
    updateOps.$set = { ...(updateOps.$set as Record<string, unknown>), lastUsedAt: new Date() };
  }

  if (Object.keys(updateOps).length === 0) {
    return NextResponse.json(
      { error: 'No fields to update' },
      { status: 400, headers: baseHeaders }
    );
  }

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const updated = await MediaAsset.findByIdAndUpdate(id, updateOps, {
      new: true,
      runValidators: true,
    }).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    const usageInfo = await getAssetUsages(conn, id);

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Cập nhật media',
      summary: `${updated.name ?? id}`,
      targetCode: id,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeMediaAsset(
          updated as unknown as MediaAssetDoc & { _id: { toString: () => string } },
          { usageRefCount: usageInfo.count }
        ),
        usages: usageInfo.usages,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.update_failed', requestId, {
      assetId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update media asset' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json({ error: 'Invalid asset ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  const deleteRemote = req.nextUrl.searchParams.get('deleteRemote') === 'true';
  const archiveOnly = req.nextUrl.searchParams.get('archive') === 'true';

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const existing = await MediaAsset.findById(id).lean();
    if (!existing) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    // Soft-archive path (non-destructive)
    if (archiveOnly) {
      const actor = auth.user.displayName || auth.user.email || 'Admin';
      const archived = await MediaAsset.findByIdAndUpdate(
        id,
        {
          $set: {
            status: 'archived',
            isDeleted: true,
            deletedAt: new Date(),
            deletedBy: actor,
          },
        },
        { new: true }
      ).lean();

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'Lưu trữ media',
        summary: `${existing.name ?? id} (${existing.provider})`,
        targetCode: id,
        severity: 'warning',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          archived: true,
          item: archived
            ? serializeMediaAsset(
                archived as unknown as MediaAssetDoc & { _id: { toString: () => string } }
              )
            : null,
        },
        { headers: baseHeaders }
      );
    }

    // Block hard-delete whenever asset is referenced in media_asset_usages
    const usageInfo = await getAssetUsages(conn, id);
    if (usageInfo.count > 0) {
      return NextResponse.json(
        {
          error: `Tài nguyên đang được sử dụng ở ${usageInfo.count} vị trí. Hãy gỡ liên kết trước hoặc chuyển sang Lưu trữ.`,
          inUse: true,
          usageCount: usageInfo.count,
          usages: usageInfo.usages,
        },
        { status: 409, headers: baseHeaders }
      );
    }

    const deleted = await MediaAsset.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    const Usage = getMediaAssetUsageModel(conn);
    await Usage.deleteMany({ assetId: id });

    let fileDeleted = false;
    const storageKey = typeof deleted.storageKey === 'string' ? deleted.storageKey : '';

    if (deleted.provider === 'local' && storageKey) {
      const otherRef = await MediaAsset.countDocuments({ storageKey });
      if (otherRef === 0) {
        fileDeleted = await deleteLocalUpload(storageKey);
      }
    } else if (deleteRemote && deleted.provider === 'cloudinary' && storageKey) {
      const meta = (deleted.providerMeta ?? {}) as Record<string, unknown>;
      const cloudType =
        meta.cloudResourceType === 'video' || meta.cloudResourceType === 'raw'
          ? meta.cloudResourceType
          : 'image';
      fileDeleted = await deleteFromCloudinary(storageKey, cloudType);
    } else if (deleteRemote && deleted.provider === 's3' && storageKey) {
      fileDeleted = await deleteFromS3(storageKey);
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Xóa media',
      summary: `${deleted.name ?? id} (${deleted.provider})`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });

    return NextResponse.json(
      { connected: true, deletedId: id, fileDeleted },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.delete_failed', requestId, {
      assetId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete media asset' },
      { status: 500, headers: baseHeaders }
    );
  }
}

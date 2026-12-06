import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
} from '@/server/models/MediaAsset';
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
          updated as unknown as MediaAssetDoc & { _id: { toString: () => string } }
        ),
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

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const deleted = await MediaAsset.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: baseHeaders }
      );
    }

    let fileDeleted = false;
    const storageKey = typeof deleted.storageKey === 'string' ? deleted.storageKey : '';

    if (deleted.provider === 'local' && storageKey) {
      // Only remove file on disk if no other asset references the same storageKey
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

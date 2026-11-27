import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
} from '@/server/models/MediaAsset';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateMediaSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid asset ID' },
      { status: 400, headers: { 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'X-Request-Id': requestId } }
    );
  }

  const parsed = updateMediaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid media update payload' },
      { status: 400, headers: { 'X-Request-Id': requestId } }
    );
  }

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const updated = await MediaAsset.findByIdAndUpdate(
      id,
      { $set: parsed.data },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: { 'X-Request-Id': requestId } }
      );
    }

    return NextResponse.json(
      {
        connected: true,
        item: serializeMediaAsset(
          updated as unknown as MediaAssetDoc & { _id: { toString: () => string } }
        ),
      },
      { headers: { 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'media.update_failed', requestId, {
      assetId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update media asset' },
      { status: 500, headers: { 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const { id } = await context.params;
  if (!isValidObjectId(id)) {
    return NextResponse.json(
      { error: 'Invalid asset ID' },
      { status: 400, headers: { 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'X-Request-Id': requestId } }
    );
  }

  try {
    const MediaAsset = getMediaAssetModel(conn);
    const deleted = await MediaAsset.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Media asset not found' },
        { status: 404, headers: { 'X-Request-Id': requestId } }
      );
    }
    return NextResponse.json(
      { connected: true, deletedId: id },
      { headers: { 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'media.delete_failed', requestId, {
      assetId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete media asset' },
      { status: 500, headers: { 'X-Request-Id': requestId } }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
} from '@/server/models/MediaAsset';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { listCloudinaryResources } from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const syncMediaSchema = z.object({
  provider: z.enum(['cloudinary']).default('cloudinary'),
  folderPrefix: z.string().trim().max(180).optional(),
  maxResults: z.number().int().min(1).max(150).optional().default(80),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = syncMediaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Tham số đồng bộ media không hợp lệ' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const { resources, cloudName } = await listCloudinaryResources({
      folderPrefix: parsed.data.folderPrefix,
      maxResults: parsed.data.maxResults,
    });

    const MediaAsset = getMediaAssetModel(conn);
    const actorName = auth.user.displayName || auth.user.email || 'Cloudinary Sync';

    let created = 0;
    let updated = 0;
    const syncedItems: ReturnType<typeof serializeMediaAsset>[] = [];

    for (const r of resources) {
      const existing = await MediaAsset.findOne({
        $or: [
          { provider: 'cloudinary', storageKey: r.publicId },
          { url: r.url },
        ],
      }).lean();

      if (existing) {
        const doc = await MediaAsset.findByIdAndUpdate(
          existing._id,
          {
            $set: {
              url: r.url,
              provider: 'cloudinary',
              storageKey: r.publicId,
              mimeType: r.mimeType,
              sizeKb: r.sizeKb,
              width: r.width,
              height: r.height,
              originHost: 'res.cloudinary.com',
              providerMeta: r.providerMeta,
            },
          },
          { new: true }
        ).lean();
        if (doc) {
          updated++;
          syncedItems.push(
            serializeMediaAsset(
              doc as unknown as MediaAssetDoc & { _id: { toString: () => string } }
            )
          );
        }
      } else {
        const doc = await MediaAsset.create({
          name: r.name,
          url: r.url,
          provider: 'cloudinary',
          storageKey: r.publicId,
          folder: r.folder,
          resourceType: r.resourceType,
          mimeType: r.mimeType,
          sizeKb: r.sizeKb,
          width: r.width,
          height: r.height,
          originHost: 'res.cloudinary.com',
          sourceNote: `Synced from Cloudinary (${cloudName})`,
          isFavorite: false,
          usageCount: 1,
          lastUsedAt: new Date(),
          providerMeta: r.providerMeta,
          alt: {},
          tags: ['cloudinary'],
          uploadedBy: actorName,
        });
        created++;
        syncedItems.push(
          serializeMediaAsset(
            doc.toObject() as unknown as MediaAssetDoc & { _id: { toString: () => string } }
          )
        );
      }
    }

    return NextResponse.json(
      {
        connected: true,
        provider: 'cloudinary',
        cloudName,
        totalRemote: resources.length,
        created,
        updated,
        synced: created + updated,
        items: syncedItems,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.sync_failed', requestId, {
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể đồng bộ thư viện Cloudinary' },
      { status: 400, headers: baseHeaders }
    );
  }
}

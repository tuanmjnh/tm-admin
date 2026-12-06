import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getMediaAssetModel,
  serializeMediaAsset,
  type MediaAssetDoc,
  type MediaFolder,
  type MediaProvider,
} from '@/server/models/MediaAsset';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { listCloudinaryResources } from '@/server/media/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const syncMediaSchema = z.object({
  provider: z.enum(['cloudinary', 'catalog']).default('cloudinary'),
  folderPrefix: z.string().trim().max(180).optional(),
  maxResults: z.number().int().min(1).max(300).optional().default(120),
});

function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[\r\n\0]/.test(trimmed)) return false;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  return /^https?:\/\//i.test(trimmed);
}

function inferProvider(url: string): MediaProvider {
  const lower = url.toLowerCase();
  if (lower.startsWith('/api/media/file/') || lower.startsWith('/uploads/')) return 'local';
  if (lower.includes('res.cloudinary.com/')) return 'cloudinary';
  if (lower.includes('.r2.dev/') || lower.includes('.amazonaws.com/')) return 's3';
  return 'link';
}

function inferHost(url: string): string {
  if (url.startsWith('/')) return 'local';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function inferMimeFromUrl(url: string): string {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.webp')) return 'image/webp';
  if (clean.endsWith('.gif')) return 'image/gif';
  if (clean.endsWith('.svg')) return 'image/svg+xml';
  if (clean.endsWith('.avif')) return 'image/avif';
  if (clean.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

function extractUrl(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const key of ['secure_url', 'url', 'src', 'path']) {
      if (typeof obj[key] === 'string' && (obj[key] as string).trim()) {
        return (obj[key] as string).trim();
      }
    }
  }
  return '';
}

function deriveAssetName(url: string, fallbackTitle: string): string {
  if (fallbackTitle.trim()) return fallbackTitle.trim().slice(0, 120);
  try {
    const seg = url.split('?')[0].split('/').filter(Boolean).pop() || 'media-asset';
    return decodeURIComponent(seg).slice(0, 120);
  } catch {
    return 'media-asset';
  }
}

function readTitle(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    for (const k of ['vi', 'en']) {
      if (typeof obj[k] === 'string' && (obj[k] as string).trim()) {
        return (obj[k] as string).trim();
      }
    }
    for (const val of Object.values(obj)) {
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  return '';
}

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
  if (!conn || !conn.db) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  const MediaAsset = getMediaAssetModel(conn);
  const actorName = auth.user.displayName || auth.user.email || 'Media Sync';

  // Mode 1: Sync image URLs referenced across Products, Legacy Items & Posts into media_assets
  if (parsed.data.provider === 'catalog') {
    try {
      const db = conn.db;
      const existingCols = new Set(
        (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
      );

      interface DiscoveredCandidate {
        url: string;
        name: string;
        folder: MediaFolder;
        tags: string[];
        sourceNote: string;
      }

      const discovered = new Map<string, DiscoveredCandidate>();
      const register = (
        rawUrl: unknown,
        title: string,
        folder: MediaFolder,
        tag: string,
        sourceNote: string
      ) => {
        const url = extractUrl(rawUrl);
        if (!url || !isSafeMediaUrl(url) || discovered.has(url)) return;
        discovered.set(url, {
          url,
          name: deriveAssetName(url, title),
          folder,
          tags: [tag, 'catalog-sync'],
          sourceNote,
        });
      };

      if (existingCols.has('products')) {
        const prods = await db
          .collection('products')
          .find({})
          .project({ name: 1, sku: 1, thumbnail: 1, gallery: 1, variants: 1 })
          .limit(1000)
          .toArray();
        for (const p of prods) {
          const rec = p as unknown as Record<string, unknown>;
          const title = readTitle(rec.name) || String(rec.sku ?? '');
          const note = `Product ${String(rec.sku ?? '')}`.trim();
          register(rec.thumbnail, title, 'products', 'product', note);
          if (Array.isArray(rec.gallery)) {
            rec.gallery.forEach((g, idx) =>
              register(g, title ? `${title} #${idx + 1}` : '', 'products', 'product', note)
            );
          }
          if (Array.isArray(rec.variants)) {
            for (const v of rec.variants) {
              if (v && typeof v === 'object') {
                const vr = v as Record<string, unknown>;
                register(
                  vr.thumbnail,
                  title ? `${title} (${String(vr.sku ?? '')})` : String(vr.sku ?? ''),
                  'products',
                  'variant',
                  note
                );
              }
            }
          }
        }
      }

      // Also scan legacy `items` if present (covers products whose thumbnails haven't been backfilled yet)
      if (existingCols.has('items')) {
        const items = await db
          .collection('items')
          .find({ isDeleted: { $ne: true } })
          .project({ title: 1, sku: 1, thumbnail: 1, image: 1, images: 1, gallery: 1 })
          .limit(1000)
          .toArray();
        for (const it of items) {
          const rec = it as unknown as Record<string, unknown>;
          const title = readTitle(rec.title) || String(rec.sku ?? '');
          const note = `Legacy item ${String(rec.sku ?? '')}`.trim();
          register(rec.thumbnail, title, 'products', 'product', note);
          register(rec.image, title, 'products', 'product', note);
          for (const arrField of ['images', 'gallery']) {
            const arr = rec[arrField];
            if (Array.isArray(arr)) {
              arr.forEach((g, idx) =>
                register(g, title ? `${title} #${idx + 1}` : '', 'products', 'product', note)
              );
            }
          }
        }
      }

      if (existingCols.has('posts')) {
        const posts = await db
          .collection('posts')
          .find({})
          .project({ title: 1, thumbnail: 1, gallery: 1 })
          .limit(500)
          .toArray();
        for (const post of posts) {
          const rec = post as unknown as Record<string, unknown>;
          const title = readTitle(rec.title);
          register(rec.thumbnail, title, 'posts', 'post', 'Post thumbnail');
          if (Array.isArray(rec.gallery)) {
            rec.gallery.forEach((g, idx) =>
              register(g, title ? `${title} #${idx + 1}` : '', 'posts', 'post', 'Post gallery')
            );
          }
        }
      }

      const candidateUrls = Array.from(discovered.keys()).slice(0, parsed.data.maxResults);
      const existingAssets =
        candidateUrls.length > 0
          ? await MediaAsset.find({ url: { $in: candidateUrls } })
              .select('url')
              .lean()
          : [];
      const existingUrlSet = new Set(existingAssets.map((a) => a.url));

      let created = 0;
      const syncedItems: ReturnType<typeof serializeMediaAsset>[] = [];

      for (const url of candidateUrls) {
        if (existingUrlSet.has(url)) continue;
        const cand = discovered.get(url);
        if (!cand) continue;
        const mimeType = inferMimeFromUrl(url);
        const doc = await MediaAsset.create({
          name: cand.name,
          url: cand.url,
          provider: inferProvider(cand.url),
          storageKey: '',
          folder: cand.folder,
          resourceType: mimeType === 'application/pdf' ? 'document' : 'image',
          mimeType,
          sizeKb: 0,
          width: 0,
          height: 0,
          originHost: inferHost(cand.url),
          sourceNote: cand.sourceNote,
          isFavorite: false,
          usageCount: 1,
          lastUsedAt: new Date(),
          providerMeta: {},
          alt: { vi: cand.name },
          tags: cand.tags,
          uploadedBy: actorName,
        });
        created += 1;
        syncedItems.push(
          serializeMediaAsset(
            doc.toObject() as unknown as MediaAssetDoc & { _id: { toString: () => string } }
          )
        );
      }

      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'Đồng bộ media danh mục',
        summary: `${created} mới / ${discovered.size} nguồn`,
        targetCode: 'catalog-media-sync',
        severity: 'info',
        requestId,
      });

      return NextResponse.json(
        {
          connected: true,
          provider: 'catalog',
          totalDiscovered: discovered.size,
          created,
          updated: 0,
          skipped: candidateUrls.length - created,
          synced: created,
          items: syncedItems,
        },
        { headers: baseHeaders }
      );
    } catch (err) {
      logServerEvent('error', 'media.sync_catalog_failed', requestId, {
        error: err instanceof Error ? err.message : 'unknown',
      });
      return NextResponse.json(
        { error: 'Unable to sync catalog media into Media Library' },
        { status: 500, headers: baseHeaders }
      );
    }
  }

  // Mode 2: Sync from Cloudinary Admin API
  try {
    const { resources, cloudName } = await listCloudinaryResources({
      folderPrefix: parsed.data.folderPrefix,
      maxResults: Math.min(150, parsed.data.maxResults),
    });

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

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Đồng bộ media Cloudinary',
      summary: `${created} mới / ${updated} cập nhật (${cloudName})`,
      targetCode: cloudName,
      severity: 'info',
      requestId,
    });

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

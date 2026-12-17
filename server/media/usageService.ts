import 'server-only';
import { isValidObjectId, type Connection } from 'mongoose';
import { getMediaAssetModel, serializeMediaAsset, type MediaAssetDoc } from '@/server/models/MediaAsset';
import {
  getMediaAssetUsageModel,
  serializeMediaAssetUsage,
  type MediaAssetOwnerCollection,
  type MediaAssetUsageDoc,
  type MediaAssetUsageRole,
} from '@/server/models/MediaAssetUsage';

export interface MediaUsageRefInput {
  assetId?: string | null;
  url?: string | null;
  fieldPath: string;
  role?: MediaAssetUsageRole;
}

export interface SerializedMediaUsage {
  id: string;
  assetId: string;
  ownerCollection: MediaAssetOwnerCollection;
  ownerId: string;
  ownerLabel: string;
  fieldPath: string;
  role: MediaAssetUsageRole;
  updatedAt?: string;
}

/**
 * Pure helper to deduplicate and normalize media reference inputs before syncing to MongoDB.
 */
export function normalizeMediaUsageRefs(
  refs: MediaUsageRefInput[]
): Array<{ assetId: string; url: string; fieldPath: string; role: MediaAssetUsageRole }> {
  const out: Array<{ assetId: string; url: string; fieldPath: string; role: MediaAssetUsageRole }> = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    const fieldPath = (ref.fieldPath || '').trim();
    const assetId = (ref.assetId || '').trim();
    const url = (ref.url || '').trim();
    if (!fieldPath || (!assetId && !url)) continue;
    const dedupKey = `${fieldPath}::${assetId}::${url}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    out.push({
      assetId,
      url,
      fieldPath,
      role: ref.role ?? 'primary',
    });
  }
  return out;
}

async function refreshAssetUsageCounts(conn: Connection, assetIds: string[]): Promise<void> {
  const validIds = Array.from(new Set(assetIds.filter((id) => isValidObjectId(id))));
  if (validIds.length === 0) return;

  const Usage = getMediaAssetUsageModel(conn);
  const MediaAsset = getMediaAssetModel(conn);

  const grouped = await Usage.aggregate<{ _id: string; count: number }>([
    { $match: { assetId: { $in: validIds } } },
    { $group: { _id: '$assetId', count: { $sum: 1 } } },
  ]);

  const countMap = new Map<string, number>();
  for (const row of grouped) {
    countMap.set(String(row._id), row.count);
  }

  const now = new Date();
  await Promise.all(
    validIds.map((assetId) => {
      const nextCount = countMap.get(assetId) ?? 0;
      return MediaAsset.updateOne(
        { _id: assetId },
        {
          $set: {
            usageCount: nextCount,
            ...(nextCount > 0 ? { lastUsedAt: now } : {}),
          },
        }
      );
    })
  );
}

/**
 * Synchronizes all MediaAssetUsage rows owned by a given entity (e.g., a Product or Post).
 * Resolves assetId from URLs when assetId is not explicitly supplied.
 */
export async function syncOwnerMediaUsages(
  conn: Connection,
  params: {
    ownerCollection: MediaAssetOwnerCollection;
    ownerId: string;
    ownerLabel?: string;
    refs: MediaUsageRefInput[];
  }
): Promise<{ syncedCount: number; affectedAssetIds: string[] }> {
  const ownerId = params.ownerId.trim();
  if (!ownerId) return { syncedCount: 0, affectedAssetIds: [] };

  const Usage = getMediaAssetUsageModel(conn);
  const MediaAsset = getMediaAssetModel(conn);

  const normalized = normalizeMediaUsageRefs(params.refs);

  // Resolve assetIds for URL-only refs and validate explicit assetIds
  const urlsToLookup = Array.from(
    new Set(normalized.filter((r) => !r.assetId && r.url).map((r) => r.url))
  );
  const explicitIds = Array.from(
    new Set(normalized.filter((r) => isValidObjectId(r.assetId)).map((r) => r.assetId))
  );

  const [byUrlDocs, byIdDocs] = await Promise.all([
    urlsToLookup.length > 0
      ? MediaAsset.find({ url: { $in: urlsToLookup } }, { _id: 1, url: 1 }).lean()
      : Promise.resolve([]),
    explicitIds.length > 0
      ? MediaAsset.find({ _id: { $in: explicitIds } }, { _id: 1 }).lean()
      : Promise.resolve([]),
  ]);

  const urlToAssetId = new Map<string, string>();
  for (const d of byUrlDocs) {
    urlToAssetId.set(String(d.url), d._id.toString());
  }
  const existingIds = new Set<string>(byIdDocs.map((d) => d._id.toString()));

  const resolvedEntries = new Map<
    string,
    {
      assetId: string;
      ownerCollection: MediaAssetOwnerCollection;
      ownerId: string;
      ownerLabel: string;
      fieldPath: string;
      role: MediaAssetUsageRole;
    }
  >();

  for (const ref of normalized) {
    let resolvedId = '';
    if (ref.assetId && existingIds.has(ref.assetId)) {
      resolvedId = ref.assetId;
    } else if (ref.url && urlToAssetId.has(ref.url)) {
      resolvedId = urlToAssetId.get(ref.url)!;
    }
    if (!resolvedId) continue;
    const key = `${resolvedId}::${ref.fieldPath}`;
    resolvedEntries.set(key, {
      assetId: resolvedId,
      ownerCollection: params.ownerCollection,
      ownerId,
      ownerLabel: (params.ownerLabel || ownerId).trim().slice(0, 180),
      fieldPath: ref.fieldPath,
      role: ref.role,
    });
  }

  const prevRows = await Usage.find({
    ownerCollection: params.ownerCollection,
    ownerId,
  }).lean();

  const affected = new Set<string>();
  for (const row of prevRows) {
    affected.add(row.assetId);
  }
  for (const entry of resolvedEntries.values()) {
    affected.add(entry.assetId);
  }

  // Delete obsolete rows
  const nextKeys = new Set(resolvedEntries.keys());
  const toDeleteIds = prevRows
    .filter((row) => !nextKeys.has(`${row.assetId}::${row.fieldPath}`))
    .map((row) => row._id);

  if (toDeleteIds.length > 0) {
    await Usage.deleteMany({ _id: { $in: toDeleteIds } });
  }

  // Upsert active rows
  const entriesArray = Array.from(resolvedEntries.values());
  if (entriesArray.length > 0) {
    await Usage.bulkWrite(
      entriesArray.map((entry) => ({
        updateOne: {
          filter: {
            assetId: entry.assetId,
            ownerCollection: entry.ownerCollection,
            ownerId: entry.ownerId,
            fieldPath: entry.fieldPath,
          },
          update: {
            $set: {
              ownerLabel: entry.ownerLabel,
              role: entry.role,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false }
    );
  }

  const affectedAssetIds = Array.from(affected);
  await refreshAssetUsageCounts(conn, affectedAssetIds);

  return { syncedCount: entriesArray.length, affectedAssetIds };
}

export async function removeOwnerMediaUsages(
  conn: Connection,
  ownerCollection: MediaAssetOwnerCollection,
  ownerId: string
): Promise<void> {
  const Usage = getMediaAssetUsageModel(conn);
  const existing = await Usage.find({ ownerCollection, ownerId }, { assetId: 1 }).lean();
  if (existing.length === 0) return;
  const affected = existing.map((row) => row.assetId);
  await Usage.deleteMany({ ownerCollection, ownerId });
  await refreshAssetUsageCounts(conn, affected);
}

export async function getAssetUsages(
  conn: Connection,
  assetId: string
): Promise<{ count: number; usages: SerializedMediaUsage[] }> {
  const Usage = getMediaAssetUsageModel(conn);
  const rows = await Usage.find({ assetId })
    .sort({ ownerCollection: 1, updatedAt: -1 })
    .limit(100)
    .lean();

  return {
    count: rows.length,
    usages: rows.map((row) =>
      serializeMediaAssetUsage(
        row as unknown as MediaAssetUsageDoc & { _id: { toString: () => string } }
      )
    ),
  };
}

export async function getUsageCountsByAssetIds(
  conn: Connection,
  assetIds: string[]
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (assetIds.length === 0) return out;

  const Usage = getMediaAssetUsageModel(conn);
  const grouped = await Usage.aggregate<{ _id: string; count: number }>([
    { $match: { assetId: { $in: assetIds } } },
    { $group: { _id: '$assetId', count: { $sum: 1 } } },
  ]);

  for (const row of grouped) {
    out.set(String(row._id), row.count);
  }
  return out;
}

export async function findOrphanMediaAssets(
  conn: Connection,
  options?: { limit?: number; includeArchived?: boolean }
) {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const Usage = getMediaAssetUsageModel(conn);
  const MediaAsset = getMediaAssetModel(conn);

  const usedAssetIds = await Usage.distinct('assetId');
  const filter: Record<string, unknown> = {};
  if (!options?.includeArchived) {
    filter.isDeleted = { $ne: true };
    filter.status = { $ne: 'archived' };
  }

  const allCandidates = await MediaAsset.find(filter)
    .sort({ createdAt: -1 })
    .limit(limit * 3)
    .lean();

  const usedSet = new Set(usedAssetIds.map((id) => String(id)));
  const orphanDocs = allCandidates
    .filter((doc) => !usedSet.has(doc._id.toString()))
    .slice(0, limit);

  let totalReclaimableBytes = 0;
  const items = orphanDocs.map((doc) => {
    const serialized = serializeMediaAsset(
      doc as unknown as MediaAssetDoc & { _id: { toString: () => string } },
      { usageRefCount: 0 }
    );
    totalReclaimableBytes += serialized.sizeBytes;
    return serialized;
  });

  return {
    dryRun: true,
    totalScanned: allCandidates.length,
    orphanCount: items.length,
    totalReclaimableBytes,
    items,
  };
}

/**
 * Extracts clean HTTP/HTTPS or relative image URLs from localized HTML content maps.
 */
export function extractInlineImageUrlsFromHtmlMap(
  htmlMap: Record<string, string> | Map<string, string> | undefined | null
): Array<{ locale: string; url: string }> {
  if (!htmlMap) return [];
  const entries =
    htmlMap instanceof Map
      ? Array.from(htmlMap.entries())
      : Object.entries(htmlMap as Record<string, unknown>);
  const out: Array<{ locale: string; url: string }> = [];
  const imgSrcRegex = /<img\b[^>]*\bsrc=["']([^"']+)["']/gi;

  for (const [locale, rawHtml] of entries) {
    if (typeof rawHtml !== 'string' || !rawHtml) continue;
    let match: RegExpExecArray | null;
    imgSrcRegex.lastIndex = 0;
    while ((match = imgSrcRegex.exec(rawHtml)) !== null) {
      const url = match[1]?.trim();
      if (!url || url.startsWith('data:') || url.startsWith('blob:')) continue;
      out.push({ locale: String(locale), url });
    }
  }
  return out;
}

export function collectContentMediaRefs(doc: {
  thumbnail?: string;
  gallery?: string[];
  body?: Record<string, string> | Map<string, string> | null;
  model3d?: {
    url?: string;
    posterUrl?: string;
    usdzUrl?: string;
    assetId?: string;
    posterAssetId?: string;
    usdzAssetId?: string;
  } | null;
}): MediaUsageRefInput[] {
  const refs: MediaUsageRefInput[] = [];
  if (doc.thumbnail) {
    refs.push({ url: doc.thumbnail, fieldPath: 'thumbnail', role: 'primary' });
  }
  if (Array.isArray(doc.gallery)) {
    doc.gallery.forEach((url, idx) => {
      if (url) refs.push({ url, fieldPath: `gallery.${idx}`, role: 'gallery' });
    });
  }
  const inlineImgs = extractInlineImageUrlsFromHtmlMap(doc.body);
  inlineImgs.forEach((entry, idx) => {
    refs.push({
      url: entry.url,
      fieldPath: `body.${entry.locale}.img.${idx}`,
      role: 'inline',
    });
  });
  if (doc.model3d) {
    if (doc.model3d.url || doc.model3d.assetId) {
      refs.push({
        assetId: doc.model3d.assetId,
        url: doc.model3d.url,
        fieldPath: 'model3d.url',
        role: 'primary',
      });
    }
    if (doc.model3d.posterUrl || doc.model3d.posterAssetId) {
      refs.push({
        assetId: doc.model3d.posterAssetId,
        url: doc.model3d.posterUrl,
        fieldPath: 'model3d.posterUrl',
        role: 'poster',
      });
    }
    if (doc.model3d.usdzUrl || doc.model3d.usdzAssetId) {
      refs.push({
        assetId: doc.model3d.usdzAssetId,
        url: doc.model3d.usdzUrl,
        fieldPath: 'model3d.usdzUrl',
        role: 'ar',
      });
    }
  }
  return refs;
}

export function collectCompanyMediaRefs(company: {
  logo?: string;
  favicon?: string;
  coverImage?: string;
  seoDefaults?: { ogImage?: string };
}): MediaUsageRefInput[] {
  const refs: MediaUsageRefInput[] = [];
  if (company.logo) {
    refs.push({ url: company.logo, fieldPath: 'logo', role: 'primary' });
  }
  if (company.favicon) {
    refs.push({ url: company.favicon, fieldPath: 'favicon', role: 'primary' });
  }
  if (company.coverImage) {
    refs.push({ url: company.coverImage, fieldPath: 'coverImage', role: 'gallery' });
  }
  if (company.seoDefaults?.ogImage) {
    refs.push({ url: company.seoDefaults.ogImage, fieldPath: 'seoDefaults.ogImage', role: 'poster' });
  }
  return refs;
}


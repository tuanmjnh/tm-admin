import 'server-only';
import type { Connection } from 'mongoose';

type RawDoc = Record<string, unknown> & { _id: { toString: () => string } };

function nonEmpty(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function toGallery(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim();
      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.secure_url === 'string') return obj.secure_url.trim();
        if (typeof obj.url === 'string') return obj.url.trim();
      }
      return '';
    })
    .filter(Boolean);
}

/**
 * Legacy `items` documents were imported into `products` without their media.
 * Hydrate missing thumbnails/galleries from the sibling `items` collection
 * (same `_id`) so admin lists and the price list can render images.
 */
export async function hydrateLegacyProductMedia<T extends { _id: unknown }>(
  conn: Connection,
  docs: T[]
): Promise<T[]> {
  const missing = docs.filter((doc) => {
    const record = doc as Record<string, unknown>;
    return !nonEmpty(record.thumbnail);
  });
  if (missing.length === 0) return docs;

  const legacy = await conn
    .collection('items')
    .find(
      { _id: { $in: missing.map((doc) => doc._id) } } as never,
      { projection: { thumbnail: 1, gallery: 1 } }
    )
    .toArray();

  if (legacy.length === 0) return docs;

  const mediaById = new Map<
    string,
    { thumbnail: string; gallery: string[] }
  >();
  for (const item of legacy) {
    const thumbnail = nonEmpty(item.thumbnail) ? String(item.thumbnail).trim() : '';
    const gallery = toGallery(item.gallery);
    if (thumbnail || gallery.length > 0) {
      mediaById.set(String(item._id), { thumbnail, gallery });
    }
  }

  if (mediaById.size === 0) return docs;

  return docs.map((doc) => {
    const record = doc as Record<string, unknown>;
    const media = mediaById.get(String(record._id));
    if (!media) return doc;
    const ownGallery = toGallery(record.gallery);
    return {
      ...doc,
      thumbnail: nonEmpty(record.thumbnail) ? record.thumbnail : media.thumbnail,
      gallery: ownGallery.length > 0 ? ownGallery : media.gallery,
    } as T;
  });
}

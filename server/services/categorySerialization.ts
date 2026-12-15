import 'server-only';
import type { Connection } from 'mongoose';
import { extractMediaUrl } from '@/lib/mediaUrlExtract';
import { normalizeLocalizedRecord } from '@/server/db/legacyCompat';
import type { CategoryDoc } from '@/server/models/Category';
import { getProductModel } from '@/server/models/Product';
import { getPostModel } from '@/server/models/Post';

export interface SerializedCategory {
  id: string;
  name: Record<string, string>;
  slug: Record<string, string>;
  description: Record<string, string>;
  thumbnail: string;
  type: 'post' | 'product';
  parentId: string | null;
  sortOrder: number;
  active: boolean;
  itemsCount: number;
  updatedAt: string | null;
}

type CategoryDocWithId = CategoryDoc & { _id: { toString: () => string } };

export function serializeCategory(doc: CategoryDocWithId): SerializedCategory {
  const raw = doc as unknown as Record<string, unknown>;
  let name = normalizeLocalizedRecord(raw.name ?? raw.title);
  let slug = normalizeLocalizedRecord(raw.slug);

  if (Object.keys(name).length === 0 && raw.locales && typeof raw.locales === 'object') {
    const locs = raw.locales as Record<string, Record<string, unknown>>;
    const nextName: Record<string, string> = {};
    const nextSlug: Record<string, string> = {};
    for (const [lang, val] of Object.entries(locs)) {
      if (val && typeof val === 'object') {
        if (typeof val.title === 'string') nextName[lang] = val.title;
        else if (typeof val.name === 'string') nextName[lang] = val.name;
        if (typeof val.slug === 'string') nextSlug[lang] = val.slug;
      }
    }
    name = normalizeLocalizedRecord(nextName);
    slug = normalizeLocalizedRecord(nextSlug);
  }

  if (Object.keys(name).length === 0 && typeof raw.key === 'string') {
    name = { vi: raw.key, en: raw.key };
  }
  if (Object.keys(slug).length === 0 && typeof raw.key === 'string') {
    slug = { vi: raw.key, en: raw.key };
  }

  const updatedAt =
    raw.updatedAt instanceof Date
      ? raw.updatedAt.toISOString()
      : typeof raw.updatedAt === 'string'
        ? raw.updatedAt
        : null;

  const thumbnail = (
    extractMediaUrl(raw.thumbnail) ||
    extractMediaUrl(raw.image) ||
    extractMediaUrl(raw.cover)
  ).slice(0, 2048);

  return {
    id: doc._id.toString(),
    name,
    slug,
    description: normalizeLocalizedRecord(raw.description),
    thumbnail,
    type: raw.type === 'product' ? 'product' : 'post',
    parentId: raw.parentId ? String(raw.parentId) : raw.parent ? String(raw.parent) : null,
    sortOrder: Number(raw.sortOrder ?? raw.order ?? raw.sort ?? 0) || 0,
    active:
      typeof raw.active === 'boolean'
        ? raw.active
        : typeof raw.isActive === 'boolean'
          ? raw.isActive
          : true,
    itemsCount: 0,
    updatedAt,
  };
}

interface CountRow {
  _id: string;
  count: number;
}

async function countProductsByCategory(
  conn: Connection,
  categoryIds: string[]
): Promise<Map<string, number>> {
  if (categoryIds.length === 0) return new Map();
  try {
    const rows = (await getProductModel(conn).aggregate([
      { $match: { categoryId: { $in: categoryIds }, isDeleted: { $ne: true } } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ])) as CountRow[];
    return new Map(rows.map((row) => [String(row._id), Number(row.count) || 0]));
  } catch {
    return new Map();
  }
}

async function countPostsByCategoryName(
  conn: Connection,
  names: string[]
): Promise<Map<string, number>> {
  if (names.length === 0) return new Map();
  try {
    const rows = (await getPostModel(conn).aggregate([
      { $match: { category: { $in: names }, isDeleted: { $ne: true } } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ])) as CountRow[];
    return new Map(rows.map((row) => [String(row._id), Number(row.count) || 0]));
  } catch {
    return new Map();
  }
}

/**
 * Fills `itemsCount` for serialized categories: products are linked by
 * `categoryId`, posts by the display `category` name (matching any locale).
 */
export async function hydrateCategoryItemCounts(
  conn: Connection,
  items: SerializedCategory[]
): Promise<SerializedCategory[]> {
  if (items.length === 0) return items;

  const productIds = items.filter((i) => i.type === 'product').map((i) => i.id);
  const postNames = Array.from(
    new Set(
      items
        .filter((i) => i.type === 'post')
        .flatMap((i) => Object.values(i.name))
        .filter(Boolean)
    )
  );

  const [productCounts, postCounts] = await Promise.all([
    countProductsByCategory(conn, productIds),
    countPostsByCategoryName(conn, postNames),
  ]);

  return items.map((item) => {
    if (item.type === 'product') {
      return { ...item, itemsCount: productCounts.get(item.id) ?? 0 };
    }
    const names = Array.from(new Set(Object.values(item.name).filter(Boolean)));
    const count = names.reduce((sum, name) => sum + (postCounts.get(name) ?? 0), 0);
    return { ...item, itemsCount: count };
  });
}

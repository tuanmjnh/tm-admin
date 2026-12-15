import 'server-only';
import type { Connection } from 'mongoose';
import { extractMediaGallery, extractMediaUrl } from '@/lib/mediaUrlExtract';
import { extractLocalizedString, normalizeLocalizedRecord } from '@/server/db/legacyCompat';
import {
  normalizeProductAttributes,
  normalizeProductOptions,
  normalizeProductPrices,
  normalizeProductSeo,
  normalizeProductShipping,
  normalizeProductTags,
  normalizeProductVariants,
  resolveLegacyCostPrice,
  resolveLegacyPricePair,
  slugifyOptionKey,
  type GlobalOptionLookupEntry,
  type LegacyVariantStockLookup,
} from '@/server/products/legacyProductCompat';

function resolveDocThumbnail(record: Record<string, unknown>): string {
  return (
    extractMediaUrl(record.thumbnail) ||
    extractMediaUrl(record.image) ||
    extractMediaUrl(record.cover) ||
    ''
  );
}

function resolveDocGallery(record: Record<string, unknown>): string[] {
  const fromGallery = extractMediaGallery(record.gallery);
  if (fromGallery.length > 0) return fromGallery;
  const fromImages = extractMediaGallery(record.images);
  if (fromImages.length > 0) return fromImages;
  return extractMediaGallery(record.media);
}

function readFirstSlug(record: Record<string, unknown>): string {
  const slugMap = normalizeLocalizedRecord(record.slug);
  return (slugMap.vi || slugMap.en || Object.values(slugMap)[0] || '').trim().toLowerCase();
}

function hasUsableSeo(raw: unknown): boolean {
  const seo = normalizeProductSeo(raw);
  return (
    Object.keys(seo.metaTitle).length > 0 ||
    Object.keys(seo.metaDescription).length > 0 ||
    seo.keywords.length > 0
  );
}

function variantNeedsEnrichment(raw: unknown): boolean {
  if (!Array.isArray(raw) || raw.length === 0) return true;
  return raw.some((v) => {
    if (!v || typeof v !== 'object') return true;
    const rec = v as Record<string, unknown>;
    const price = Number(rec.price ?? 0);
    const attrs = Array.isArray(rec.attributes) ? rec.attributes : [];
    return price <= 0 || attrs.length === 0;
  });
}

async function loadGlobalOptionLookup(conn: Connection): Promise<{
  byId: Map<string, GlobalOptionLookupEntry>;
  byCode: Map<string, GlobalOptionLookupEntry>;
}> {
  const byId = new Map<string, GlobalOptionLookupEntry>();
  const byCode = new Map<string, GlobalOptionLookupEntry>();
  try {
    const rawOpts = (await conn
      .collection('options')
      .find(
        { isDeleted: { $ne: true } },
        { projection: { title: 1, name: 1, code: 1, values: 1 } }
      )
      .limit(200)
      .toArray()) as Array<Record<string, unknown>>;

    for (const o of rawOpts) {
      const title = extractLocalizedString(o.title ?? o.name);
      const code = (
        extractLocalizedString(o.code) || slugifyOptionKey(title)
      ).toLowerCase();
      if (!code && !title) continue;
      const values: string[] = [];
      if (Array.isArray(o.values)) {
        for (const v of o.values) {
          const text =
            typeof v === 'string'
              ? v.trim()
              : v && typeof v === 'object'
                ? extractLocalizedString(
                    (v as Record<string, unknown>).label ?? (v as Record<string, unknown>).value
                  )
                : '';
          if (text) values.push(text);
        }
      }
      const entry: GlobalOptionLookupEntry = {
        id: o._id !== undefined ? String(o._id) : undefined,
        code: code || slugifyOptionKey(title),
        title: title || code,
        values,
      };
      if (entry.id) byId.set(entry.id, entry);
      if (entry.code) byCode.set(entry.code, entry);
    }
  } catch {
    // Non-fatal: options collection may not exist yet
  }
  return { byId, byCode };
}

async function loadLegacyInventoryStockLookup(
  conn: Connection,
  itemIds: unknown[]
): Promise<LegacyVariantStockLookup | undefined> {
  if (itemIds.length === 0 || !conn.db) return undefined;

  const byItemAndVariantId = new Map<string, number>();
  const byItemAndSku = new Map<string, number>();
  const byItemId = new Map<string, number>();

  for (const colName of ['inventories', 'crm_inventories']) {
    try {
      const rows = (await conn
        .collection(colName)
        .find(
          {
            $or: [
              { itemId: { $in: itemIds } },
              { item: { $in: itemIds } },
              { productId: { $in: itemIds } },
            ],
          } as never,
          {
            projection: {
              itemId: 1,
              item: 1,
              productId: 1,
              variantId: 1,
              variant: 1,
              sku: 1,
              variantSku: 1,
              quantityOnHand: 1,
              quantity: 1,
              stock: 1,
            },
          }
        )
        .limit(5000)
        .toArray()) as Array<Record<string, unknown>>;

      if (rows.length === 0) continue;

      for (const row of rows) {
        const parentRef = row.itemId ?? row.item ?? row.productId;
        if (!parentRef) continue;
        const itemKey = String(parentRef).trim();
        const qty = Math.max(
          0,
          Math.round(Number(row.quantityOnHand ?? row.quantity ?? row.stock ?? 0) || 0)
        );
        if (qty <= 0) continue;

        byItemId.set(itemKey, (byItemId.get(itemKey) ?? 0) + qty);

        const varRef = row.variantId ?? row.variant;
        if (varRef !== undefined && varRef !== null && String(varRef).trim()) {
          const varKey = `${itemKey}::${String(varRef).trim()}`;
          byItemAndVariantId.set(varKey, (byItemAndVariantId.get(varKey) ?? 0) + qty);
        }

        const skuRef = extractLocalizedString(row.variantSku ?? row.sku).toUpperCase();
        if (skuRef) {
          const skuKey = `${itemKey}::${skuRef}`;
          byItemAndSku.set(skuKey, (byItemAndSku.get(skuKey) ?? 0) + qty);
        }
      }
      if (byItemId.size > 0) break;
    } catch {
      // Ignore missing collection
    }
  }

  if (byItemId.size === 0 && byItemAndVariantId.size === 0 && byItemAndSku.size === 0) {
    return undefined;
  }

  return { byItemAndVariantId, byItemAndSku, byItemId };
}

/**
 * Legacy `nuxt4-cms` documents live in `items` and were often only partially imported into
 * `products` (missing media, variants, options, attributes, shipping, prices, or SEO).
 *
 * Hydrates missing or incomplete fields non-destructively from the sibling `items` collection
 * (matched by `_id`, `sku`, or localized `slug.vi`), enriches option labels from `options`,
 * and fills missing variant stock from `inventories` / `crm_inventories` so Admin lists,
 * Product Editor, Variants Slideover, Pricing, POS, and Public Storefront APIs always
 * render complete, contract-aligned product data.
 */
export async function hydrateLegacyProducts<T extends { _id: unknown }>(
  conn: Connection,
  docs: T[]
): Promise<T[]> {
  if (docs.length === 0) return docs;

  const candidates = docs.filter((doc) => {
    const rec = doc as Record<string, unknown>;
    const ownThumb = resolveDocThumbnail(rec);
    const ownGallery = resolveDocGallery(rec);
    const ownOptions = Array.isArray(rec.options) ? rec.options : [];
    const ownAttrs = Array.isArray(rec.attributes) ? rec.attributes : [];
    const ownTags = Array.isArray(rec.tags) ? rec.tags : [];
    return (
      !ownThumb ||
      ownGallery.length === 0 ||
      variantNeedsEnrichment(rec.variants) ||
      ownOptions.length === 0 ||
      ownAttrs.length === 0 ||
      ownTags.length === 0 ||
      !rec.shipping ||
      !hasUsableSeo(rec.seo)
    );
  });

  if (candidates.length === 0) return docs;

  const ids = candidates.map((doc) => doc._id);
  const skus = candidates
    .map((doc) => {
      const s = (doc as Record<string, unknown>).sku;
      return typeof s === 'string' && s.trim() ? s.trim() : '';
    })
    .filter(Boolean);
  const slugsVi = candidates
    .map((doc) => readFirstSlug(doc as Record<string, unknown>))
    .filter(Boolean);

  const orClauses: Array<Record<string, unknown>> = [{ _id: { $in: ids } }];
  if (skus.length > 0) {
    orClauses.push({ sku: { $in: skus } });
  }
  if (slugsVi.length > 0) {
    orClauses.push({ 'slug.vi': { $in: slugsVi } });
  }

  let legacyItems: Array<Record<string, unknown>> = [];
  try {
    legacyItems = (await conn
      .collection('items')
      .find(
        {
          isDeleted: { $ne: true },
          $or: orClauses,
        } as never,
        {
          projection: {
            sku: 1,
            barcode: 1,
            ean: 1,
            upc: 1,
            uom: 1,
            unit: 1,
            type: 1,
            productType: 1,
            hasVariants: 1,
            slug: 1,
            basePrice: 1,
            salePrice: 1,
            price: 1,
            compareAtPrice: 1,
            costPrice: 1,
            lastImportPrice: 1,
            importPrice: 1,
            prices: 1,
            stock: 1,
            minStock: 1,
            manageStock: 1,
            hasImei: 1,
            shipping: 1,
            thumbnail: 1,
            image: 1,
            cover: 1,
            gallery: 1,
            images: 1,
            media: 1,
            tags: 1,
            attributes: 1,
            options: 1,
            variants: 1,
            seo: 1,
            categories: 1,
            status: 1,
            isActive: 1,
          },
        }
      )
      .toArray()) as Array<Record<string, unknown>>;
  } catch {
    return docs;
  }

  if (legacyItems.length === 0) return docs;

  const legacyById = new Map<string, Record<string, unknown>>();
  const legacyBySku = new Map<string, Record<string, unknown>>();
  const legacyBySlug = new Map<string, Record<string, unknown>>();
  const variantItemIdsNeedingStock: unknown[] = [];
  let hasAnyOptionsOrVariants = false;

  for (const item of legacyItems) {
    if (item._id !== undefined) {
      legacyById.set(String(item._id), item);
    }
    if (typeof item.sku === 'string' && item.sku.trim()) {
      legacyBySku.set(item.sku.trim().toUpperCase(), item);
    }
    const slugVi = readFirstSlug(item);
    if (slugVi) {
      legacyBySlug.set(slugVi, item);
    }
    const rawVars = Array.isArray(item.variants) ? item.variants : [];
    const rawOpts = Array.isArray(item.options) ? item.options : [];
    if (rawVars.length > 0 || rawOpts.length > 0 || item.type === 'variable') {
      hasAnyOptionsOrVariants = true;
    }
    if (
      rawVars.length > 0 &&
      rawVars.some((v) => !v || typeof v !== 'object' || Number((v as Record<string, unknown>).stock ?? 0) <= 0)
    ) {
      variantItemIdsNeedingStock.push(item._id);
    }
  }

  const [globalOptionLookup, stockLookup] = await Promise.all([
    hasAnyOptionsOrVariants
      ? loadGlobalOptionLookup(conn)
      : Promise.resolve({
          byId: new Map<string, GlobalOptionLookupEntry>(),
          byCode: new Map<string, GlobalOptionLookupEntry>(),
        }),
    variantItemIdsNeedingStock.length > 0
      ? loadLegacyInventoryStockLookup(conn, variantItemIdsNeedingStock)
      : Promise.resolve(undefined),
  ]);

  return docs.map((doc) => {
    const rec = doc as Record<string, unknown>;
    const idStr = String(rec._id);
    const skuKey =
      typeof rec.sku === 'string' && rec.sku.trim() ? rec.sku.trim().toUpperCase() : '';
    const slugKey = readFirstSlug(rec);

    const legacy =
      legacyById.get(idStr) ??
      (skuKey ? legacyBySku.get(skuKey) : undefined) ??
      (slugKey ? legacyBySlug.get(slugKey) : undefined);

    if (!legacy) return doc;

    const patch: Record<string, unknown> = {};

    // 1. Media (thumbnail & gallery)
    const ownThumb = resolveDocThumbnail(rec);
    const ownGallery = resolveDocGallery(rec);
    const legGallery = resolveDocGallery(legacy);
    const legThumb = resolveDocThumbnail(legacy) || legGallery[0] || '';
    if (ownGallery.length === 0 && legGallery.length > 0) {
      patch.gallery = legGallery;
    }
    if (!ownThumb && legThumb) {
      patch.thumbnail = legThumb;
    }

    // 2. Identity & pricing & cost
    const legPrices = resolveLegacyPricePair(legacy, 0, 0);
    const ownPrices = resolveLegacyPricePair(rec, 0, 0);
    if (ownPrices.price === 0 && legPrices.price > 0) {
      patch.price = legPrices.price;
    }
    if (ownPrices.compareAtPrice === 0 && legPrices.compareAtPrice > 0) {
      patch.compareAtPrice = legPrices.compareAtPrice;
    }
    const ownCost = resolveLegacyCostPrice(rec, 0);
    const legCost = resolveLegacyCostPrice(legacy, 0);
    if (ownCost === 0 && legCost > 0) {
      patch.costPrice = legCost;
      if (!rec.lastImportPrice) patch.lastImportPrice = legCost;
    }
    if (!rec.barcode) {
      const legBarcode = extractLocalizedString(legacy.barcode ?? legacy.ean ?? legacy.upc);
      if (legBarcode) patch.barcode = legBarcode;
    }
    if (!rec.uom) {
      const legUom = extractLocalizedString(legacy.uom ?? legacy.unit);
      if (legUom) patch.uom = legUom;
    }
    if ((!Array.isArray(rec.prices) || rec.prices.length === 0) && Array.isArray(legacy.prices)) {
      const normPrices = normalizeProductPrices(legacy.prices);
      if (normPrices.length > 0) patch.prices = normPrices;
    }

    // 3. Variants & Options (canonical @tuanmjnh/tm-data-contracts shape)
    const effectiveParentPrice = (patch.price as number | undefined) ?? ownPrices.price;
    const effectiveParentCompare =
      (patch.compareAtPrice as number | undefined) ?? ownPrices.compareAtPrice;
    const effectiveParentCost = (patch.costPrice as number | undefined) ?? ownCost;

    const legacyVariants = normalizeProductVariants(legacy.variants, {
      parentId: String(legacy._id ?? idStr),
      parentSku: skuKey || extractLocalizedString(legacy.sku),
      parentPrice: effectiveParentPrice,
      parentCompareAtPrice: effectiveParentCompare,
      parentCostPrice: effectiveParentCost,
      stockLookup,
    });

    const ownVariants = normalizeProductVariants(rec.variants, {
      parentId: idStr,
      parentSku: skuKey,
      parentPrice: effectiveParentPrice,
      parentCompareAtPrice: effectiveParentCompare,
      parentCostPrice: effectiveParentCost,
    });

    let finalVariants = ownVariants;
    if (ownVariants.length === 0 && legacyVariants.length > 0) {
      finalVariants = legacyVariants;
      patch.variants = legacyVariants;
      patch.productType = 'variable';
    } else if (ownVariants.length > 0 && legacyVariants.length > 0) {
      // Enrich partially-migrated existing variants (e.g. price=0, missing attributes/thumbnail/stock)
      const legacyByVarSku = new Map(legacyVariants.map((lv) => [lv.sku, lv]));
      let touched = false;
      const merged = ownVariants.map((ov, idx) => {
        const lv = legacyByVarSku.get(ov.sku) ?? legacyVariants[idx];
        if (!lv) return ov;
        const nextPrice = ov.price > 0 ? ov.price : lv.price;
        const nextCompare = ov.compareAtPrice > 0 ? ov.compareAtPrice : lv.compareAtPrice;
        const nextCost = ov.costPrice > 0 ? ov.costPrice : lv.costPrice;
        const nextStock = ov.stock > 0 ? ov.stock : lv.stock;
        const nextAttrs = ov.attributes.length > 0 ? ov.attributes : lv.attributes;
        const nextThumb = ov.thumbnail || lv.thumbnail;
        const nextBarcode = ov.barcode || lv.barcode;
        const nextLabel =
          ov.label && ov.label !== ov.sku
            ? ov.label
            : lv.label || nextAttrs.map((a) => a.v).join(' / ') || ov.sku;

        if (
          nextPrice !== ov.price ||
          nextCompare !== ov.compareAtPrice ||
          nextCost !== ov.costPrice ||
          nextStock !== ov.stock ||
          nextAttrs.length !== ov.attributes.length ||
          nextThumb !== ov.thumbnail ||
          nextBarcode !== ov.barcode ||
          nextLabel !== ov.label
        ) {
          touched = true;
          return {
            ...ov,
            barcode: nextBarcode,
            label: nextLabel,
            attributes: nextAttrs,
            price: nextPrice,
            compareAtPrice: nextCompare,
            costPrice: nextCost,
            stock: nextStock,
            thumbnail: nextThumb,
          };
        }
        return ov;
      });
      if (touched) {
        finalVariants = merged;
        patch.variants = merged;
      }
    }

    const ownOptionsRaw = Array.isArray(rec.options) ? rec.options : [];
    const hydratedOptions = normalizeProductOptions(
      ownOptionsRaw.length > 0 ? ownOptionsRaw : legacy.options,
      finalVariants,
      globalOptionLookup
    );
    if (hydratedOptions.length > 0 && ownOptionsRaw.length === 0) {
      patch.options = hydratedOptions;
    }

    if (
      rec.productType !== 'variable' &&
      (legacy.type === 'variable' ||
        legacy.productType === 'variable' ||
        legacy.hasVariants === true ||
        finalVariants.length > 0 ||
        hydratedOptions.length > 0)
    ) {
      patch.productType = 'variable';
    }

    // Aggregate stock/price for variable products when parent had 0
    if (finalVariants.length > 0) {
      const variantStockTotal = finalVariants.reduce((sum, v) => sum + (v.stock || 0), 0);
      const currentStock = Number(rec.stock ?? 0) || 0;
      if (currentStock === 0 && variantStockTotal > 0) {
        patch.stock = variantStockTotal;
        if (rec.status === 'out_of_stock') {
          patch.status = 'active';
        }
      }
      if (effectiveParentPrice === 0) {
        const minVarPrice = finalVariants
          .map((v) => v.price)
          .filter((p) => p > 0)
          .sort((a, b) => a - b)[0];
        if (minVarPrice && minVarPrice > 0) {
          patch.price = minVarPrice;
        }
      }
    }

    // 4. Attributes, Tags, Shipping, SEO, Flags
    const ownAttrs = Array.isArray(rec.attributes) ? rec.attributes : [];
    if (ownAttrs.length === 0) {
      const legAttrs = normalizeProductAttributes(legacy.attributes);
      if (legAttrs.length > 0) patch.attributes = legAttrs;
    }

    const ownTags = Array.isArray(rec.tags) ? rec.tags : [];
    if (ownTags.length === 0) {
      const legTags = normalizeProductTags(legacy.tags);
      if (legTags.length > 0) patch.tags = legTags;
    }

    if (!normalizeProductShipping(rec.shipping)) {
      const legShipping = normalizeProductShipping(legacy.shipping);
      if (legShipping) patch.shipping = legShipping;
    }

    if (!hasUsableSeo(rec.seo) && hasUsableSeo(legacy.seo)) {
      patch.seo = normalizeProductSeo(legacy.seo);
    }

    if (rec.manageStock === undefined && typeof legacy.manageStock === 'boolean') {
      patch.manageStock = legacy.manageStock;
    }
    if (rec.hasImei === undefined && typeof legacy.hasImei === 'boolean') {
      patch.hasImei = legacy.hasImei;
    }

    if (Object.keys(patch).length === 0) return doc;
    return { ...doc, ...patch } as T;
  });
}

/**
 * Backward-compatible alias retained for existing imports across product routes.
 */
export const hydrateLegacyProductMedia = hydrateLegacyProducts;

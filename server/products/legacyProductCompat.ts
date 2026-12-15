import 'server-only';
import {
  ProductDocSchema,
  ProductOptionDocSchema,
  ProductVariantDocSchema,
  type ProductDoc as ContractProductDoc,
  type ProductOptionDoc as ContractProductOptionDoc,
  type ProductVariantDoc as ContractProductVariantDoc,
} from '@tuanmjnh/tm-data-contracts/catalog';
import { extractMediaGallery, extractMediaUrl } from '@/lib/mediaUrlExtract';
import { extractLocalizedString, normalizeLocalizedRecord } from '@/server/db/legacyCompat';

export interface NormalizedProductAttribute {
  k: string;
  v: string;
  g: string;
}

export interface NormalizedProductOption {
  title: string;
  code: string;
  values: string[];
}

export interface NormalizedProductVariant {
  sku: string;
  barcode: string;
  label: string;
  attributes: Array<{ k: string; v: string }>;
  price: number;
  compareAtPrice: number;
  costPrice: number;
  stock: number;
  thumbnail: string;
}

export interface NormalizedProductShipping {
  weight: number;
  length: number;
  width: number;
  height: number;
}

export interface NormalizedProductPriceRow {
  k: string;
  v: number;
}

export interface NormalizedProductSeo {
  metaTitle: Record<string, string>;
  metaDescription: Record<string, string>;
  keywords: string[];
}

export interface GlobalOptionLookupEntry {
  id?: string;
  code: string;
  title: string;
  values: string[];
}

export interface LegacyVariantStockLookup {
  /** Keyed by `${itemId}::${variantId}` (both lowercased strings) */
  byItemAndVariantId?: Map<string, number>;
  /** Keyed by `${itemId}::${sku}` (sku uppercased) */
  byItemAndSku?: Map<string, number>;
  /** Keyed by `${itemId}` (sum for simple items or total fallback) */
  byItemId?: Map<string, number>;
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function slugifyOptionKey(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, (ch) => (ch === 'đ' ? 'd' : 'D'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function toPositiveInt(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num);
}

function toNonNegativeInt(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num);
}

function toNonNegativeNumber(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

/**
 * Resolves effective retail & compare-at prices from canonical (`price`/`compareAtPrice`)
 * and legacy `nuxt4-cms` (`salePrice`/`basePrice`) fields.
 *
 * Legacy rule (`CATALOG_MODULE.md` §5.1): `salePrice` only wins when strictly > 0;
 * otherwise `basePrice` is the selling price. Never lets a `0` salePrice clobber `basePrice`.
 */
export function resolveLegacyPricePair(
  record: Record<string, unknown>,
  fallbackPrice = 0,
  fallbackCompareAt = 0
): { price: number; compareAtPrice: number } {
  const explicitPrice = toPositiveInt(record.price);
  const salePrice = toPositiveInt(record.salePrice);
  const basePrice = toPositiveInt(record.basePrice);
  const explicitCompare = toPositiveInt(record.compareAtPrice);

  let price = 0;
  if (explicitPrice > 0) {
    // If explicit price equals basePrice while a positive lower salePrice exists on a legacy doc,
    // keep explicitPrice (already canonical in tm-admin) unless explicitPrice wasn't set.
    price = explicitPrice;
  } else if (salePrice > 0) {
    price = salePrice;
  } else if (basePrice > 0) {
    price = basePrice;
  } else {
    price = toNonNegativeInt(fallbackPrice);
  }

  let compareAtPrice = 0;
  const hasOwnPrice = explicitPrice > 0 || salePrice > 0 || basePrice > 0;
  if (explicitCompare > 0 && explicitCompare > price) {
    compareAtPrice = explicitCompare;
  } else if (basePrice > 0 && basePrice > price) {
    compareAtPrice = basePrice;
  } else if (!hasOwnPrice && fallbackCompareAt > price) {
    compareAtPrice = toNonNegativeInt(fallbackCompareAt);
  }

  return { price, compareAtPrice };
}

export function resolveLegacyCostPrice(record: Record<string, unknown>, fallback = 0): number {
  const explicit = toPositiveInt(record.costPrice);
  if (explicit > 0) return explicit;
  const lastImport = toPositiveInt(record.lastImportPrice);
  if (lastImport > 0) return lastImport;
  const importPrice = toPositiveInt(record.importPrice);
  if (importPrice > 0) return importPrice;
  return toNonNegativeInt(fallback);
}

export function normalizeProductAttributes(raw: unknown): NormalizedProductAttribute[] {
  if (!Array.isArray(raw)) return [];
  const out: NormalizedProductAttribute[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const k = extractLocalizedString(obj.k ?? obj.key ?? obj.name ?? obj.code).trim();
    if (!k) continue;
    const v = extractLocalizedString(obj.v ?? obj.value ?? obj.label).trim();
    const g = extractLocalizedString(obj.g ?? obj.group).trim();
    out.push({ k, v, g });
  }
  return out;
}

export function normalizeVariantAttributes(rawVar: Record<string, unknown>): Array<{ k: string; v: string }> {
  const source =
    rawVar.attributes ?? rawVar.options ?? rawVar.optionValues ?? rawVar.attrs ?? null;
  const out: Array<{ k: string; v: string }> = [];
  const seenKeys = new Set<string>();

  const pushAttr = (rawKey: unknown, rawVal: unknown) => {
    const k = extractLocalizedString(rawKey).trim();
    const v = extractLocalizedString(rawVal).trim();
    if (!k || UNSAFE_KEYS.has(k)) return;
    const dedupeKey = `${k.toLowerCase()}::${v.toLowerCase()}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);
    out.push({ k, v });
  };

  if (Array.isArray(source)) {
    for (const item of source) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      pushAttr(
        obj.k ?? obj.key ?? obj.name ?? obj.code ?? obj.title ?? obj.option,
        obj.v ?? obj.value ?? obj.label
      );
    }
    return out;
  }

  if (source instanceof Map) {
    for (const [k, v] of source.entries()) {
      pushAttr(String(k), v);
    }
    return out;
  }

  if (source && typeof source === 'object') {
    for (const [k, v] of Object.entries(source as Record<string, unknown>)) {
      if (k.startsWith('$') || k.startsWith('_') || UNSAFE_KEYS.has(k)) continue;
      pushAttr(k, v);
    }
  }

  return out;
}

function extractOptionValuesList(rawValues: unknown): string[] {
  if (!Array.isArray(rawValues)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of rawValues) {
    let val = '';
    if (typeof item === 'string' || typeof item === 'number') {
      val = String(item).trim();
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      val =
        extractLocalizedString(obj.label) ||
        extractLocalizedString(obj.title) ||
        extractLocalizedString(obj.name) ||
        extractLocalizedString(obj.value);
    }
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out;
}

/**
 * Normalizes product `options[]` from canonical or legacy `nuxt4-cms` formats
 * (including localized titles, `{ label, value, meta }` value objects, option ID/code refs),
 * and backfills missing options/values directly from `variants[].attributes` when needed.
 */
export function normalizeProductOptions(
  rawOptions: unknown,
  normalizedVariants: NormalizedProductVariant[],
  globalOptionLookup?: {
    byId?: Map<string, GlobalOptionLookupEntry>;
    byCode?: Map<string, GlobalOptionLookupEntry>;
  }
): NormalizedProductOption[] {
  const byCode = new Map<string, NormalizedProductOption>();
  const order: string[] = [];

  const upsertOption = (rawTitle: string, rawCode: string, values: string[]) => {
    const title = rawTitle.trim();
    const code = (rawCode.trim() || slugifyOptionKey(title)).toLowerCase();
    if (!title && !code) return;
    const effectiveCode = code || slugifyOptionKey(title);
    if (!effectiveCode || UNSAFE_KEYS.has(effectiveCode)) return;
    const lookupMeta = globalOptionLookup?.byCode?.get(effectiveCode);
    const effectiveTitle = title || lookupMeta?.title || effectiveCode;

    let entry = byCode.get(effectiveCode);
    if (!entry) {
      entry = { title: effectiveTitle, code: effectiveCode, values: [] };
      byCode.set(effectiveCode, entry);
      order.push(effectiveCode);
    } else if (!entry.title && effectiveTitle) {
      entry.title = effectiveTitle;
    }

    const existingLower = new Set(entry.values.map((v) => v.toLowerCase()));
    for (const v of values) {
      const clean = v.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!existingLower.has(lower)) {
        existingLower.add(lower);
        entry.values.push(clean);
      }
    }
  };

  if (Array.isArray(rawOptions)) {
    for (const item of rawOptions) {
      if (typeof item === 'string') {
        const ref = item.trim();
        if (!ref) continue;
        const globalHit =
          globalOptionLookup?.byId?.get(ref) ??
          globalOptionLookup?.byCode?.get(ref.toLowerCase());
        if (globalHit) {
          upsertOption(globalHit.title, globalHit.code, globalHit.values);
        } else {
          upsertOption(ref, slugifyOptionKey(ref), []);
        }
        continue;
      }

      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;

      // Legacy reference object `{ optionId / _id, values? }`
      const refId =
        typeof obj.optionId === 'string'
          ? obj.optionId.trim()
          : obj._id !== undefined && obj._id !== null
            ? String(obj._id).trim()
            : '';
      const rawCode = extractLocalizedString(obj.code ?? obj.key ?? obj.slug).toLowerCase();
      const lookupHit =
        (refId ? globalOptionLookup?.byId?.get(refId) : undefined) ??
        (rawCode ? globalOptionLookup?.byCode?.get(rawCode) : undefined);

      const title =
        extractLocalizedString(obj.title ?? obj.name ?? obj.label) || lookupHit?.title || rawCode;
      const code = rawCode || lookupHit?.code || slugifyOptionKey(title);
      const parsedValues = extractOptionValuesList(obj.values ?? obj.items ?? obj.choices);
      const values = parsedValues.length > 0 ? parsedValues : (lookupHit?.values ?? []);

      if (title || code) {
        upsertOption(title, code, values);
      }
    }
  }

  // Ensure every attribute key/value appearing on variants is represented in `options[]`
  // so the Variants Slideover and Storefront selector always stay in sync.
  for (const variant of normalizedVariants) {
    for (const attr of variant.attributes) {
      const attrCode = slugifyOptionKey(attr.k) || attr.k.toLowerCase();
      if (!attrCode) continue;
      const lookupHit = globalOptionLookup?.byCode?.get(attrCode);
      const existingByCode = byCode.get(attrCode);
      // Match existing option by title (case-insensitive) if code differs
      let matchedCode = existingByCode ? attrCode : '';
      if (!matchedCode) {
        const lowerK = attr.k.toLowerCase();
        for (const [c, opt] of byCode.entries()) {
          if (opt.title.toLowerCase() === lowerK || c === lowerK) {
            matchedCode = c;
            break;
          }
        }
      }
      const targetCode = matchedCode || attrCode;
      const targetTitle =
        byCode.get(targetCode)?.title || lookupHit?.title || attr.k;
      upsertOption(targetTitle, targetCode, attr.v ? [attr.v] : []);
    }
  }

  return order
    .map((c) => byCode.get(c)!)
    .filter((opt) => Boolean(opt && opt.title && opt.code));
}

/**
 * Normalizes product `variants[]` from canonical or legacy `nuxt4-cms` formats.
 * Never drops a legacy variant solely because `sku` is missing (generates deterministic fallback),
 * resolves `salePrice > 0 ? salePrice : basePrice`, extracts nested media & attributes,
 * and optionally overlays authoritative legacy `inventories` per-variant stock.
 */
export function normalizeProductVariants(
  rawVariants: unknown,
  opts: {
    parentId?: string;
    parentSku?: string;
    parentPrice?: number;
    parentCompareAtPrice?: number;
    parentCostPrice?: number;
    stockLookup?: LegacyVariantStockLookup;
  } = {}
): NormalizedProductVariant[] {
  if (!Array.isArray(rawVariants) || rawVariants.length === 0) return [];

  const parentId = (opts.parentId ?? '').trim();
  const baseSku = (opts.parentSku ?? '').trim().toUpperCase() || 'SKU';
  const parentPrice = toNonNegativeInt(opts.parentPrice);
  const parentCompare = toNonNegativeInt(opts.parentCompareAtPrice);
  const parentCost = toNonNegativeInt(opts.parentCostPrice);
  const seenSkus = new Set<string>();
  const out: NormalizedProductVariant[] = [];

  for (let idx = 0; idx < rawVariants.length; idx++) {
    const raw = rawVariants[idx];
    if (!raw || typeof raw !== 'object') continue;
    const v = raw as Record<string, unknown>;

    const attrs = normalizeVariantAttributes(v);

    const rawSkuCandidate = extractLocalizedString(v.sku ?? v.code).toUpperCase();
    let sku = rawSkuCandidate || `${baseSku}-V${idx + 1}`;
    if (seenSkus.has(sku)) {
      let suffix = idx + 1;
      while (seenSkus.has(`${sku}-${suffix}`)) suffix += 1;
      sku = `${sku}-${suffix}`;
    }
    seenSkus.add(sku);

    const barcode = extractLocalizedString(v.barcode ?? v.ean ?? v.upc);
    const explicitLabel = extractLocalizedString(v.label ?? v.title ?? v.name);
    const label = explicitLabel || attrs.map((a) => a.v).filter(Boolean).join(' / ') || sku;

    const { price, compareAtPrice } = resolveLegacyPricePair(v, parentPrice, parentCompare);
    const costPrice = resolveLegacyCostPrice(v, parentCost);

    const variantIdStr = v._id !== undefined && v._id !== null ? String(v._id).trim() : '';
    let stock = toNonNegativeInt(v.stock ?? v.quantityOnHand ?? v.quantity ?? 0);
    if (stock === 0 && opts.stockLookup && parentId) {
      const fromVarId = variantIdStr
        ? opts.stockLookup.byItemAndVariantId?.get(`${parentId}::${variantIdStr}`)
        : undefined;
      const fromSku = opts.stockLookup.byItemAndSku?.get(`${parentId}::${sku}`);
      if (typeof fromVarId === 'number' && fromVarId > 0) {
        stock = toNonNegativeInt(fromVarId);
      } else if (typeof fromSku === 'number' && fromSku > 0) {
        stock = toNonNegativeInt(fromSku);
      }
    }

    const varGallery = extractMediaGallery(v.gallery ?? v.images ?? v.media);
    const thumbnail =
      extractMediaUrl(v.thumbnail) ||
      extractMediaUrl(v.image) ||
      extractMediaUrl(v.cover) ||
      varGallery[0] ||
      '';

    out.push({
      sku,
      barcode,
      label,
      attributes: attrs,
      price,
      compareAtPrice,
      costPrice,
      stock,
      thumbnail,
    });
  }

  return out;
}

export function normalizeProductShipping(raw: unknown): NormalizedProductShipping | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const weight = toNonNegativeNumber(obj.weight);
  const length = toNonNegativeNumber(obj.length);
  const width = toNonNegativeNumber(obj.width);
  const height = toNonNegativeNumber(obj.height);
  if (weight === 0 && length === 0 && width === 0 && height === 0) {
    return undefined;
  }
  return { weight, length, width, height };
}

export function normalizeProductPrices(raw: unknown): NormalizedProductPriceRow[] {
  if (!Array.isArray(raw)) return [];
  const out: NormalizedProductPriceRow[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const k = extractLocalizedString(obj.k ?? obj.key ?? obj.name ?? obj.label).trim();
    if (!k) continue;
    out.push({ k, v: toNonNegativeInt(obj.v ?? obj.value ?? obj.price) });
  }
  return out;
}

export function normalizeProductSeo(raw: unknown): NormalizedProductSeo {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    metaTitle: normalizeLocalizedRecord(obj.metaTitle ?? obj.title),
    metaDescription: normalizeLocalizedRecord(obj.metaDescription ?? obj.description),
    keywords: Array.isArray(obj.keywords)
      ? obj.keywords.map((k) => extractLocalizedString(k).trim()).filter(Boolean)
      : [],
  };
}

export function normalizeProductTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const tag = extractLocalizedString(item).trim();
    if (!tag) continue;
    const lower = tag.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(tag);
  }
  return out;
}

export function resolveLegacyProductStatus(
  rawDoc: Record<string, unknown>,
  effectiveStock: number
): 'active' | 'draft' | 'out_of_stock' {
  const rawStatus = typeof rawDoc.status === 'string' ? rawDoc.status.trim().toLowerCase() : '';
  if (rawStatus === 'draft' || rawStatus === 'archived' || rawDoc.isActive === false) {
    return 'draft';
  }
  if (rawStatus === 'out_of_stock') {
    return effectiveStock > 0 ? 'active' : 'out_of_stock';
  }
  if (rawStatus === 'active' || rawStatus === 'published') {
    return 'active';
  }
  return effectiveStock === 0 && rawDoc.manageStock === true ? 'out_of_stock' : 'active';
}

/**
 * Validates that a canonical product payload conforms to `@tuanmjnh/tm-data-contracts/catalog`
 * (`ProductDocSchema`, `ProductOptionDocSchema`, `ProductVariantDocSchema`).
 */
export function parseCanonicalProductContract(input: Record<string, unknown>): {
  ok: boolean;
  data?: ContractProductDoc;
  issues?: string[];
} {
  const res = ProductDocSchema.safeParse(input);
  if (res.success) {
    return { ok: true, data: res.data };
  }
  return {
    ok: false,
    issues: res.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
  };
}

export {
  ProductDocSchema,
  ProductOptionDocSchema,
  ProductVariantDocSchema,
  type ContractProductDoc,
  type ContractProductOptionDoc,
  type ContractProductVariantDoc,
};

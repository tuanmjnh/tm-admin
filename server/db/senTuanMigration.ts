import 'server-only';
import type { Connection } from 'mongoose';
import {
  normalizeRedirectFromPath,
  normalizeRedirectToPath,
} from '@/server/models/ContentRedirect';

export type MigrationDomainKey =
  | 'products'
  | 'suppliers'
  | 'purchase_orders'
  | 'shipping_carriers'
  | 'finance_payments'
  | 'languages'
  | 'content_redirects';

export interface DomainAuditSummary {
  domain: MigrationDomainKey;
  legacyCollection: string;
  targetCollection: string;
  legacyTotal: number;
  legacyActive: number;
  targetBefore: number;
  missingToInsert: number;
  existingToEnrich: number;
  inserted: number;
  enriched: number;
  skipped: number;
  notes: string[];
}

export interface LegacyAuditReport {
  mode: 'dry_run' | 'apply';
  executedAt: string;
  selectedDomains: MigrationDomainKey[];
  domains: DomainAuditSummary[];
  usersAudit: {
    legacyUsersCount: number;
    tmAccountsCount: number;
    unmigratedCount: number;
    note: string;
  };
  inventoriesAudit: {
    legacyInventoriesCount: number;
    stockMovementsCount: number;
    warehousesCount: number;
    note: string;
  };
  totals: {
    missingToInsert: number;
    existingToEnrich: number;
    inserted: number;
    enriched: number;
  };
}

export const ALL_MIGRATION_DOMAINS: MigrationDomainKey[] = [
  'products',
  'suppliers',
  'purchase_orders',
  'shipping_carriers',
  'finance_payments',
  'languages',
  'content_redirects',
];

function toLocMap(val: unknown): Record<string, string> {
  if (!val) return {};
  if (typeof val === 'string') {
    const t = val.trim();
    return t ? { vi: t } : {};
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim()) {
        out[k] = v.trim();
      }
    }
    return out;
  }
  return {};
}

function extractImageUrl(raw: unknown): string {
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

function extractGalleryUrls(doc: Record<string, unknown>): string[] {
  const urls: string[] = [];
  const seen = new Set<string>();
  const add = (val: unknown) => {
    const u = extractImageUrl(val);
    if (u && !seen.has(u)) {
      seen.add(u);
      urls.push(u);
    }
  };
  for (const field of ['gallery', 'images', 'photos', 'media']) {
    const list = doc[field];
    if (Array.isArray(list)) {
      for (const entry of list) add(entry);
    }
  }
  return urls;
}

function buildSlugIndex(slugObj: Record<string, string>): Array<{ locale: string; value: string }> {
  const entries: Array<{ locale: string; value: string }> = [];
  for (const [locale, value] of Object.entries(slugObj)) {
    const trimmed = value.trim();
    if (trimmed) entries.push({ locale, value: trimmed });
  }
  return entries;
}

function readFirstStr(doc: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const v = doc[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return '';
}

function mapLegacyPoStatus(
  raw: unknown
): 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s === 'draft' || s === 'new') return 'draft';
  if (s === 'partial' || s === 'partially_received') return 'partial';
  if (s === 'received' || s === 'completed' || s === 'done') return 'received';
  if (s === 'cancelled' || s === 'canceled' || s === 'rejected') return 'cancelled';
  return 'ordered';
}

function mapLegacyPaymentMethod(raw: unknown): 'cash' | 'bank_transfer' | 'card' {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('cash') || s.includes('tien_mat')) return 'cash';
  if (s.includes('card') || s.includes('pos') || s.includes('visa')) return 'card';
  return 'bank_transfer';
}

/**
 * Runs a safe, idempotent, non-destructive audit (`mode: 'dry_run'`) or migration (`mode: 'apply'`)
 * from legacy `nuxt4-cms` (`sen-tuan`) collections into canonical TM-Admin collections.
 * Never drops legacy collections and never overwrites already-populated TM-Admin fields.
 */
export async function runSenTuanMigration(
  conn: Connection,
  options: {
    mode: 'dry_run' | 'apply';
    domains?: MigrationDomainKey[];
  }
): Promise<LegacyAuditReport> {
  const db = conn.db;
  if (!db) {
    throw new Error('MongoDB database handle unavailable');
  }

  const mode = options.mode;
  const selectedDomains =
    options.domains && options.domains.length > 0 ? options.domains : ALL_MIGRATION_DOMAINS;
  const selectedSet = new Set<MigrationDomainKey>(selectedDomains);

  const existingColNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
  );
  const hasCol = (name: string) => existingColNames.has(name);

  const domains: DomainAuditSummary[] = [];

  // 1. Products (items -> products): insert missing non-deleted items + enrich empty media/SEO/variants
  if (selectedSet.has('products')) {
    const summary: DomainAuditSummary = {
      domain: 'products',
      legacyCollection: 'items',
      targetCollection: 'products',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };

    const prodCol = db.collection('products');
    summary.targetBefore = await prodCol.countDocuments({});

    if (hasCol('items')) {
      const itemsCol = db.collection('items');
      summary.legacyTotal = await itemsCol.countDocuments({});
      const legacyItems = await itemsCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyActive = legacyItems.length;
      const softDeleted = summary.legacyTotal - summary.legacyActive;
      if (softDeleted > 0) {
        summary.notes.push(`${softDeleted} soft-deleted legacy items skipped.`);
      }

      const existingProds = await prodCol.find({}).toArray();
      const prodById = new Map<string, Record<string, unknown>>();
      const prodBySku = new Map<string, Record<string, unknown>>();
      const seenSlugs = new Set<string>();
      const seenSkus = new Set<string>();

      for (const p of existingProds) {
        const rec = p as unknown as Record<string, unknown>;
        prodById.set(String(p._id), rec);
        if (typeof rec.sku === 'string' && rec.sku.trim()) {
          const upper = rec.sku.trim().toUpperCase();
          prodBySku.set(upper, rec);
          seenSkus.add(upper);
        }
        const sMap = toLocMap(rec.slug);
        for (const [loc, val] of Object.entries(sMap)) {
          seenSlugs.add(`${loc}:${val}`);
        }
      }

      const catTitleById = new Map<string, string>();
      if (hasCol('categories')) {
        const cats = await db.collection('categories').find({}).project({ name: 1 }).toArray();
        for (const c of cats) {
          const nm = toLocMap((c as unknown as Record<string, unknown>).name);
          catTitleById.set(String(c._id), nm.vi || nm.en || 'Sản phẩm');
        }
      }

      let mediaEnrichCandidates = 0;
      let seoEnrichCandidates = 0;
      let variantEnrichCandidates = 0;

      for (const rawItem of legacyItems) {
        const it = rawItem as unknown as Record<string, unknown>;
        const idStr = String(rawItem._id);
        const rawSku = String(it.sku || `SKU-${idStr.slice(-6)}`)
          .trim()
          .toUpperCase();

        const thumb =
          extractImageUrl(it.thumbnail) ||
          extractImageUrl(it.image) ||
          extractGalleryUrls(it)[0] ||
          '';
        const gallery = extractGalleryUrls(it);
        const barcode = readFirstStr(it, ['barcode', 'ean', 'upc']);
        const uom = readFirstStr(it, ['uom', 'unit']);
        const costPrice = Math.max(
          0,
          Math.round(Number(it.costPrice ?? it.lastImportPrice ?? it.importPrice ?? 0) || 0)
        );
        const rawSeo = (it.seo && typeof it.seo === 'object' ? it.seo : {}) as Record<
          string,
          unknown
        >;
        const seoMetaTitle = toLocMap(rawSeo.metaTitle ?? rawSeo.title);
        const seoMetaDesc = toLocMap(rawSeo.metaDescription ?? rawSeo.description);
        const seoKeywords = Array.isArray(rawSeo.keywords)
          ? rawSeo.keywords.map((k) => String(k).trim()).filter(Boolean)
          : [];
        const hasLegacySeo =
          Object.keys(seoMetaTitle).length > 0 ||
          Object.keys(seoMetaDesc).length > 0 ||
          seoKeywords.length > 0;

        const legacyTags = Array.isArray(it.tags)
          ? it.tags.map((t) => String(t).trim()).filter(Boolean)
          : [];

        const legacyAttrs = Array.isArray(it.attributes)
          ? it.attributes
              .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
              .map((a) => ({
                k: String(a.k ?? a.key ?? a.name ?? '').trim(),
                v: String(a.v ?? a.value ?? '').trim(),
                g: String(a.g ?? a.group ?? '').trim(),
              }))
              .filter((a) => a.k)
          : [];

        const legacyVariants = Array.isArray(it.variants)
          ? it.variants
              .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
              .map((v, idx) => {
                const vAttrs = Array.isArray(v.attributes)
                  ? v.attributes
                      .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
                      .map((a) => ({
                        k: String(a.k ?? a.key ?? '').trim(),
                        v: String(a.v ?? a.value ?? '').trim(),
                      }))
                      .filter((a) => a.k)
                  : [];
                const vSku = String(v.sku || `${rawSku}-V${idx + 1}`)
                  .trim()
                  .toUpperCase();
                return {
                  sku: vSku,
                  barcode: String(v.barcode ?? '').trim(),
                  label:
                    String(v.label ?? v.title ?? '').trim() ||
                    vAttrs.map((a) => a.v).join(' / ') ||
                    vSku,
                  attributes: vAttrs,
                  price: Math.max(
                    0,
                    Math.round(Number(v.price ?? v.salePrice ?? v.basePrice ?? 0) || 0)
                  ),
                  compareAtPrice: Math.max(
                    0,
                    Math.round(Number(v.compareAtPrice ?? v.basePrice ?? 0) || 0)
                  ),
                  costPrice: Math.max(
                    0,
                    Math.round(Number(v.costPrice ?? v.lastImportPrice ?? 0) || 0)
                  ),
                  stock: Math.max(0, Math.round(Number(v.stock ?? 0) || 0)),
                  thumbnail: extractImageUrl(v.thumbnail ?? v.image),
                };
              })
          : [];

        const existing = prodById.get(idStr) ?? prodBySku.get(rawSku);

        if (!existing) {
          summary.missingToInsert += 1;
          if (mode === 'apply') {
            const name = toLocMap(it.title ?? it.name);
            const rawSlug = toLocMap(it.slug);
            const slug: Record<string, string> = {};
            for (const [loc, val] of Object.entries(rawSlug)) {
              let candidate = val.trim();
              if (!candidate) continue;
              if (seenSlugs.has(`${loc}:${candidate}`)) {
                candidate = `${candidate}-${idStr.slice(-4)}`;
              }
              seenSlugs.add(`${loc}:${candidate}`);
              slug[loc] = candidate;
            }
            let sku = rawSku;
            if (seenSkus.has(sku)) {
              sku = `${sku}-${idStr.slice(-4).toUpperCase()}`;
            }
            seenSkus.add(sku);

            const firstCatId =
              Array.isArray(it.categories) && it.categories[0] ? String(it.categories[0]) : '';
            const sale = Number(it.salePrice || 0);
            const base = Number(it.basePrice || it.price || 0);
            const price = Math.max(0, Math.round(sale > 0 ? sale : base));
            const compareAtPrice = Math.max(0, Math.round(base));
            const stock = Math.max(0, Number(it.stock ?? 0) || 0);
            const status =
              stock === 0 && it.manageStock
                ? 'out_of_stock'
                : it.isActive === false || it.status === 'draft'
                  ? 'draft'
                  : 'active';

            await prodCol.insertOne({
              _id: rawItem._id,
              sku,
              barcode,
              uom,
              productType: legacyVariants.length > 0 ? 'variable' : 'simple',
              name,
              slug,
              slugIndex: buildSlugIndex(slug),
              description: toLocMap(it.description),
              categoryId: firstCatId,
              categoryName: catTitleById.get(firstCatId) || 'Sản phẩm',
              price,
              compareAtPrice,
              costPrice,
              stock,
              lowStockThreshold: Math.max(0, Number(it.minStock ?? 10) || 10),
              thumbnail: thumb,
              gallery,
              tags: legacyTags,
              attributes: legacyAttrs,
              options: [],
              variants: legacyVariants,
              seo: {
                metaTitle: seoMetaTitle,
                metaDescription: seoMetaDesc,
                keywords: seoKeywords,
              },
              status,
              editorPreference: 'tiptap',
              createdAt: it.createdAt ? new Date(it.createdAt as string) : new Date(),
              updatedAt: it.updatedAt ? new Date(it.updatedAt as string) : new Date(),
            });
            summary.inserted += 1;
          }
        } else {
          // Check non-destructive enrichment (only backfill empty fields)
          const patch: Record<string, unknown> = {};
          const existingThumb = extractImageUrl(existing.thumbnail);
          const existingGallery = Array.isArray(existing.gallery) ? existing.gallery : [];
          const existingVariants = Array.isArray(existing.variants) ? existing.variants : [];
          const existingAttrs = Array.isArray(existing.attributes) ? existing.attributes : [];
          const existingTags = Array.isArray(existing.tags) ? existing.tags : [];
          const existingSeo = (existing.seo && typeof existing.seo === 'object'
            ? existing.seo
            : {}) as Record<string, unknown>;
          const existingHasSeo =
            Object.keys(toLocMap(existingSeo.metaTitle)).length > 0 ||
            Object.keys(toLocMap(existingSeo.metaDescription)).length > 0 ||
            (Array.isArray(existingSeo.keywords) && existingSeo.keywords.length > 0);

          if (!existingThumb && thumb) {
            patch.thumbnail = thumb;
            mediaEnrichCandidates += 1;
          }
          if (existingGallery.length === 0 && gallery.length > 0) {
            patch.gallery = gallery;
          }
          if (!existing.barcode && barcode) patch.barcode = barcode;
          if (!existing.uom && uom) patch.uom = uom;
          if ((!existing.costPrice || Number(existing.costPrice) === 0) && costPrice > 0) {
            patch.costPrice = costPrice;
          }
          if (existingTags.length === 0 && legacyTags.length > 0) patch.tags = legacyTags;
          if (existingAttrs.length === 0 && legacyAttrs.length > 0) patch.attributes = legacyAttrs;
          if (existingVariants.length === 0 && legacyVariants.length > 0) {
            patch.variants = legacyVariants;
            patch.productType = 'variable';
            variantEnrichCandidates += 1;
          }
          if (!existingHasSeo && hasLegacySeo) {
            patch.seo = {
              metaTitle: seoMetaTitle,
              metaDescription: seoMetaDesc,
              keywords: seoKeywords,
            };
            seoEnrichCandidates += 1;
          }

          if (Object.keys(patch).length > 0) {
            summary.existingToEnrich += 1;
            if (mode === 'apply') {
              await prodCol.updateOne({ _id: existing._id as never }, { $set: patch });
              summary.enriched += 1;
            }
          } else {
            summary.skipped += 1;
          }
        }
      }

      if (mediaEnrichCandidates > 0) {
        summary.notes.push(`${mediaEnrichCandidates} products missing thumbnail from legacy items.`);
      }
      if (variantEnrichCandidates > 0) {
        summary.notes.push(`${variantEnrichCandidates} products missing legacy variants.`);
      }
      if (seoEnrichCandidates > 0) {
        summary.notes.push(`${seoEnrichCandidates} products missing legacy SEO metadata.`);
      }
    }

    domains.push(summary);
  }

  // 2. Suppliers (crm_suppliers -> suppliers)
  if (selectedSet.has('suppliers')) {
    const summary: DomainAuditSummary = {
      domain: 'suppliers',
      legacyCollection: 'crm_suppliers',
      targetCollection: 'suppliers',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };
    const supCol = db.collection('suppliers');
    summary.targetBefore = await supCol.countDocuments({});

    if (hasCol('crm_suppliers')) {
      const legacyCol = db.collection('crm_suppliers');
      summary.legacyTotal = await legacyCol.countDocuments({});
      const legacyDocs = await legacyCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyActive = legacyDocs.length;

      const existingDocs = await supCol.find({}).toArray();
      const existingIds = new Set(existingDocs.map((d) => String(d._id)));
      const existingCodes = new Set(
        existingDocs
          .map((d) => String((d as unknown as Record<string, unknown>).supplierCode ?? '').toUpperCase())
          .filter(Boolean)
      );
      const existingNames = new Set(
        existingDocs
          .map((d) => String((d as unknown as Record<string, unknown>).name ?? '').trim().toLowerCase())
          .filter(Boolean)
      );

      for (const rawDoc of legacyDocs) {
        const doc = rawDoc as unknown as Record<string, unknown>;
        const idStr = String(rawDoc._id);
        const name =
          readFirstStr(doc, ['name', 'title', 'companyName']) || `NCC ${idStr.slice(-4).toUpperCase()}`;
        let code = (
          readFirstStr(doc, ['supplierCode', 'code']) || `SUP-${idStr.slice(-6)}`
        ).toUpperCase();

        if (existingIds.has(idStr) || existingCodes.has(code) || existingNames.has(name.toLowerCase())) {
          summary.skipped += 1;
          continue;
        }

        summary.missingToInsert += 1;
        if (mode === 'apply') {
          if (existingCodes.has(code)) code = `${code}-${idStr.slice(-4).toUpperCase()}`;
          existingCodes.add(code);
          existingNames.add(name.toLowerCase());
          await supCol.insertOne({
            _id: rawDoc._id,
            supplierCode: code,
            name,
            contactName: readFirstStr(doc, ['contactName', 'contactPerson', 'representative']),
            phone: readFirstStr(doc, ['phone', 'mobile', 'tel']),
            email: readFirstStr(doc, ['email']).toLowerCase(),
            taxCode: readFirstStr(doc, ['taxCode', 'taxId', 'mst']),
            address: readFirstStr(doc, ['address', 'fullAddress']),
            debtBalance: Math.max(0, Math.round(Number(doc.debtBalance ?? doc.debt ?? 0) || 0)),
            note: readFirstStr(doc, ['note', 'description']),
            active: doc.active !== false && doc.isActive !== false,
            createdAt: doc.createdAt ? new Date(doc.createdAt as string) : new Date(),
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string) : new Date(),
          });
          summary.inserted += 1;
        }
      }
    }
    domains.push(summary);
  }

  // 3. Purchase Orders (crm_purchase_orders -> purchase_orders)
  if (selectedSet.has('purchase_orders')) {
    const summary: DomainAuditSummary = {
      domain: 'purchase_orders',
      legacyCollection: 'crm_purchase_orders',
      targetCollection: 'purchase_orders',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };
    const poCol = db.collection('purchase_orders');
    summary.targetBefore = await poCol.countDocuments({});

    if (hasCol('crm_purchase_orders')) {
      const legacyCol = db.collection('crm_purchase_orders');
      summary.legacyTotal = await legacyCol.countDocuments({});
      const legacyDocs = await legacyCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyActive = legacyDocs.length;

      const existingDocs = await poCol.find({}).toArray();
      const existingIds = new Set(existingDocs.map((d) => String(d._id)));
      const existingCodes = new Set(
        existingDocs
          .map((d) => String((d as unknown as Record<string, unknown>).poCode ?? '').toUpperCase())
          .filter(Boolean)
      );

      for (const rawDoc of legacyDocs) {
        const doc = rawDoc as unknown as Record<string, unknown>;
        const idStr = String(rawDoc._id);
        let poCode = (
          readFirstStr(doc, ['poCode', 'code', 'orderCode']) || `PO-${idStr.slice(-6)}`
        ).toUpperCase();

        if (existingIds.has(idStr) || existingCodes.has(poCode)) {
          summary.skipped += 1;
          continue;
        }

        summary.missingToInsert += 1;
        if (mode === 'apply') {
          if (existingCodes.has(poCode)) poCode = `${poCode}-${idStr.slice(-4).toUpperCase()}`;
          existingCodes.add(poCode);
          const rawLines = Array.isArray(doc.items)
            ? doc.items
            : Array.isArray(doc.lines)
              ? doc.lines
              : [];
          const items = rawLines
            .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
            .map((l) => {
              const qty = Math.max(1, Math.round(Number(l.quantity ?? l.qty ?? 1) || 1));
              const unitCost = Math.max(
                0,
                Math.round(Number(l.unitCost ?? l.costPrice ?? l.price ?? 0) || 0)
              );
              const lineTotal = Math.max(
                0,
                Math.round(Number(l.lineTotal ?? l.total ?? qty * unitCost) || 0)
              );
              return {
                productId: l.productId ? String(l.productId) : l.itemId ? String(l.itemId) : '',
                sku: String(l.sku ?? '').trim().toUpperCase(),
                productName: readFirstStr(l, ['productName', 'title', 'name']) || 'Sản phẩm nhập',
                quantity: qty,
                receivedQuantity: Math.max(
                  0,
                  Math.round(Number(l.receivedQuantity ?? l.receivedQty ?? 0) || 0)
                ),
                unitCost,
                lineTotal,
              };
            });
          const computedTotal = items.reduce((acc, i) => acc + i.lineTotal, 0);
          const total = Math.max(
            0,
            Math.round(Number(doc.total ?? doc.totalAmount ?? doc.grandTotal ?? computedTotal) || 0)
          );
          const status = mapLegacyPoStatus(doc.status);

          await poCol.insertOne({
            _id: rawDoc._id,
            poCode,
            supplierId: doc.supplierId ? String(doc.supplierId) : '',
            supplierName:
              readFirstStr(doc, ['supplierName', 'vendorName']) || 'Nhà cung cấp (Legacy)',
            warehouseId: doc.warehouseId ? String(doc.warehouseId) : '',
            warehouseName: readFirstStr(doc, ['warehouseName']),
            items,
            total,
            status,
            receivedAt: doc.receivedAt ? new Date(doc.receivedAt as string) : null,
            note: readFirstStr(doc, ['note', 'notes']),
            createdAt: doc.createdAt ? new Date(doc.createdAt as string) : new Date(),
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string) : new Date(),
          });
          summary.inserted += 1;
        }
      }
    }
    domains.push(summary);
  }

  // 4. Shipping Carriers (crm_shipping_carriers -> shipping_carriers)
  if (selectedSet.has('shipping_carriers')) {
    const summary: DomainAuditSummary = {
      domain: 'shipping_carriers',
      legacyCollection: 'crm_shipping_carriers',
      targetCollection: 'shipping_carriers',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };
    const carrierCol = db.collection('shipping_carriers');
    summary.targetBefore = await carrierCol.countDocuments({});

    if (hasCol('crm_shipping_carriers')) {
      const legacyCol = db.collection('crm_shipping_carriers');
      summary.legacyTotal = await legacyCol.countDocuments({});
      const legacyDocs = await legacyCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyActive = legacyDocs.length;

      const existingDocs = await carrierCol.find({}).toArray();
      const existingCodes = new Set(
        existingDocs
          .map((d) => String((d as unknown as Record<string, unknown>).code ?? '').toLowerCase())
          .filter(Boolean)
      );

      for (const rawDoc of legacyDocs) {
        const doc = rawDoc as unknown as Record<string, unknown>;
        const idStr = String(rawDoc._id);
        const code = (
          readFirstStr(doc, ['code', 'carrierCode', 'provider']) || `carrier-${idStr.slice(-4)}`
        ).toLowerCase();

        if (existingCodes.has(code)) {
          summary.skipped += 1;
          continue;
        }

        summary.missingToInsert += 1;
        if (mode === 'apply') {
          existingCodes.add(code);
          const title = readFirstStr(doc, ['title', 'name']) || code.toUpperCase();
          await carrierCol.insertOne({
            _id: rawDoc._id,
            code,
            title,
            logo: extractImageUrl(doc.logo),
            environment: doc.environment === 'production' ? 'production' : 'sandbox',
            isConnected: false,
            isActive: doc.isActive !== false && doc.active !== false,
            isDefault: Boolean(doc.isDefault),
            rateCard: {
              baseFee: Math.max(0, Math.round(Number(doc.baseFee ?? 30000) || 30000)),
              perKgFee: Math.max(0, Math.round(Number(doc.perKgFee ?? 5000) || 5000)),
              codFeePercent: Math.max(0, Number(doc.codFeePercent ?? 1) || 1),
              freeShipThreshold: Math.max(0, Math.round(Number(doc.freeShipThreshold ?? 0) || 0)),
              estimatedDaysMin: 1,
              estimatedDaysMax: 3,
            },
            settings: {
              defaultServiceCode: 'STANDARD',
              payer: 'shop',
              autoCompleteOrderOnDelivered: true,
              defaultNote: readFirstStr(doc, ['note']),
            },
            credentials: {
              username: '',
              passwordEncrypted: '',
              appId: '',
              appSecretEncrypted: '',
              customerCode: '',
              accessTokenEncrypted: '',
              webhookSecretEncrypted: '',
            },
            webhookUrlPath: `/api/v1/webhooks/shipping/${code}`,
            createdAt: doc.createdAt ? new Date(doc.createdAt as string) : new Date(),
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string) : new Date(),
          });
          summary.inserted += 1;
        }
      }
      if (summary.missingToInsert > 0) {
        summary.notes.push(
          'Legacy carrier credentials are never copied in plaintext; re-enter API keys in Shipping settings.'
        );
      }
    }
    domains.push(summary);
  }

  // 5. Finance Payments (crm_payments -> finance_transactions)
  if (selectedSet.has('finance_payments')) {
    const summary: DomainAuditSummary = {
      domain: 'finance_payments',
      legacyCollection: 'crm_payments',
      targetCollection: 'finance_transactions',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };
    const finCol = db.collection('finance_transactions');
    summary.targetBefore = await finCol.countDocuments({});

    if (hasCol('crm_payments')) {
      const legacyCol = db.collection('crm_payments');
      summary.legacyTotal = await legacyCol.countDocuments({});
      const legacyDocs = await legacyCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyActive = legacyDocs.length;

      const existingDocs = await finCol.find({}).toArray();
      const existingIds = new Set(existingDocs.map((d) => String(d._id)));
      const existingCodes = new Set(
        existingDocs
          .map((d) => String((d as unknown as Record<string, unknown>).txCode ?? '').toUpperCase())
          .filter(Boolean)
      );

      for (const rawDoc of legacyDocs) {
        const doc = rawDoc as unknown as Record<string, unknown>;
        const idStr = String(rawDoc._id);
        let txCode = (
          readFirstStr(doc, ['txCode', 'code', 'paymentCode']) || `TC-LEG-${idStr.slice(-6)}`
        ).toUpperCase();

        if (existingIds.has(idStr) || existingCodes.has(txCode)) {
          summary.skipped += 1;
          continue;
        }

        summary.missingToInsert += 1;
        if (mode === 'apply') {
          if (existingCodes.has(txCode)) txCode = `${txCode}-${idStr.slice(-4).toUpperCase()}`;
          existingCodes.add(txCode);
          const rawType = String(doc.type ?? doc.direction ?? 'income').toLowerCase();
          const type: 'income' | 'expense' =
            rawType.includes('expense') || rawType.includes('out') || rawType.includes('chi')
              ? 'expense'
              : 'income';
          const amount = Math.max(0, Math.round(Number(doc.amount ?? doc.total ?? 0) || 0));
          await finCol.insertOne({
            _id: rawDoc._id,
            txCode,
            type,
            category: readFirstStr(doc, ['category']) || (type === 'income' ? 'Thu bán hàng' : 'Chi mua hàng'),
            amount,
            paymentMethod: mapLegacyPaymentMethod(doc.paymentMethod ?? doc.method),
            referenceCode: readFirstStr(doc, ['referenceCode', 'orderCode', 'poCode']),
            counterparty: readFirstStr(doc, ['counterparty', 'customerName', 'supplierName']),
            status: String(doc.status ?? '').toLowerCase() === 'pending' ? 'pending' : 'completed',
            note: readFirstStr(doc, ['note', 'description']),
            txDate: doc.txDate
              ? new Date(doc.txDate as string)
              : doc.paidAt
                ? new Date(doc.paidAt as string)
                : doc.createdAt
                  ? new Date(doc.createdAt as string)
                  : new Date(),
            createdAt: doc.createdAt ? new Date(doc.createdAt as string) : new Date(),
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string) : new Date(),
          });
          summary.inserted += 1;
        }
      }
    }
    domains.push(summary);
  }

  // 6. Languages (ensure official `vi` and `en` rows exist in `languages` collection)
  if (selectedSet.has('languages')) {
    const summary: DomainAuditSummary = {
      domain: 'languages',
      legacyCollection: 'system_configs',
      targetCollection: 'languages',
      legacyTotal: 2,
      legacyActive: 2,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };
    const langCol = db.collection('languages');
    summary.targetBefore = await langCol.countDocuments({});

    const defaults = [
      { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', enabled: true, isDefault: true },
      { code: 'en', name: 'English', nativeName: 'English', enabled: true, isDefault: false },
    ];
    for (const lang of defaults) {
      const exists = await langCol.findOne({ code: lang.code });
      if (exists) {
        summary.skipped += 1;
      } else {
        summary.missingToInsert += 1;
        if (mode === 'apply') {
          await langCol.insertOne({
            ...lang,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
          summary.inserted += 1;
        }
      }
    }
    if (summary.missingToInsert > 0) {
      summary.notes.push('Creates official vi/en records so Languages stops relying on fallback.');
    }
    domains.push(summary);
  }

  // 7. Content Redirects (in-place non-destructive normalization for canonical `fromPath`/`toPath`)
  if (selectedSet.has('content_redirects')) {
    const summary: DomainAuditSummary = {
      domain: 'content_redirects',
      legacyCollection: 'content_redirects',
      targetCollection: 'content_redirects',
      legacyTotal: 0,
      legacyActive: 0,
      targetBefore: 0,
      missingToInsert: 0,
      existingToEnrich: 0,
      inserted: 0,
      enriched: 0,
      skipped: 0,
      notes: [],
    };

    if (hasCol('content_redirects')) {
      const redCol = db.collection('content_redirects');
      const allDocs = await redCol.find({ isDeleted: { $ne: true } }).toArray();
      summary.legacyTotal = allDocs.length;
      summary.legacyActive = allDocs.length;
      summary.targetBefore = allDocs.length;

      for (const rawDoc of allDocs) {
        const doc = rawDoc as unknown as Record<string, unknown>;
        const rawFrom = readFirstStr(doc, [
          'fromPath',
          'from',
          'source',
          'oldPath',
          'oldUrl',
          'sourcePath',
          'path',
        ]);
        const rawTo = readFirstStr(doc, [
          'toPath',
          'to',
          'target',
          'newPath',
          'newUrl',
          'targetPath',
          'destination',
        ]);
        const normFrom = normalizeRedirectFromPath(rawFrom);
        const normTo = normalizeRedirectToPath(rawTo);
        const needsCanonical =
          Boolean(normFrom && normTo) &&
          (doc.fromPath !== normFrom ||
            doc.toPath !== normTo ||
            typeof doc.statusCode !== 'number' ||
            typeof doc.active !== 'boolean');

        if (needsCanonical) {
          summary.existingToEnrich += 1;
          if (mode === 'apply') {
            const rawCode = Number(doc.statusCode ?? doc.code ?? doc.httpStatus ?? 301);
            const statusCode =
              rawCode === 301 || rawCode === 302 || rawCode === 307 || rawCode === 308
                ? rawCode
                : 301;
            const active =
              typeof doc.active === 'boolean'
                ? doc.active
                : typeof doc.isActive === 'boolean'
                  ? doc.isActive
                  : doc.enabled !== false;

            await redCol.updateOne(
              { _id: rawDoc._id },
              {
                $set: {
                  fromPath: normFrom,
                  toPath: normTo,
                  statusCode,
                  matchType: doc.matchType === 'prefix' ? 'prefix' : 'exact',
                  active,
                },
              }
            );
            summary.enriched += 1;
          }
        } else {
          summary.skipped += 1;
        }
      }
      if (summary.existingToEnrich > 0) {
        summary.notes.push(
          'Adds canonical fromPath/toPath/statusCode/active aliases while keeping legacy fields untouched.'
        );
      }
    }
    domains.push(summary);
  }

  // Audits (read-only informational checks for sensitive domains)
  const [legacyUsersCount, tmAccountsCount, legacyInvCount, movementsCount, warehousesCount] =
    await Promise.all([
      hasCol('users') ? db.collection('users').countDocuments({ isDeleted: { $ne: true } }) : 0,
      db.collection('accounts').countDocuments({}),
      hasCol('crm_inventories')
        ? db.collection('crm_inventories').countDocuments({})
        : hasCol('inventories')
          ? db.collection('inventories').countDocuments({})
          : 0,
      db.collection('stock_movements').countDocuments({}),
      db.collection('warehouses').countDocuments({}),
    ]);

  const totals = domains.reduce(
    (acc, d) => ({
      missingToInsert: acc.missingToInsert + d.missingToInsert,
      existingToEnrich: acc.existingToEnrich + d.existingToEnrich,
      inserted: acc.inserted + d.inserted,
      enriched: acc.enriched + d.enriched,
    }),
    { missingToInsert: 0, existingToEnrich: 0, inserted: 0, enriched: 0 }
  );

  return {
    mode,
    executedAt: new Date().toISOString(),
    selectedDomains,
    domains,
    usersAudit: {
      legacyUsersCount,
      tmAccountsCount,
      unmigratedCount: Math.max(0, legacyUsersCount - tmAccountsCount),
      note: 'Legacy user passwords are not auto-copied; provision active staff accounts with fresh passwords in Settings -> Accounts.',
    },
    inventoriesAudit: {
      legacyInventoriesCount: legacyInvCount,
      stockMovementsCount: movementsCount,
      warehousesCount,
      note: 'Verify per-warehouse stock counts in Inventory before retiring legacy nuxt4-cms.',
    },
    totals,
  };
}

#!/usr/bin/env node
/**
 * Cross-platform, idempotent, non-destructive migration & audit script for `sen-tuan` (nuxt4-cms -> TM-Admin).
 *
 * Usage:
 *   node scripts/migrate-from-sentuan.mjs              # Safe dry-run audit (default, writes nothing)
 *   node scripts/migrate-from-sentuan.mjs --apply      # Apply additive migration & backfill empty fields
 *   node scripts/migrate-from-sentuan.mjs --domains=products,suppliers,languages --apply
 *
 * Reads MONGODB_URI and MONGODB_DB_NAME from process.env, .env, or .env.local (never hardcoded paths).
 */

import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const ALL_DOMAINS = [
  'categories',
  'products',
  'contents',
  'suppliers',
  'purchase_orders',
  'shipping_carriers',
  'finance_payments',
  'languages',
  'content_redirects',
];

function loadEnvFiles() {
  const env = {};
  const cwd = process.cwd();
  for (const rel of ['.env', '.env.local']) {
    const filePath = path.join(cwd, rel);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
      const idx = trimmed.indexOf('=');
      const key = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
      env[key] = value;
    }
  }
  return env;
}

function parseArgs(argv) {
  const apply = argv.includes('--apply');
  const dryRun = !apply || argv.includes('--dry-run');
  const domainArg = argv.find((a) => a.startsWith('--domains='));
  const selectedDomains = domainArg
    ? domainArg
        .slice('--domains='.length)
        .split(',')
        .map((s) => s.trim())
        .filter((s) => ALL_DOMAINS.includes(s))
    : ALL_DOMAINS;
  return { mode: dryRun ? 'dry_run' : 'apply', selectedDomains };
}

function toLocMap(val) {
  if (!val) return {};
  if (typeof val === 'string') {
    const t = val.trim();
    return t ? { vi: t } : {};
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (typeof v === 'string' && v.trim()) out[k] = v.trim();
    }
    return out;
  }
  return {};
}

function buildSlugIndex(slugObj) {
  const entries = [];
  for (const [locale, value] of Object.entries(slugObj)) {
    const trimmed = String(value || '').trim();
    if (trimmed) entries.push({ locale, value: trimmed });
  }
  return entries;
}

function extractImageUrl(raw) {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    for (const key of ['secure_url', 'url', 'src', 'path']) {
      if (typeof raw[key] === 'string' && raw[key].trim()) return raw[key].trim();
    }
  }
  return '';
}

function extractGalleryUrls(doc) {
  const urls = [];
  const seen = new Set();
  for (const field of ['gallery', 'images', 'photos', 'media']) {
    const list = doc[field];
    if (!Array.isArray(list)) continue;
    for (const entry of list) {
      const u = extractImageUrl(entry);
      if (u && !seen.has(u)) {
        seen.add(u);
        urls.push(u);
      }
    }
  }
  return urls;
}

function readFirstStr(doc, keys) {
  for (const key of keys) {
    if (typeof doc[key] === 'string' && doc[key].trim()) return doc[key].trim();
  }
  return '';
}

function normalizeFromPath(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  let p = trimmed;
  if (/^https?:\/\//i.test(p)) {
    try {
      const parsed = new URL(p);
      p = `${parsed.pathname}${parsed.search}`;
    } catch {
      return '';
    }
  }
  p = p.replace(/^\/+/, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.replace(/\/+$/, '');
  return p;
}

function normalizeToPath(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  let p = trimmed.replace(/^\/+/, '/');
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.replace(/\/+$/, '');
  return p;
}

const fileEnv = loadEnvFiles();
const uri = process.env.MONGODB_URI || fileEnv.MONGODB_URI;
const dbName = process.env.MONGODB_DB_NAME || fileEnv.MONGODB_DB_NAME || 'sen-tuan';

if (!uri) {
  console.error('Error: MONGODB_URI is not set in environment, .env, or .env.local.');
  process.exit(1);
}

const { mode, selectedDomains } = parseArgs(process.argv.slice(2));
const selected = new Set(selectedDomains);

const conn = await mongoose
  .createConnection(uri, { dbName, serverSelectionTimeoutMS: 8000 })
  .asPromise();

try {
  const db = conn.db;
  const colNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name)
  );
  const hasCol = (name) => colNames.has(name);

  const report = {
    mode,
    dbName,
    executedAt: new Date().toISOString(),
    domains: {},
  };

  // 1. Categories
  if (selected.has('categories')) {
    const catCol = db.collection('categories');
    const existingIds = new Set(
      (await catCol.find({}).project({ _id: 1 }).toArray()).map((d) => String(d._id))
    );
    let missing = 0;
    let inserted = 0;
    for (const [legacyCol, type, prefix] of [
      ['item_categories', 'product', 'prod'],
      ['content_categories', 'post', 'post'],
    ]) {
      if (!hasCol(legacyCol)) continue;
      const docs = await db.collection(legacyCol).find({ isDeleted: { $ne: true } }).toArray();
      for (const c of docs) {
        if (existingIds.has(String(c._id))) continue;
        missing += 1;
        if (mode === 'apply') {
          const name = toLocMap(c.title ?? c.name);
          const slug = toLocMap(c.slug);
          await catCol.insertOne({
            _id: c._id,
            name,
            slug,
            slugIndex: buildSlugIndex(slug),
            type,
            siteId: c.siteId || 'sentuan',
            key: `${prefix}-${slug.vi || slug.en || String(c._id)}`,
            parentId: c.pid ? String(c.pid) : null,
            sortOrder: Number(c.sort ?? c.displayOrder ?? 0) || 0,
            active: c.active !== false && c.isActive !== false,
            createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
            updatedAt: c.updatedAt ? new Date(c.updatedAt) : new Date(),
          });
          inserted += 1;
        }
      }
    }
    report.domains.categories = { existing: existingIds.size, missing, inserted };
  }

  // 2. Products (items -> products) + non-destructive backfill of thumbnail/gallery/variants/SEO
  if (selected.has('products') && hasCol('items')) {
    const prodCol = db.collection('products');
    const legacyItems = await db.collection('items').find({ isDeleted: { $ne: true } }).toArray();
    const existingProds = await prodCol.find({}).toArray();
    const prodById = new Map(existingProds.map((p) => [String(p._id), p]));
    const seenSkus = new Set(existingProds.map((p) => String(p.sku || '').toUpperCase()).filter(Boolean));
    let missing = 0;
    let toEnrich = 0;
    let inserted = 0;
    let enriched = 0;

    for (const it of legacyItems) {
      const idStr = String(it._id);
      const existing = prodById.get(idStr);
      const thumb = extractImageUrl(it.thumbnail) || extractImageUrl(it.image) || extractGalleryUrls(it)[0] || '';
      const gallery = extractGalleryUrls(it);
      const barcode = readFirstStr(it, ['barcode', 'ean', 'upc']);
      const uom = readFirstStr(it, ['uom', 'unit']);
      const costPrice = Math.max(0, Math.round(Number(it.costPrice ?? it.lastImportPrice ?? 0) || 0));
      const rawSeo = it.seo && typeof it.seo === 'object' ? it.seo : {};
      const seo = {
        metaTitle: toLocMap(rawSeo.metaTitle ?? rawSeo.title),
        metaDescription: toLocMap(rawSeo.metaDescription ?? rawSeo.description),
        keywords: Array.isArray(rawSeo.keywords) ? rawSeo.keywords.map((k) => String(k).trim()).filter(Boolean) : [],
      };
      const hasSeo =
        Object.keys(seo.metaTitle).length > 0 ||
        Object.keys(seo.metaDescription).length > 0 ||
        seo.keywords.length > 0;

      if (!existing) {
        missing += 1;
        if (mode === 'apply') {
          let sku = String(it.sku || `SKU-${idStr.slice(-6)}`).trim().toUpperCase();
          if (seenSkus.has(sku)) sku = `${sku}-${idStr.slice(-4).toUpperCase()}`;
          seenSkus.add(sku);
          const name = toLocMap(it.title ?? it.name);
          const slug = toLocMap(it.slug);
          const sale = Number(it.salePrice || 0);
          const base = Number(it.basePrice || it.price || 0);
          await prodCol.insertOne({
            _id: it._id,
            sku,
            barcode,
            uom,
            productType: Array.isArray(it.variants) && it.variants.length > 0 ? 'variable' : 'simple',
            name,
            slug,
            slugIndex: buildSlugIndex(slug),
            description: toLocMap(it.description),
            categoryId: Array.isArray(it.categories) && it.categories[0] ? String(it.categories[0]) : '',
            categoryName: 'Sản phẩm',
            price: Math.max(0, Math.round(sale > 0 ? sale : base)),
            compareAtPrice: Math.max(0, Math.round(base)),
            costPrice,
            stock: Math.max(0, Number(it.stock ?? 0) || 0),
            lowStockThreshold: Math.max(0, Number(it.minStock ?? 10) || 10),
            thumbnail: thumb,
            gallery,
            seo,
            status: it.isActive === false || it.status === 'draft' ? 'draft' : 'active',
            editorPreference: 'tiptap',
            createdAt: it.createdAt ? new Date(it.createdAt) : new Date(),
            updatedAt: it.updatedAt ? new Date(it.updatedAt) : new Date(),
          });
          inserted += 1;
        }
      } else {
        const patch = {};
        if (!extractImageUrl(existing.thumbnail) && thumb) patch.thumbnail = thumb;
        if ((!Array.isArray(existing.gallery) || existing.gallery.length === 0) && gallery.length > 0) {
          patch.gallery = gallery;
        }
        if (!existing.barcode && barcode) patch.barcode = barcode;
        if (!existing.uom && uom) patch.uom = uom;
        if ((!existing.costPrice || Number(existing.costPrice) === 0) && costPrice > 0) {
          patch.costPrice = costPrice;
        }
        const exSeo = existing.seo && typeof existing.seo === 'object' ? existing.seo : {};
        const exHasSeo =
          Object.keys(toLocMap(exSeo.metaTitle)).length > 0 ||
          Object.keys(toLocMap(exSeo.metaDescription)).length > 0;
        if (!exHasSeo && hasSeo) patch.seo = seo;

        if (Object.keys(patch).length > 0) {
          toEnrich += 1;
          if (mode === 'apply') {
            await prodCol.updateOne({ _id: existing._id }, { $set: patch });
            enriched += 1;
          }
        }
      }
    }
    report.domains.products = {
      legacyActive: legacyItems.length,
      existing: existingProds.length,
      missing,
      toEnrich,
      inserted,
      enriched,
    };
  }

  // 3. Suppliers
  if (selected.has('suppliers') && hasCol('crm_suppliers')) {
    const supCol = db.collection('suppliers');
    const legacy = await db.collection('crm_suppliers').find({ isDeleted: { $ne: true } }).toArray();
    const existing = await supCol.find({}).toArray();
    const existingIds = new Set(existing.map((d) => String(d._id)));
    const existingNames = new Set(existing.map((d) => String(d.name || '').trim().toLowerCase()));
    let missing = 0;
    let inserted = 0;
    for (const s of legacy) {
      const idStr = String(s._id);
      const name = readFirstStr(s, ['name', 'title', 'companyName']) || `NCC ${idStr.slice(-4)}`;
      if (existingIds.has(idStr) || existingNames.has(name.toLowerCase())) continue;
      missing += 1;
      if (mode === 'apply') {
        await supCol.insertOne({
          _id: s._id,
          supplierCode: (readFirstStr(s, ['supplierCode', 'code']) || `SUP-${idStr.slice(-6)}`).toUpperCase(),
          name,
          contactName: readFirstStr(s, ['contactName', 'contactPerson']),
          phone: readFirstStr(s, ['phone', 'mobile']),
          email: readFirstStr(s, ['email']).toLowerCase(),
          taxCode: readFirstStr(s, ['taxCode', 'mst']),
          address: readFirstStr(s, ['address']),
          debtBalance: Math.max(0, Math.round(Number(s.debtBalance ?? s.debt ?? 0) || 0)),
          note: readFirstStr(s, ['note']),
          active: s.active !== false && s.isActive !== false,
          createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
          updatedAt: s.updatedAt ? new Date(s.updatedAt) : new Date(),
        });
        inserted += 1;
      }
    }
    report.domains.suppliers = { legacyActive: legacy.length, existing: existing.length, missing, inserted };
  }

  // 4. Purchase Orders
  if (selected.has('purchase_orders') && hasCol('crm_purchase_orders')) {
    const poCol = db.collection('purchase_orders');
    const legacy = await db.collection('crm_purchase_orders').find({ isDeleted: { $ne: true } }).toArray();
    const existing = await poCol.find({}).toArray();
    const existingIds = new Set(existing.map((d) => String(d._id)));
    const existingCodes = new Set(existing.map((d) => String(d.poCode || '').toUpperCase()));
    let missing = 0;
    let inserted = 0;
    for (const po of legacy) {
      const idStr = String(po._id);
      const code = (readFirstStr(po, ['poCode', 'code']) || `PO-${idStr.slice(-6)}`).toUpperCase();
      if (existingIds.has(idStr) || existingCodes.has(code)) continue;
      missing += 1;
      if (mode === 'apply') {
        await poCol.insertOne({
          _id: po._id,
          poCode: code,
          supplierId: po.supplierId ? String(po.supplierId) : '',
          supplierName: readFirstStr(po, ['supplierName', 'vendorName']) || 'Nhà cung cấp (Legacy)',
          warehouseId: po.warehouseId ? String(po.warehouseId) : '',
          warehouseName: readFirstStr(po, ['warehouseName']),
          items: Array.isArray(po.items) ? po.items : [],
          total: Math.max(0, Math.round(Number(po.total ?? po.totalAmount ?? 0) || 0)),
          status: ['draft', 'ordered', 'partial', 'received', 'cancelled'].includes(String(po.status))
            ? String(po.status)
            : 'ordered',
          receivedAt: po.receivedAt ? new Date(po.receivedAt) : null,
          note: readFirstStr(po, ['note']),
          createdAt: po.createdAt ? new Date(po.createdAt) : new Date(),
          updatedAt: po.updatedAt ? new Date(po.updatedAt) : new Date(),
        });
        inserted += 1;
      }
    }
    report.domains.purchase_orders = { legacyActive: legacy.length, existing: existing.length, missing, inserted };
  }

  // 5. Languages
  if (selected.has('languages')) {
    const langCol = db.collection('languages');
    let missing = 0;
    let inserted = 0;
    for (const lang of [
      { code: 'vi', name: 'Tiếng Việt', nativeName: 'Tiếng Việt', enabled: true, isDefault: true },
      { code: 'en', name: 'English', nativeName: 'English', enabled: true, isDefault: false },
    ]) {
      const exists = await langCol.findOne({ code: lang.code });
      if (!exists) {
        missing += 1;
        if (mode === 'apply') {
          await langCol.insertOne({ ...lang, createdAt: new Date(), updatedAt: new Date() });
          inserted += 1;
        }
      }
    }
    report.domains.languages = { missing, inserted };
  }

  // 6. Content Redirects canonical normalization (non-destructive)
  if (selected.has('content_redirects') && hasCol('content_redirects')) {
    const redCol = db.collection('content_redirects');
    const docs = await redCol.find({ isDeleted: { $ne: true } }).toArray();
    let toNormalize = 0;
    let normalized = 0;
    for (const d of docs) {
      const fromPath = normalizeFromPath(
        readFirstStr(d, ['fromPath', 'from', 'source', 'oldPath', 'oldUrl', 'path'])
      );
      const toPath = normalizeToPath(
        readFirstStr(d, ['toPath', 'to', 'target', 'newPath', 'newUrl', 'destination'])
      );
      if (
        fromPath &&
        toPath &&
        (d.fromPath !== fromPath || d.toPath !== toPath || typeof d.statusCode !== 'number')
      ) {
        toNormalize += 1;
        if (mode === 'apply') {
          const rawCode = Number(d.statusCode ?? d.code ?? 301);
          const statusCode = [301, 302, 307, 308].includes(rawCode) ? rawCode : 301;
          await redCol.updateOne(
            { _id: d._id },
            {
              $set: {
                fromPath,
                toPath,
                statusCode,
                matchType: d.matchType === 'prefix' ? 'prefix' : 'exact',
                active: typeof d.active === 'boolean' ? d.active : d.isActive !== false,
              },
            }
          );
          normalized += 1;
        }
      }
    }
    report.domains.content_redirects = { total: docs.length, toNormalize, normalized };
  }

  console.log(JSON.stringify(report, null, 2));
} finally {
  await conn.close();
}

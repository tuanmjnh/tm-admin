#!/usr/bin/env node
/**
 * Backfills canonical `products` documents from the legacy `items` collection
 * using the shared `_id`. Only fills missing fields; never overwrites data.
 *
 * Usage:
 *   node scripts/backfill-legacy-product-media.mjs --uri=mongodb://localhost:27017/tm-admin
 *   node scripts/backfill-legacy-product-media.mjs --uri=... --apply
 */
import mongoose from 'mongoose';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const uriArg = args.find((arg) => arg.startsWith('--uri='));
const uri = uriArg ? uriArg.slice(6) : '';

if (!uri) {
  console.error('Missing required --uri=<mongodb connection string>');
  process.exit(1);
}

function galleryUrls(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry) => {
      if (typeof entry === 'string') return entry.trim();
      if (entry && typeof entry === 'object' && typeof entry.url === 'string') {
        return entry.url.trim();
      }
      return '';
    })
    .filter(Boolean);
}

function mapPrices(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const k = String(entry.k ?? entry.code ?? '').trim();
      const v = Number(entry.v ?? entry.value ?? 0);
      if (!k || !Number.isFinite(v)) return null;
      return { k, v: Math.max(0, Math.round(v)) };
    })
    .filter(Boolean);
}

function mapOptions(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const title = String(entry.title ?? '').trim();
      const code = String(entry.code ?? '').trim();
      if (!title || !code) return null;
      const values = Array.isArray(entry.values)
        ? entry.values
            .map((value) => {
              if (typeof value === 'string') return value.trim();
              if (value && typeof value === 'object') {
                return String(value.value ?? value.label ?? '').trim();
              }
              return '';
            })
            .filter(Boolean)
        : [];
      return { title, code, values };
    })
    .filter(Boolean);
}

function mapVariants(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const sku = String(entry.sku ?? '').trim().toUpperCase();
      if (!sku || seen.has(sku)) return null;
      seen.add(sku);
      const attributes = Array.isArray(entry.attributes)
        ? entry.attributes
            .map((attr) =>
              attr && typeof attr === 'object'
                ? { k: String(attr.k ?? '').trim(), v: String(attr.v ?? '').trim() }
                : null
            )
            .filter((attr) => attr && attr.k && attr.v)
        : [];
      const label =
        String(entry.label ?? '').trim() ||
        attributes.map((attr) => attr.v).join(' / ') ||
        sku;
      return {
        sku,
        barcode: String(entry.barcode ?? '').trim(),
        label,
        attributes,
        price: Math.max(0, Math.round(Number(entry.basePrice ?? entry.price ?? 0) || 0)),
        compareAtPrice: Math.max(
          0,
          Math.round(Number(entry.compareAtPrice ?? entry.salePrice ?? 0) || 0)
        ),
        costPrice: Math.max(
          0,
          Math.round(Number(entry.lastImportPrice ?? entry.costPrice ?? 0) || 0)
        ),
        stock: Math.max(0, Math.round(Number(entry.stock ?? 0) || 0)),
        thumbnail:
          typeof entry.thumbnail === 'string'
            ? entry.thumbnail.trim()
            : String(entry.thumbnail?.url ?? '').trim(),
      };
    })
    .filter(Boolean);
}

async function main() {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  const db = mongoose.connection.db;
  const products = db.collection('products');
  const items = db.collection('items');

  const itemDocs = await items
    .find(
      {},
      {
        projection: {
          thumbnail: 1,
          gallery: 1,
          lastImportPrice: 1,
          compareAtPrice: 1,
          uom: 1,
          barcode: 1,
          type: 1,
          prices: 1,
          options: 1,
          variants: 1,
        },
      }
    )
    .toArray();

  let matched = 0;
  let candidates = 0;
  const operations = [];
  const stats = {
    thumbnail: 0,
    gallery: 0,
    costPrice: 0,
    compareAtPrice: 0,
    uom: 0,
    barcode: 0,
    productType: 0,
    prices: 0,
    options: 0,
    variants: 0,
  };

  for (const item of itemDocs) {
    const product = await products.findOne({ _id: item._id });
    if (!product) continue;
    matched += 1;

    const patch = {};
    const thumbnail = typeof item.thumbnail === 'string' ? item.thumbnail.trim() : '';
    if (!product.thumbnail && thumbnail) {
      patch.thumbnail = thumbnail;
      stats.thumbnail += 1;
    }

    const gallery = galleryUrls(item.gallery);
    if ((!Array.isArray(product.gallery) || product.gallery.length === 0) && gallery.length > 0) {
      patch.gallery = gallery;
      stats.gallery += 1;
    }

    if (!product.costPrice && Number(item.lastImportPrice) > 0) {
      patch.costPrice = Math.round(Number(item.lastImportPrice));
      stats.costPrice += 1;
    }
    if (!product.compareAtPrice && Number(item.compareAtPrice) > 0) {
      patch.compareAtPrice = Math.round(Number(item.compareAtPrice));
      stats.compareAtPrice += 1;
    }
    if (!product.uom && typeof item.uom === 'string' && item.uom.trim()) {
      patch.uom = item.uom.trim();
      stats.uom += 1;
    }
    if (!product.barcode && typeof item.barcode === 'string' && item.barcode.trim()) {
      patch.barcode = item.barcode.trim();
      stats.barcode += 1;
    }
    if (!product.productType && (item.type === 'simple' || item.type === 'variable')) {
      patch.productType = item.type;
      stats.productType += 1;
    }

    const prices = mapPrices(item.prices);
    if ((!Array.isArray(product.prices) || product.prices.length === 0) && prices.length > 0) {
      patch.prices = prices;
      stats.prices += 1;
    }

    const options = mapOptions(item.options);
    if ((!Array.isArray(product.options) || product.options.length === 0) && options.length > 0) {
      patch.options = options;
      stats.options += 1;
    }

    const variants = mapVariants(item.variants);
    if ((!Array.isArray(product.variants) || product.variants.length === 0) && variants.length > 0) {
      patch.variants = variants;
      stats.variants += 1;
    }

    if (Object.keys(patch).length > 0) {
      candidates += 1;
      patch.updatedAt = new Date();
      operations.push({
        updateOne: { filter: { _id: product._id }, update: { $set: patch } },
      });
    }
  }

  console.log(`Matched products: ${matched}/${itemDocs.length}`);
  console.log(`Documents needing backfill: ${candidates}`);
  console.log('Field counts:', stats);
  console.log(apply ? 'Applying changes...' : 'Dry run (pass --apply to write).');

  if (apply && operations.length > 0) {
    const result = await products.bulkWrite(operations, { ordered: false });
    console.log(`Updated: ${result.modifiedCount}`);
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

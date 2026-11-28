import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire('D:/Applications/tm-admin/package.json');
const mongoose = require('mongoose');

function readEnvLocal() {
  const env = {};
  for (const p of ['D:/Applications/tm-admin/.env', 'D:/Applications/tm-admin/.env.local']) {
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const t = line.trim();
      if (!t || t.startsWith('#') || !t.includes('=')) continue;
      const idx = t.indexOf('=');
      env[t.slice(0, idx).trim()] = t.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    }
  }
  return env;
}

function toLocMap(val) {
  if (!val) return {};
  if (typeof val === 'string') return { vi: val };
  if (typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (typeof v === 'string') out[k] = v;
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

const env = readEnvLocal();
const uri = env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const dbName = env.MONGODB_DB_NAME || 'sen-tuan';

const conn = await mongoose
  .createConnection(uri, { dbName, serverSelectionTimeoutMS: 5000 })
  .asPromise();

try {
  const db = conn.db;

  // 1. Migrate Categories (item_categories -> product, content_categories -> post)
  const itemCats = await db.collection('item_categories').find({ isDeleted: { $ne: true } }).toArray();
  const contentCats = await db.collection('content_categories').find({ isDeleted: { $ne: true } }).toArray();
  const catCol = db.collection('categories');
  const itemCatTitleById = new Map();
  const contentCatTitleById = new Map();

  let migratedCats = 0;
  for (const c of itemCats) {
    const name = toLocMap(c.title);
    const slug = toLocMap(c.slug);
    itemCatTitleById.set(String(c._id), name.vi || name.en || 'Danh mục');
    await catCol.updateOne(
      { _id: c._id },
      {
        $set: {
          name,
          slug,
          slugIndex: buildSlugIndex(slug),
          locales: Object.entries(name).map(([loc, title]) => ({
            locale: loc,
            title,
            slug: `${slug[loc] || String(c._id)}-${String(c._id).slice(-4)}`,
          })),
          type: 'product',
          siteId: c.siteId || 'sentuan',
          key: `prod-${slug.vi || slug.en || String(c._id)}`,
          parentId: c.pid ? String(c.pid) : null,
          sortOrder: Number(c.sort ?? c.displayOrder ?? 0) || 0,
          active: true,
          updatedAt: c.updatedAt ? new Date(c.updatedAt) : new Date(),
        },
        $setOnInsert: {
          createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
        },
      },
      { upsert: true }
    );
    migratedCats++;
  }

  for (const c of contentCats) {
    const name = toLocMap(c.title);
    const slug = toLocMap(c.slug);
    contentCatTitleById.set(String(c._id), name.vi || name.en || 'Tin tức');
    await catCol.updateOne(
      { _id: c._id },
      {
        $set: {
          name,
          slug,
          slugIndex: buildSlugIndex(slug),
          locales: Object.entries(name).map(([loc, title]) => ({
            locale: loc,
            title,
            slug: `${slug[loc] || String(c._id)}-${String(c._id).slice(-4)}`,
          })),
          type: 'post',
          siteId: c.siteId || 'sentuan',
          key: `post-${slug.vi || slug.en || String(c._id)}`,
          parentId: c.pid ? String(c.pid) : null,
          sortOrder: Number(c.sort ?? 0) || 0,
          active: true,
          updatedAt: c.updatedAt ? new Date(c.updatedAt) : new Date(),
        },
        $setOnInsert: {
          createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
        },
      },
      { upsert: true }
    );
    migratedCats++;
  }

  // 2. Migrate Products (items -> products)
  const items = await db.collection('items').find({ isDeleted: { $ne: true } }).toArray();
  const prodCol = db.collection('products');
  let migratedProducts = 0;
  const seenProdSlugs = new Set();
  const seenProdSkus = new Set();

  for (const it of items) {
    const name = toLocMap(it.title);
    const rawSlug = toLocMap(it.slug);
    const slug = {};
    for (const [loc, val] of Object.entries(rawSlug)) {
      const baseSlug = String(val || '').trim();
      if (!baseSlug) continue;
      let candidate = baseSlug;
      if (seenProdSlugs.has(`${loc}:${candidate}`)) {
        candidate = `${baseSlug}-${String(it._id).slice(-4)}`;
      }
      seenProdSlugs.add(`${loc}:${candidate}`);
      slug[loc] = candidate;
    }
    const desc = toLocMap(it.description);
    const firstCatId = Array.isArray(it.categories) && it.categories[0] ? String(it.categories[0]) : '';
    const catName = itemCatTitleById.get(firstCatId) || 'Nội thất';
    let sku = String(it.sku || `SKU-${String(it._id).slice(-6)}`).trim().toUpperCase();
    if (seenProdSkus.has(sku)) {
      sku = `${sku}-${String(it._id).slice(-4).toUpperCase()}`;
    }
    seenProdSkus.add(sku);
    const sale = Number(it.salePrice || 0);
    const base = Number(it.basePrice || 0);
    const price = Math.max(0, Math.round(sale > 0 ? sale : base));
    const compareAtPrice = Math.max(0, Math.round(base));
    const stock = Math.max(0, Number(it.stock ?? 0) || 0);
    const status =
      stock === 0 && it.manageStock
        ? 'out_of_stock'
        : it.isActive === false || it.status === 'draft'
          ? 'draft'
          : 'active';

    await prodCol.updateOne(
      { _id: it._id },
      {
        $set: {
          sku,
          name,
          slug,
          slugIndex: buildSlugIndex(slug),
          description: desc,
          categoryId: firstCatId,
          categoryName: catName,
          price,
          compareAtPrice,
          stock,
          lowStockThreshold: Math.max(0, Number(it.minStock ?? 10) || 10),
          status,
          editorPreference: 'tiptap',
          updatedAt: it.updatedAt ? new Date(it.updatedAt) : new Date(),
        },
        $setOnInsert: {
          createdAt: it.createdAt ? new Date(it.createdAt) : new Date(),
        },
      },
      { upsert: true }
    );
    migratedProducts++;
  }

  // 3. Migrate Contents (contents -> posts & static_pages)
  const contents = await db.collection('contents').find({ isDeleted: { $ne: true } }).toArray();
  const postCol = db.collection('posts');
  const pageCol = db.collection('static_pages');
  let migratedPosts = 0;
  let migratedPages = 0;

  for (const doc of contents) {
    const title = toLocMap(doc.title);
    const slug = toLocMap(doc.slug);
    const body = toLocMap(doc.content);
    const excerpt = toLocMap(doc.excerpt);
    const status = doc.status === 'published' ? 'published' : doc.status === 'scheduled' ? 'scheduled' : 'draft';

    if (doc.type === 'page') {
      await pageCol.updateOne(
        { _id: doc._id },
        {
          $set: {
            title,
            slug,
            slugIndex: buildSlugIndex(slug),
            body,
            seoTitle: toLocMap(doc.seo?.title),
            seoDescription: toLocMap(doc.seo?.description),
            template: 'standard',
            status: status === 'published' ? 'published' : 'draft',
            editorPreference: 'tiptap',
            showInSitemap: true,
            author: 'Sen Tuấn',
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
          },
          $setOnInsert: {
            createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
          },
        },
        { upsert: true }
      );
      migratedPages++;
    } else {
      const firstCatId = Array.isArray(doc.categories) && doc.categories[0] ? String(doc.categories[0]) : '';
      const category = contentCatTitleById.get(firstCatId) || 'Tin tức';
      await postCol.updateOne(
        { _id: doc._id },
        {
          $set: {
            title,
            slug,
            slugIndex: buildSlugIndex(slug),
            excerpt,
            body,
            category,
            format: doc.format || 'standard',
            thumbnail: typeof doc.thumbnail === 'string' ? doc.thumbnail : '',
            gallery: Array.isArray(doc.gallery)
              ? doc.gallery.map((g) => (typeof g === 'string' ? g : g?.url)).filter(Boolean)
              : [],
            media: [],
            quote: null,
            linkUrl: '',
            tags: Array.isArray(doc.tags) ? doc.tags.filter((t) => typeof t === 'string') : [],
            status,
            editorPreference: 'tiptap',
            views: Number(doc.views ?? 0) || 0,
            author: 'Sen Tuấn',
            updatedAt: doc.updatedAt ? new Date(doc.updatedAt) : new Date(),
          },
          $setOnInsert: {
            createdAt: doc.createdAt ? new Date(doc.createdAt) : new Date(),
          },
        },
        { upsert: true }
      );
      migratedPosts++;
    }
  }

  console.log(
    JSON.stringify(
      {
        dbName,
        migratedCats,
        migratedProducts,
        migratedPosts,
        migratedPages,
      },
      null,
      2
    )
  );
} finally {
  await conn.close();
}

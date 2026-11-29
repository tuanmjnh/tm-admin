# Catalog Module

> Last verified against code: 2026-09-27

## Overview

The Catalog module owns product items (simple & variable), categories, options,
attributes, pricing (base/sale price, per-supplier prices), serials and the
storefront read APIs.

**Related docs:** [../API_REFERENCE.md](../API_REFERENCE.md),
[../ARCHITECTURE.md](../ARCHITECTURE.md), [SYSTEM_MODULE.md](SYSTEM_MODULE.md),
[COMMERCE_MODULE.md](COMMERCE_MODULE.md), [INVENTORY_MODULE.md](INVENTORY_MODULE.md),
[INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md), [POS_GUIDE.md](POS_GUIDE.md),
[../ENVIRONMENT.md](../ENVIRONMENT.md)

### Verified endpoint map

| Area | Base path | Endpoints |
|------|-----------|-----------|
| Items | `/api/v1/admin/products/items*` | 17 |
| Categories | `/api/v1/admin/products/categories*` | 10 |
| Options | `/api/v1/admin/products/options*` | 7 |
| Pricing screen | `/api/v1/admin/products/pricing*` | 2 |
| Attributes | `/api/v1/admin/attributes*` | 10 |
| Tags/keywords | `/api/v1/admin/keywords*` | 8 |
| Storefront | `/api/v1/customer/items*` (2), `/api/v1/public/resolve/[...slug]` (1) | 3 |

There is **no** per-module import, bulk-status, analytics, pricing-tier,
product-clone or search endpoint in this module — see §9 for what actually exists.

---

## 1. Item entity

`server/models/Item.ts` (+ Zod payload `shared/schemas/item.ts`):

| Group | Fields |
|-------|--------|
| Localized | `title{vi,en}` (required), `slug`, `fullPath`, `description`, `shortDesc` |
| Classification | `tenantId` (default `default`), `categories[]` (ObjectIds), `uom`, `tags[]`, `attributes[{k,v,g}]`, `options[]` |
| Identity | `sku`, `barcode`, `qrCode` (nullable strings; SKU required when `status='published'` and `type='simple'`) |
| Pricing | `basePrice` (required), `salePrice?`, `prices[{k,v}]` (custom price rows), `lastImportPrice`, `supplierPrices[]` |
| Stock | `stock`, `reserved`, `minStock` (default 5), `manageStock` — **denormalized from `inventories`** (§7) |
| Serials | `hasImei`, `imeiItems[{code, status: available\|sold\|defective, importedAt}]` |
| Variant config | `type: simple \| variable`, `variants[]` |
| Lifecycle | `status: draft \| published \| scheduled \| archived`, `isActive`, `isDeleted`, `publishedAt`, `history[]` |
| Media/SEO | `thumbnail`, `gallery[]`, `seo{title,description,keywords[],image,ogType,robots}` |
| Display/metrics | `display{flags[], priority, showOnHome}`, `views`, `sales`, `sort`, `searchString` (shadow field), `shipping{weight,length,width,height}` |

**Variant sub-document:** `sku` (required), `barcode`, `qrCode`,
`attributes[{k,v,g}]`, `basePrice`, `salePrice`, `supplierPrices[]`, `prices[]`,
`stock`, `reserved`, `minStock`, `manageStock`, `hasImei`, `imeiItems[]`,
`thumbnail`, `shipping`.

Pre-save hooks enforce: unique SKU/barcode across the item **and** its variants
(throws `Duplicate SKU within the same product and its variants`), slug/fullPath
generation and the normalized `searchString` (titles + SKUs + barcodes).

---

## 2. Items

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/products/items` | Paged list (`limit`, `page`, `search`, `status`, `category`, `fields`; populates `categories`) |
| `POST /api/v1/admin/products/items` | Create item (validated by `createItemSchema`) |
| `POST /api/v1/admin/products/items/list` | Filtered cursor query (§2.2) |
| `PATCH /api/v1/admin/products/items` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/products/items` | Permanent bulk delete (`{ ids }`) |
| `POST /api/v1/admin/products/items/check` | Uniqueness: `sku[]`, `barcode[]`, `slug` (`excludeId` supported) |
| `GET /api/v1/admin/products/items/[id]` | Detail |
| `PUT /api/v1/admin/products/items/[id]` | Update (validated, `$set` + `save()` → hooks run) |
| `DELETE /api/v1/admin/products/items/[id]` | Soft delete (`isDeleted`, `deletedAt`) |
| `GET /api/v1/admin/products/items/[id]/history` | Change history |
| `POST /api/v1/admin/products/items/[id]/variants` | Add variant (§3) |
| `PUT /api/v1/admin/products/items/[id]/variants/[variantId]` | Update variant fields |
| `POST /api/v1/admin/products/items/[id]/supplier-price` | Upsert supplier price (§5) |
| `GET /api/v1/admin/products/items/[id]/supplier-comparison` | Compare supplier prices (`quantity`, `variantSku`) |
| `GET /api/v1/admin/products/items/[id]/suggestion` | Supplier price suggestion (`variantSku`) |
| `GET /api/v1/admin/products/items/[id]/suppliers` | Suppliers that supply this item |
| `GET /api/v1/admin/products/items/[id]/serials` | Serial/IMEI list (`variantId`, `status`, `warehouseId`, cursor) |

### 2.1 Create

```json
POST /api/v1/admin/products/items
{
  "title": { "vi": "Áo thun cotton", "en": "Cotton T-shirt" },
  "slug": { "vi": "ao-thun-cotton", "en": "cotton-t-shirt" },
  "description": { "vi": "Mô tả", "en": "Description" },
  "sku": "TS-001",
  "type": "simple",
  "status": "published",
  "basePrice": 199000,
  "salePrice": 159000,
  "categories": ["<ItemCategory id>"],
  "stock": 0,
  "manageStock": true,
  "attributes": [{ "k": "material", "v": "cotton" }],
  "options": [],
  "variants": [],
  "tags": ["ao-thun"],
  "seo": { "title": { "vi": "…" }, "keywords": ["ao thun"] },
  "thumbnail": null,
  "gallery": [],
  "isActive": true
}
```

Behaviour on create/update: `keywordService.syncTags` / `syncKeywords`,
`attributeService.syncAttributes` / `syncOptions`, then `historyService.logChange`.
Optional cross-check: `POST /api/v1/admin/products/items/check` with
`{ sku, barcode, slug, excludeId }` → `{ sku: bool, barcode: bool, slug: bool }`.

### 2.2 Filtered list

```
POST /api/v1/admin/products/items/list
{
  "q": "ao thun",              // normalized regex on searchString
  "category": ["<id>"],        // or "categories"
  "status": ["published"],     // draft|published|scheduled|archived
  "type": ["simple", "variable"],
  "isActive": true,
  "isDeleted": false,          // default false
  "warehouse": "<warehouseId>",// items having inventory in that warehouse
  "sort": "-createdAt",        // or { field: -1 }
  "limit": 20,
  "cursor": "…",
  "fields": "title,sku,basePrice"
}
```

Cursor pagination via `mongoService.getPaginationList`.

---

## 3. Variants

```json
POST /api/v1/admin/products/items/[id]/variants
{
  "sku": "TS-001-RED-M",
  "attributes": [{ "k": "color", "v": "red" }, { "k": "size", "v": "m" }],
  "basePrice": 199000,
  "salePrice": 159000,
  "stock": 0,
  "manageStock": true,
  "thumbnail": null
}
```

Rules enforced by the handler:

- parent `type` must be `variable`, otherwise `400 Cannot add variants to a simple item`;
- variant SKU must be unique within the item;
- `attributes` are validated against the parent's attribute definitions;
- payload is `createItemVariantSchema(...).partial()`.

`PUT …/variants/[variantId]` updates a whitelisted subset:
`sku, basePrice, salePrice, stock, manageStock, barcode, qrCode, thumbnail,
attributes, hasImei, imeiItems` (positional `$set` on `variants.$.*`).

> **Known mismatch:** variant creation compares `attr.k` against
> `item.attributes.map(a => a.code)`, while items store attributes as `{k, v, g}`.
> Sending `attributes` on variant create can therefore return
> `400 Invalid attribute code: …`. Variant create without `attributes` (or using
> `PUT …/variants/[variantId]`) is unaffected.

---

## 4. Categories

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/products/categories` | Paged list |
| `POST /api/v1/admin/products/categories` | Create (validated by `createItemCategorySchema`) |
| `POST /api/v1/admin/products/categories/list` | Filtered query |
| `PATCH /api/v1/admin/products/categories` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/products/categories` | Permanent bulk delete (`{ ids }`) |
| `PUT /api/v1/admin/products/categories/order` | Set `pid`/`sort` for many nodes |
| `POST /api/v1/admin/products/categories/check` | Slug/uniqueness check |
| `PUT /api/v1/admin/products/categories/[id]` | Update one |
| `DELETE /api/v1/admin/products/categories/[id]` | Soft delete one |
| `GET /api/v1/admin/products/categories/[id]/history` | Change history |

```json
POST /api/v1/admin/products/categories
{
  "title": { "vi": "Áo", "en": "Shirts" },
  "slug": { "vi": "ao", "en": "shirts" },
  "pid": null,
  "sort": 1,
  "description": { "vi": "" },
  "attributes": [],
  "tags": [],
  "seo": {}
}
```

`pid` is the parent category id (nullable) → arbitrary-depth tree; `fullPath` is
computed on save. Tags/SEO keywords go through the same `keywordService` sync as items.

---

## 5. Pricing

### 5.1 Price fields (single product, no tier tables)

- `basePrice` / `salePrice` — sale price wins in order snapshots
  (`variant.salePrice || variant.basePrice || item.salePrice || item.basePrice`);
- `prices[{k, v}]` — free-form numeric rows (e.g. wholesale brackets you store yourself);
- `supplierPrices[]` — per supplier: `{ supplierId, price, currency='VND', supplierSku, moq, leadTime, notes, isPreferred, updatedAt }`.

There is **no pricing-tier table, no quantity-break engine and no
multi-currency pricing** (currency on supplier prices defaults to `VND`;
`finance_settings.default_currency` is `VND`).

### 5.2 Endpoints

| Endpoint | Purpose |
|----------|---------|
| `POST /api/v1/admin/products/pricing` | List items for the pricing screen (`q`, `category[]`, `status[]`, `type[]`, `isDeleted`, `limit`, `cursor`, `fields`) |
| `PATCH /api/v1/admin/products/pricing` | Update price: `{ itemId, variantId?, isSimple?, basePrice, salePrice }` |
| `POST /api/v1/admin/products/items/[id]/supplier-price` | Upsert supplier price: `{ supplierId, price (>0), currency?, supplierSku?, moq?, leadTime?, notes?, isPreferred?, variantSku? }` |

`variantSku` routes the update to `item.updateVariantSupplierPrice()` (variable
products only); otherwise `item.updateSupplierPrice()` on the root. The helper
methods `getBestSupplier()` / `getBestSupplierForVariant()` return the cheapest
supplier entry.

### 5.3 Supplier analytics (real)

- `GET …/items/[id]/supplier-comparison?quantity=100&variantSku=…` — side-by-side supplier prices;
- `GET …/items/[id]/suggestion?variantSku=…` — price suggestion via `server/utils/supplierPricing`;
- `GET …/items/[id]/suppliers` — suppliers linked to the item.

---

## 6. Attributes, options, tags

**Attributes** (`/api/v1/admin/attributes`, Zod `createAttributeSchema`):
`{ title, slug?, type='content', values: string[], sort }`.

| Endpoint | Purpose |
|----------|---------|
| `GET …/attributes` | Paged list |
| `POST …/attributes` | Create |
| `POST …/attributes/list` | Filtered query |
| `PUT …/attributes/[id]` | Update one |
| `DELETE …/attributes/[id]` | Delete one |
| `GET …/attributes/[id]/history` | History |
| `PATCH …/attributes` | Bulk soft delete/restore |
| `DELETE …/attributes` | Permanent bulk delete |
| `PUT …/attributes/sort` | Reorder |
| `POST …/attributes/check` | Uniqueness |

**Options** (`/api/v1/admin/products/options`, Zod `createOptionSchema`):
`{ title, code?, ui_type: text|color|image|dropdown|radio, values: [{ label, value, meta? }] }`
(`code` auto-generated when omitted; duplicate code → `400`).

| Endpoint | Purpose |
|----------|---------|
| `POST …/options` | Create |
| `POST …/options/list` | Filtered query |
| `GET/PUT/DELETE …/options/[id]` | Read / update / delete |
| `PATCH/DELETE …/options` | Bulk soft delete / permanent delete |
| `GET …/options/[id]/history` | History |

Item-level `options` (embedded in the item payload) use the same shape — see
`createItemOptionSchema`.

**Tags & SEO keywords** live in the keywords module
(`/api/v1/admin/keywords`: `GET` list, `POST` create, `POST /list`,
`PATCH` bulk soft delete, `DELETE` bulk delete,
`PUT/DELETE /[id]`, `GET /[id]/history`). Items/categories never store raw
tag strings — `keywordService.syncTags()` resolves them to keyword records.

---

## 7. Stock relationship

`item.stock` / `item.reserved` (and each variant's) are **derived**, not primary:

```
Inventory (per item/variant/warehouse: quantityOnHand, quantityReserved)
      │  syncTotalStock()  ← called by reserveStock / releaseStock / modifyStock
      ▼
Item.stock = Σ quantityOnHand ,  Item.reserved = Σ quantityReserved
```

- Order creation reserves (`reserveStock`), cancellation/return releases,
  POS checkout deducts immediately (`modifyStock`, type `export`).
- Crossing below `minStock` triggers an admin low-stock notification.
- Storefront detail computes `available_stock = Σ(onHand − reserved)` from the
  `inventories` collection in real time.

Authoritative stock endpoints live in the [INVENTORY_MODULE.md](INVENTORY_MODULE.md).

---

## 8. Storefront reads

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/customer/items` | Published items: `q`/`keyword` ($text), `categories` (ids), `tags` (ids), `min_price`, `max_price`, `hide_out_of_stock`, `limit`, `cursor`/`page` |
| `GET /api/v1/customer/items/[id]` | Item detail + computed `available_stock` (aggregation over `inventories`) |
| `GET /api/v1/public/resolve/[...slug]` | Resolve a `fullPath` → `{ type: content\|item\|…, subtype, data }` (also consults `Redirect`) — no auth |

Both storefront routes only expose `status: 'published'`, `isDeleted: false`.

---

## 9. Bulk operations & import (what really exists)

| Need | Real endpoint |
|------|---------------|
| Bulk delete/restore items | `PATCH /api/v1/admin/products/items` (`{ ids, isDeleted }`) |
| Bulk permanent delete | `DELETE /api/v1/admin/products/items` (`{ ids }`) |
| Bulk price update | `PATCH /api/v1/admin/products/pricing` per item/variant |
| Bulk CSV/import | `GET|POST /api/v1/admin/system/import` — targets `items`, `item_categories`, `posts`, `pages`, `post_categories` (`serials` → 400, not implemented) |
| Category reorder | `PUT /api/v1/admin/products/categories/order` |
| Attribute reorder | `PUT /api/v1/admin/attributes/sort` |

**Not implemented (previously documented, verified absent):**
`/api/catalog/*` namespace, `items/import` inside the products module,
`items/bulk-status`, `items/bulk-pricing`, `items/search`,
`items/[id]/pricing-tier`, `items/[id]/clone`, `analytics/*`.

---

## 10. Data flows

### Create a variable product

```
POST /products/items { type: 'variable', options: [...], attributes: [...] }
   → sync tags/keywords/attributes, save (hooks: slug, searchString, SKU check)
POST /products/items/[id]/variants { sku, attributes, basePrice, … }   (repeat)
   → parent must be 'variable', SKU unique within item
PATCH /products/pricing { itemId, variantId, basePrice, salePrice }     (optional)
```

### Publish to storefront

```
admin sets status='published' + isActive=true
        │
        ▼
GET /api/v1/customer/items (published only) ──► cart ──► checkout (COMMERCE_MODULE.md)
```

### Order consumes catalog price

```
Order item snapshot = variant.salePrice || variant.basePrice || item.salePrice || item.basePrice
(commerce.service.createOrder — price frozen at order time, later catalog edits do not rewrite orders)
```

---

## 11. Common tasks

**Add a product with variants**
1. `POST /api/v1/admin/products/items` with `type: "variable"`, `options`, `attributes`.
2. `POST …/items/[id]/variants` per combination.
3. `PATCH /api/v1/admin/products/pricing` to set prices in bulk.
4. Flip `status: "published"` via `PUT …/items/[id]`.

**Check SKU/barcode availability before save**
`POST /api/v1/admin/products/items/check` → `{ sku, barcode, slug }` (`true` = taken).

**Find items in a warehouse**
`POST …/items/list` with `{ "warehouse": "<warehouseId>" }` (resolved through the
`inventories` collection).

**Compare suppliers for a product**
`GET …/items/[id]/supplier-comparison?quantity=100` and `…/suggestion`.

---

## 12. Best practices & gotchas

- `sku` is required for `status='published'` + `type='simple'` (Zod `superRefine`);
  duplicate SKU/barcode inside one product throws at save time.
- Never write `item.stock` directly — it is re-derived from `inventories`
  (`syncTotalStock`); adjust stock through inventory/POS/PO flows.
- Use `POST …/items/list` (cursor) for admin tables and `GET …/items` (page)
  only where simple paging is enough.
- Localized fields are objects (`{ vi, en }`); empty strings are allowed for
  optional fields but `title` must be non-empty in at least the required locales.
- Deletes are soft (`isDeleted`) except `DELETE` bodies with `{ ids }` and
  `DELETE …/[id]` on categories/attributes — confirm intent before calling.
- Product edits are logged in `history` (per-document `GET …/[id]/history`).

---

## 13. Related documentation

- [../API_REFERENCE.md](../API_REFERENCE.md) — full endpoint list (regenerated 2026-09-27)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — layering and service boundaries
- [../QUICK_REFERENCE.md](../QUICK_REFERENCE.md) — endpoint cheat sheet
- [SYSTEM_MODULE.md](SYSTEM_MODULE.md) — auth/RBAC protecting these endpoints
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) — how orders snapshot catalog prices
- [INVENTORY_MODULE.md](INVENTORY_MODULE.md), [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md),
  [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md), [POS_GUIDE.md](POS_GUIDE.md)

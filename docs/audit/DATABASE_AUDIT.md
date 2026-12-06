# DATABASE_AUDIT — Models, Collections, Indexes, Invariants (`tm-admin`)

> Scope: `server/models/*.ts` and the raw-collection access in `server/db/`, `app/api/`, `lib/`.
> Method: static reading only (no database connection, no write, no migration, no seed).
> Baseline: `tm-admin` @ `86d4157` (audit baseline `f972cf2`), read 2026-12-06.
> Changed after the baseline: `accounts.linkedEntityCode` gained a non-unique index on 2026-12-06 (`A1-T10`); `ModuleSetting` (`module_settings`, model #33, tenant-scoped unique compound index `{ tenantCode: 1, moduleKey: 1 }`) added on 2026-12-06 (`A2-T7`, `D4 = B`, `ADR-010`); `SchemaMigration` (`schema_migrations`, model #34, unique `name` + checksum ledger) and `AuditLog.actorId`/`requestId` added on 2026-12-06 (`A5-T5`, `A5-T6`, `R-02`, `S-10`).
> Related: [TM_ADMIN_STATE_AUDIT.md](./TM_ADMIN_STATE_AUDIT.md), [API_SECURITY_AUDIT.md](./API_SECURITY_AUDIT.md), [MASTER.md](./MASTER.md), [../architecture/MODULE_REGISTRY.md](../architecture/MODULE_REGISTRY.md).

Labels used: **Verified** (read directly in source), **Partially verified** (source read, runtime behaviour not exercised), **Inferred** (concluded from code shape), **Unknown** / **Not tested**.

---

## 1. Summary

| Measure | Value | Label |
|---|---|---|
| Mongoose model files | 34 (`server/models/*.ts`, including `ModuleSetting.ts` #33 and `SchemaMigration.ts` #34) | Verified |
| Collections created by models | 34 explicit `collection:` names plus `accounts` (implicit plural of `Account`) | Verified |
| Models with a unique index on a business code | 18 (incl. `schema_migrations.name`) | Verified |
| Compound unique indexes | 4 (`attendances`, `payrolls`, `products`/`posts` slug index, `module_settings` `{tenantCode, moduleKey}`) | Verified |
| TTL indexes | 1 (`revoked_sessions.expiresAt`) | Verified |
| Legacy/raw collections read or written outside a model | `menus`, `system_routes`, `companies`, `system_configs`, `items`, `crm_suppliers`, `crm_purchase_orders`, `crm_shipping_carriers` | Verified |
| Schema migration or versioning mechanism | Additive `schema_migrations` ledger (`SchemaMigration` #34, `R-02` fixed 2026-12-06) wired into `GET/POST /api/system/migrate` | Verified |
| Connection | single Mongoose connection via `server/db/mongodb.ts` | Verified |

Two facts drive everything below:

1. **The schema is a bridge, not a clean slate.** Every model is registered per-connection (`getXModel(conn)`) and many have legacy-compat readers (`server/db/legacyCompat.ts`) that map predecessor field names onto the current shapes at read time.
2. **The database is unversioned.** `POST /api/system/migrate`, `/api/system/seed`, `/api/system/snapshot` and `server/db/senTuanMigration.ts` rewrite collections in place. Nothing records which migration a given database has received.

---

## 2. Model inventory by domain

### 2.1 Identity, access, audit

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `Account` / `accounts` | `email` (lowercase), `username?`, `displayName`, `passwordHash`, `role` (`root\|admin\|staff\|customer\|supplier`), `roleCodes[]`, `linkedEntityCode`, `active`, `lastLoginAt` | unique `email`; unique sparse `username`; `linkedEntityCode` (non-unique, added 2026-12-06 — `A1-T10`) | No `isDeleted`; deactivation is `active: false`. `passwordHash` is scrypt (`server/auth/password.ts`). The `linkedEntityCode` index is deliberately non-unique — several accounts may share one code (`D2 = B`) — and every account created without a code stores `''`, so that value has one large but small-key index entry. `Not tested`: no `explain()` was run against a live database |
| `Role` / `roles` | `code` (lowercase), `name`, `description`, `isSystem`, `memberCount`, `permissions` (`Map<string, string[]>`) | unique `code` | `memberCount` is stored, not derived — it can drift from `accounts.roleCodes` |
| `RevokedSession` / `revoked_sessions` | `jti`, `expiresAt`, `revokedBy`, `reason` | unique `jti`; TTL on `expiresAt` (`expireAfterSeconds: 0`) | TTL monitor runs about once per minute, so an expired marker can outlive its token briefly (harmless) |
| `AuditLog` / `audit_logs` | `module` (7-value enum), `action`, `summary`, `actor` (default `'System'`), `actorId`, `requestId`, `targetCode`, `severity` | `createdAt: -1`; `{module, createdAt: -1}`; `module`; `actorId`; `{actorId: 1, createdAt: -1}` | Upgraded 2026-12-06 (`S-10`): `actorId` links entries to `Account._id`, `requestId` correlates with HTTP `X-Request-Id`, and `server/audit/recordAudit.ts` provides a unified writer |

`Verified`: `Account` is the only authentication store. `Customer.hubUserId` and `Staff.hubUserId` are plain strings with no reference to `Account`.

### 2.2 Catalog and content

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `Product` / `products` | `sku`, `barcode`, `uom`, `productType`, `name`/`slug`/`description` (locale maps), `slugIndex[]`, `categoryId`, `price`/`compareAtPrice`/`costPrice`, `stock`, `lowStockThreshold`, `gallery[]`, `tags[]`, `attributes[]`, `options[]`, `variants[]`, `seo`, `status`, `editorPreference` | unique `sku`; unique sparse `{slugIndex.locale, slugIndex.value}`; `{status, updatedAt:-1}`; `{categoryId, status, updatedAt:-1}`; `{status, stock}`; sparse `barcode` | `price` is documented as **integer minor units (VND)**, but `variants[].price` and `compareAtPrice` carry no such constraint |
| `Category` / `categories` | locale maps, `type` (`post\|product`), `parentId`, `active`, `slugIndex[]` | unique sparse `{slugIndex.locale, slugIndex.value}`; `type`; `active` | Single collection serves both product and post taxonomies |
| `Post` / `posts` | locale maps, `category`, `status`, `slugIndex[]`, embedded media blocks (`video\|audio\|iframe`) | unique sparse slug index; `{status, updatedAt:-1}` | |
| `StaticPage` / `static_pages` | locale maps, `slugIndex[]`, `status` | `{slugIndex.locale, slugIndex.value}` — **not unique** | Duplicate page slugs are permitted by the schema |
| `ContentRedirect` / `content_redirects` | `fromPath`, `matchType`, `toPath`, `active` | `{active, updatedAt:-1}`; `{active, matchType, fromPath}` | `fromPath` alone is indexed but not unique — two active rules can match the same path (**risk R-03**) |
| `MenuItem` / `menu_items` | `menuId`, `menu`, `location`, `sortOrder`, `active` | `menuId`; `menu`; `location`; `{location, sortOrder}` | Both `menuId` and `menu` exist for legacy compatibility |
| `MediaAsset` / `media_assets` | `name`, `url`, `provider`, `folder`, `storageKey`, `checksum`, `isFavorite` | 6 secondary indexes (`provider+folder`, `folder`, `url`, `checksum`, `storageKey`, favourites) | `url` is indexed but not unique — the same asset can be inserted twice |
| `Language` / `languages` | `code`, `name`, `nativeName`, `active` | unique `code` | |

### 2.3 Commerce

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `Order` / `orders` | `orderCode`, customer snapshot (`customerName`/`Phone`/`Email`), `channel` (`pos\|website\|wholesale`), `items[]`, `subtotal`, `discount`, `total`, `paidAmount`, `paymentStatus`, `status`, `idempotencyKey` | unique `orderCode`; unique sparse `idempotencyKey`; `{status, createdAt:-1}`; `{channel, createdAt:-1}`; `{paymentStatus, createdAt:-1}`; sparse `customerPhone` | Items store a **snapshot** (sku, name, unitPrice, lineTotal), not a live reference to `products` — historic totals survive catalog edits |
| `Quotation` / `quotations` | `code`, `customerId`, `customerName`, `hubUserId`, `items[]`, `status`, `isDeleted` | unique `code`; `customerId`; `hubUserId`; `status`; `{status, createdAt:-1}`; `{customerEmail, createdAt:-1}`; `isDeleted` | Soft delete; conversion to an order happens in `app/api/quotations/[id]/convert` |
| `Promotion` / `promotions` | `code`, `name`, `type`, `value`, `status`, date window | unique `code`; `status` | |
| `Shipment` / `shipments` | `code`, `orderId`, `orderCode`, `carrierCode`, `trackingNumber`, `status`, `trackingLogs[]`, `lastWebhookDigest` | unique `code`; `orderId`; `orderCode`; `carrierCode`; `trackingNumber`; `status`; `{carrierCode, trackingNumber}`; `{status, createdAt:-1}` | `lastWebhookDigest` is the webhook de-duplication key |
| `ShippingCarrier` / `shipping_carriers` | `code`, `title`, `isActive`, `isDefault`, `settings` (incl. `autoCompleteOrderOnDelivered`, webhook secret) | unique `code`; `{isActive, isDefault:-1}` | Webhook secret lives **inside the document** (`getCarrierWebhookSecret`) |

### 2.4 Inventory and purchasing

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `Warehouse` / `warehouses` | `code`, `name`, `active` | unique `code`; `active` | |
| `StockMovement` / `stock_movements` | `movementCode`, `type`, `productId`, `warehouseId`, `quantityDelta`, `balanceAfter`, `refCode` | `movementCode`; `type`; `productId`; `warehouseId`; `{createdAt:-1}` | Append-only ledger; `balanceAfter` is denormalised |
| `PurchaseOrder` / `purchase_orders` | `poCode`, `supplierName`, `items[]`, `total`, `status` | unique `poCode`; `{status, createdAt:-1}` | `supplierName` is a snapshot, not a `suppliers` id |
| `Supplier` / `suppliers` | `supplierCode`, `name`, `debtBalance`, `active`, contact fields | unique `supplierCode`; `{active, name}` | `debtBalance` is a running balance mutated by finance routes |

### 2.5 Finance and HR

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `FinanceTransaction` / `finance_transactions` | `txCode`, `type` (`income\|expense`), `category`, `amount`, `txDate`, `status` | unique `txCode`; `{type, txDate:-1}`; `{status, txDate:-1}` | Cashbook and supplier payables both post here |
| `Payroll` / `payrolls` | `code`, `staffId`, `staffName`, `month`, `year`, `baseSalary`, `status` (`draft\|locked\|paid`) | unique `code`; unique `{staffId, year, month}`; `{year:-1, month:-1, status}` | One payroll row per staff per month — enforced in the DB |
| `Staff` / `staff` | `staffCode`, `fullName`, `department`, `position`, `baseSalary`, `status`, `hubUserId`, allowances | unique `staffCode`; `{status, department}`; sparse `hubUserId` | |
| `Attendance` / `attendances` | `staffId`, `staffName`, `date` (string `YYYY-MM-DD`), `shift`, `status` | `{staffId, date, shift}` **unique**; `staffId`; `date` | `date` is a string, so date range queries are lexicographic — correct for ISO format, fragile if anything writes another format |

### 2.6 Customers, CRM, system

| Model / collection | Key fields | Indexes | Notes |
|---|---|---|---|
| `Customer` / `customers` | `customerCode`, `name`, `phone`, `email`, `segment`, `totalSpent`, `hubUserId` | unique `customerCode`; `hubUserId`; `{segment, totalSpent:-1}`; `phone` | `phone` indexed but not unique; `totalSpent` denormalised from orders |
| `CustomerSegment` / `customer_segments` | `code`, `title`, `sort`, `isDeleted` | unique `code`; `isDeleted`; `{sort, createdAt:-1}` | |
| `Inquiry` / `inquiries` | `ticketCode`, `type`, `customerName`, `phone`, `email`, `subject`, `message`, `status`, `source`, `internalNote` | unique `ticketCode`; `type`; `status`; `{createdAt:-1}` | Written by the public website endpoint |
| `Notification` / `notifications` | `title`, `message`, `category`, `severity`, `read`, `actor` | `read`; `category`; `{read, createdAt:-1}`; `{category, createdAt:-1}` | No per-user targeting column — notifications are workspace-wide (**risk R-05**) |
| `Company` / `companies` | `key` (`primary`), brand/legal/contact fields | unique `key` | Singleton by convention |
| `SystemConfig` / `system_configs` | `key` (`primary`), currencies[], localization, date/time, `publishToWebsite` | unique `key` | `publishToWebsite` is the switch the public API reads |
| `ProviderConfig` / `provider_configs` | `id`, `key`, `group` (`ai\|infra`), `enabled`, `config`, `encryptedSecrets`, `models[]` | unique `key`; `group` | Secrets are AES-256-GCM ciphertext (see API_SECURITY_AUDIT §6) |
| `ModuleSetting` / `module_settings` | `tenantCode`, `moduleKey`, `enabled`, `updatedBy` | unique `{tenantCode, moduleKey}`; `{tenantCode, enabled}` | Added 2026-12-06 (`A2-T7`, `D4 = B`, `ADR-010`); migration-free additive toggle rows (missing rows default to enabled; core keys `dashboard`/`settings`/`workspace_settings` locked ON). Also registered in `MAPPED_COLLECTION_NAMES` (`system/maintenance`) |
| `SchemaMigration` / `schema_migrations` | `name`, `checksum`, `domains[]`, `appliedBy`, `appliedById`, `insertedCount`, `enrichedCount`, `summary`, `appliedAt` | unique `name`; `appliedAt: -1` | Added 2026-12-06 (`A5-T6`, `R-02`): records every `POST /api/system/migrate` apply run with SHA-256 checksum and actor attribution; registered in `MAPPED_COLLECTION_NAMES` |

---

## 3. Cross-model relations (all by convention, not by foreign key)

`Verified`: there is **no `$lookup`, no `populate()`, and no referenced ObjectId** in the models. Every relation is a string code resolved in application code.

| Relation | Stored as | Resolution site |
|---|---|---|
| Order item → Product | `items[].productId` + `sku` snapshot | `app/api/orders` (stock decrement on create), product detail reads |
| Quotation → Customer | `customerId`, `customerEmail` (snapshot) | `app/api/quotations` |
| Shipment → Order | `orderId` (string), `orderCode` | shipping webhook, shipment list |
| StockMovement → Product/Warehouse | `productId`, `warehouseId` | inventory routes |
| PurchaseOrder → Supplier | `supplierName` (snapshot) | purchasing routes, finance debts |
| FinanceTransaction → Supplier | `refCode` / description convention | `app/api/finance/*` |
| Account → Staff/Customer | `linkedEntityCode` | login response, `session.user.linkedEntityCode` |
| Role → Account | `accounts.roleCodes[]` contains `roles.code` | `server/policies/permissions.ts` |

Consequence: deleting a `Product`, `Customer` or `Supplier` leaves orphaned string codes in every dependent collection. Nothing enforces or repairs them.

---

## 4. Invariants that the code enforces

| Invariant | Where | Label |
|---|---|---|
| Stock never goes negative on order creation | conditional `findOneAndUpdate` with `stock: { $gte: qty }` (`app/api/orders/route.ts:187`) | Verified |
| Stock never goes negative on manual adjustment | `query.stock = { $gte: Math.abs(delta) }` (`app/api/products/[id]/route.ts:78`) | Verified |
| Duplicate POS checkout prevented | unique sparse `orders.idempotencyKey` | Verified |
| Supplier payable never negative | `Math.max(0, …)` in `app/api/finance/payments/route.ts` and `finance/debts` | Verified |
| Payroll uniqueness per staff/month | unique compound index | Verified |
| Attendance uniqueness per staff/date/shift | unique compound index | Verified |
| Slug uniqueness per locale for products and posts | unique sparse slug index | Verified (schema) |
| Slug uniqueness for static pages | **not enforced** (non-unique index) | Verified |
| Session revocation is durable | `revoked_sessions` + TTL, checked before every guarded request | Verified (code path) |
| A portal account resolves its business record by an indexed code | `accounts.linkedEntityCode` index (`A1-T10`) | Verified (schema); index use by the portal queries is **Not tested** |
| Audit trail on mutations | `AuditLog.create` in shipping webhook, orders, finance, products | Partially verified — many mutation routes write no audit row |

---

## 5. Data risks

| ID | Risk | Evidence | Severity |
|---|---|---|---|
| R-01 | `publishToWebsite` is a single global switch; there is no per-collection or per-locale publishing gate | `app/api/v1/public/*` reads `SystemConfig.publishToWebsite` | Medium |
| R-02 | No schema version / migration ledger | `server/models/SchemaMigration.ts`, `app/api/system/migrate/route.ts` | **Fixed** 2026-12-06 (`A5-T6`): additive `schema_migrations` ledger records name, SHA-256 checksum, domains, counts, and `appliedById` on every apply run |
| R-03 | Two active `content_redirects` can match the same `fromPath` (no unique constraint) | `server/models/ContentRedirect.ts` | Low |
| R-04 | Denormalised counters (`Role.memberCount`, `Customer.totalSpent`, `Customer.totalOrders`, `Product.stock`, `Supplier.debtBalance`, `Order.paidAmount`) had incomplete reconciliation | `server/reconciliation/reconcileCounters.ts`, `app/api/system/maintenance/route.ts` | **Mitigated** 2026-12-06: `reconcileAllCounters` (`action: 'reconcile_counters'`, `dryRun` supported) reconciles `Role.memberCount`, `Customer.totalSpent`/`totalOrders`, `Supplier.debtBalance`, `Product.stock`/`status`, and `Order.paidAmount`/`paymentStatus` plus `StockMovement` ledger drift diagnostics |
| R-05 | `Notification` has no recipient column, so every workspace user sees every notification | `server/models/Notification.ts` | Medium |
| R-06 | Money is a mix of integer minor units (`products.price`) and plain numbers (`orders.total`, `finance_transactions.amount`, `payrolls.baseSalary`) | model comments and field types | Medium |
| R-07 | Legacy collections (`items`, `crm_suppliers`, `crm_purchase_orders`, `crm_shipping_carriers`, `menus`, `system_routes`) are still read/written directly, outside any model or validation | `server/db/legacyCompat.ts`, `server/db/senTuanMigration.ts`, `app/api/menus/*` | Medium |
| R-08 | Soft-delete was inconsistent across models and lacked Trash/Restore (`isDeleted` missing on `Role` and hard-delete on `Product`, `Customer`, `PurchaseOrder`, `Post`, `StaticPage`, `Category`) | `server/trash/trashRegistry.ts`, `app/api/system/trash/route.ts` | **Mitigated** 2026-12-06: added `isDeleted`/`deletedAt`/`deletedBy` across `Role`, `Customer`, `PurchaseOrder`, `Product`, `Post`, `StaticPage`, `Category`, `Quotation`, `CustomerSegment`, `ContentRedirect`; switched default `DELETE` routes to soft-delete (`?permanent=true` for hard delete) and added `/api/system/trash` (`GET` + `restore`/`purge`) |
| R-09 | `Attendance.date` is a string; any non-ISO writer silently breaks range queries and the unique index | `server/models/Attendance.ts` | Low |
| R-10 | PII (phone, email, address) is stored unencrypted and returned to any authorized `customers.view` holder | `server/models/Customer.ts`, order snapshots | Medium |

---

## 6. What a future migration must decide

1. Add a migration ledger collection (name, appliedAt, checksum) before the next schema change — **R-02**.
2. Pick one money representation and convert atomically, per collection — **R-06**.
3. Decide whether legacy collections are dropped or promoted to models — **R-07**.
4. Add a reconciliation routine for the five denormalised counters — **R-04**.
5. Make static-page slugs unique, or document why they are not — §4.

None of the above is done in this audit; no schema, index, migration or data was changed.

---

## 7. Limitations

- **Not tested**: no MongoDB connection was opened, no index was verified against a live database (`listIndexes` never called). All index statements come from the schema definitions; MongoDB may hold different indexes if a collection was created by an older schema version.
- **Not tested**: no document counts, no orphan counts, no duplicate detection on non-unique slugs/phones/urls.
- **Inferred**: the `accounts` collection name is Mongoose's default pluralisation of `Account` (no explicit `collection:` option).
- **Not tested**: TTL behaviour, because it depends on the server's TTL monitor interval.
- **Not tested**: the `accounts.linkedEntityCode` index declared on 2026-12-06 (`A1-T10`) was not confirmed on a live database and no `explain()` was run on the three portal queries, so whether MongoDB actually uses it is `Inferred`. The declaration is `Verified` in `server/models/Account.ts`; creation depends on Mongoose `autoIndex`, which `server/db/mongodb.ts` does not disable.

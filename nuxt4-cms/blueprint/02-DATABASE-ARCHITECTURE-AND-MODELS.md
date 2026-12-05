# 02 — Database Architecture, Models & Invariants

> **Source Reference (`nuxt4-cms`)**: `server/models/*.ts` (44 model files + `Schemas.ts`), `server/utils/mongo.database.ts`, `server/utils/mongo.helper.ts`, `server/utils/generateCodeCounter.ts`.
>
> **Target Goal (`tm-admin`)**: Achieve complete schema & data-integrity parity with `nuxt4-cms` while eliminating full-scan bottlenecks, adding missing enterprise collections (`Inventory`, `ItemSerial`, `Counter`, `Redirect`, `DocumentTemplate`, `Attribute`, `Option`, `Keywords`, `Payment`, `Cart`, `UserSession`, `WebAuthnCredential`, `NotificationTask`, `SystemData`), and preserving backward compatibility with legacy `sen-tuan` MongoDB documents.

---

## 1. Connection & Pooling Architecture

### 1.1. Primary Connection (`tm-admin/server/db/mongodb.ts`)
- Uses `createMongoConnectionManager` from `@tuanmjnh/tm-mongo` (`POOL_NAME = 'tm-admin'`) with `globalThis` hot-reload safety.
- Pre-flight loopback TCP probe (`400ms` timeout) prevents dev server hangs when local MongoDB is offline; remote failures apply a `15s` cooldown (`60s` local).
- Every model factory uses `conn.models.<Name> || conn.model<Doc>('<Name>', schema)` to eliminate `OverwriteModelError` during Next.js HMR.

### 1.2. Optional Secondary Connections (Ported from `nuxt4-cms`)
Reference: `nuxt4-cms/server/services/history.service.ts` & `notification.mongodb.service.ts`:
1. **Audit / History Database (`MONGODB_HISTORY_URI` / `MONGODB_HISTORY_DB_NAME`)**:
   - When configured and `historyStorageMode === 'separate'`, write field-level `AuditLog` / `History` diffs (`field, oldValue, newValue`) to a dedicated MongoDB cluster/database so high-volume audit inserts never compete with operational `orders`/`products` I/O.
   - Falls back gracefully to primary `audit_logs` collection if secondary URI is unset or fails (60s cooldown).
2. **Notification Database (`MONGODB_NOTIFICATION_URI` / `MONGODB_NOTIFICATION_DB_NAME`)**:
   - Optional isolated database for `notifications` and `notification_tasks` when `notificationProvider === 'mongodb'`.

---

## 2. Core Data Engineering Standards

1. **Integer Money Representation**:
   - All monetary fields (`price`, `compareAtPrice`, `costPrice`, `subtotal`, `discount`, `shippingFee`, `total`, `paidAmount`, `baseSalary`, `amount`) MUST be stored as **integer minor units** (e.g., VND whole integers) to avoid IEEE-754 floating-point drift.
2. **Localized Map Normalization (`tm-admin/server/db/legacyCompat.ts`)**:
   - Localized fields (`name`, `title`, `slug`, `description`, `excerpt`, `content`, `about`, `seo.metaTitle`, `seo.metaDescription`) are stored as Mongoose `Map<string, string>` (matching `nuxt4-cms/server/models/Schemas.ts` `LocalizedString`).
   - All serializers MUST run through `normalizeLocalizedRecord()` and `extractLocalizedString()` to safely ingest legacy objects, arrays, or positional numeric maps (`{"0": "viText", "1": "enText"}`).
3. **Immutable Historical Snapshots**:
   - `Order.items[]`, `Quotation.items[]`, `PurchaseOrder.items[]`, and `Shipment` snapshot SKU, product name, variant label, attributes, thumbnail, and unit price/cost at write time so later catalog changes never rewrite historical documents.
4. **Soft Delete vs Hard Delete**:
   - Business entities (`Product`, `Category`, `Post`, `StaticPage`, `Customer`, `Supplier`, `Warehouse`, `Quotation`, `PurchaseOrder`, `Role`, `Staff`) use `isDeleted: { type: Boolean, default: false, index: true }`.
   - `admin`/`staff` only soft-delete; physical `deleteOne()` is strictly reserved for `root` (`server/policies/permissions.ts`).
5. **Cursor-Based Pagination Standard** (ported from `nuxt4-cms/server/utils/mongo.helper.ts`):
   - Replace hardcoded `.limit(200)` / `.limit(300)` / `.limit(500)` queries in `tm-admin` with keyset pagination (`server/db/pagination.ts`):
     - Input: `{ cursor?: string, limit?: number (default 25, max 100), sortBy?: string, sortDir?: 'asc' | 'desc', q?: string, filters?: Record<string, unknown> }`.
     - Output: `{ items: T[], nextCursor: string | null, totalCount?: number }`.
     - Compound cursor (`base64url` of `[sortValue, _id]`) guarantees deterministic paging under concurrent writes.

---

## 3. Complete Model Parity & Optimization Matrix (`nuxt4-cms` → `tm-admin`)

### Group A — Existing `tm-admin` Models (31 Models — Keep & Upgrade)

| # | `tm-admin` Model | `nuxt4-cms` Source Model(s) | Key Optimizations Required for Parity |
|---|---|---|---|
| 1 | `Account.ts` | `User.ts` | Add `totpEnabled`, `totpSecretEncrypted`, `recoveryCodeHashes[]`, `warehouseId`, `supplierId`, `customerId` links, `lastLoginAt`. |
| 2 | `Role.ts` | `Role.ts` + `SystemRoute.ts` | Keep 14-module × 5-action `permissions` Map + legacy route mapping; add `color`, `icon`, `sort`, `isDefault`, `isDeleted`. |
| 3 | `AuditLog.ts` | `History.ts` | Support field-level `changes: [{ field, old, new }]` diff array (`history.service.ts`), `entityType`, `entityId`, `ip`, optional secondary DB routing. |
| 4 | `Company.ts` | `Company.ts` | Align multi-address array (`AddressSchema[]` with `isDefault`), `bankAccounts[]`, `social[]`, `openingHours`, `mapEmbed`, `hotline`, `fax`, `banner`, `gallery[]`, `seo`. |
| 5 | `SystemConfig.ts` | `SystemConfig.ts` | Keep structured `localization`, `dateTime`, `finance`; add `urlMode` (`prefix | flat`), `historyStorageMode`, `notificationProvider` (`mongodb | firebase`), `imageStorageMode`, `cacheVersion`. |
| 6 | `Language.ts` | `SystemConfig` (`i18n_config`) | Keep `code` (unique), `name`, `nativeName`, `enabled`, `isDefault`; add `sort`, `rtl`. |
| 7 | `ProviderConfig.ts` | `Connect.ts` | **Keep `tm-admin` AES-256-GCM model** (19 AI + 9 Infra providers); add OAuth token metadata (`refreshTokenEncrypted`, `tokenExpiresAt`, `profile`) for Google Gmail/Drive/Sheets sync. |
| 8 | `RevokedSession.ts` | `UserSession.ts` (revocation) | Keep `jti` TTL blacklist; pair with `UserSession` for active device listing/management. |
| 9 | `Category.ts` | `ContentCategory.ts` + `ItemCategory.ts` | Add `type: 'product' | 'content'`, materialized `ancestors: ObjectId[]`, `fullPath` Map, `attributes[]`, `isDeleted`, pre-save `Redirect` trigger on `fullPath` change. |
| 10 | `Post.ts` | `Content.ts` (`type: 'post'`) | Add `format` (`standard | gallery | video | audio | quote | link | dynamic`), `author` snapshot, `fullPath` Map, `scheduledAt`, `expiredAt`, `stats` (`views, likes, shares`), `searchString`, `isDeleted`. |
| 11 | `StaticPage.ts` | `Content.ts` (`type: 'page'`) | Add `parentId`, `template`, `fullPath` Map, `sort`, `isDeleted`, pre-save `Redirect` trigger. |
| 12 | `MenuItem.ts` | `Menu.ts` + `MenuItem.ts` | Add `refType` (`page | post | category | product | custom`), `refId`, `permission` (`public | auth | guest`), `roles[]`, `cssClass`, `target`. |
| 13 | `MediaAsset.ts` | `Media.ts` | Add `provider` (`local | cloudinary | r2 | s3`), `publicId`, `folder`, `width`, `height`, `mimeType`, `size`, `ownerId`, `isPublic`, `isDeleted`. |
| 14 | `Product.ts` | `Item.ts` | Add `reserved`, `manageStock`, `hasImei`, `shipping` (`weight, length, width, height`), `supplierPrices[]` (`supplierId, importPrice, moq, leadTimeDays, isPreferred, updatedAt`), `lastImportPrice`, `priceTiers[]`, `views`, `sales`, `searchString`, `isDeleted`. Partial unique indexes on `sku`, `barcode`, `variants.sku`, `variants.barcode`. |
| 15 | `Customer.ts` | `Customer.ts` | Add `accountId`, `code` (unique `CUS-YYMM-xxxxx`), `addresses[]`, `segmentId`, `loyaltyPoints`, `metrics` (`totalOrders, totalSpent, lastOrderAt`), `isDeleted`. |
| 16 | `CustomerSegment.ts` | `CustomerSegment.ts` | Add `defaultDiscountPercent`, `freeShipping`, `autoJoinCriteria` (`minSpent, minOrders`), `sort`, `isDeleted`. |
| 17 | `Order.ts` | `Order.ts` | Add `customerId`, `warehouseId`, `variantId` & `variantSku` & `attributes` & `supplierId` & `returnedQuantity` & `imeiCodes[]` on `items[]`, `shippingFee`, `shippingAddress`, `shippingInfo` (`shipmentId, carrierCode, carrierName, trackingNumber, shipmentStatus, currentLocation, shippingFeePaidToCarrier`), `quotationId`, `isDeleted`. |
| 18 | `Quotation.ts` | `Quotation.ts` | Add `assignedStaffId`, `shippingAddress`, `items[].variantId`, `items[].variantSku`, `items[].requestedPrice` (customer counter-offer), `revision_requested` / `submitted` / `quoted` / `confirmed` states, `history`. |
| 19 | `ShippingCarrier.ts` | `ShippingCarrier.ts` | Add `warehouseMappings[]` (`warehouseId, carrierStoreId, senderName, senderPhone, provinceCode, districtCode, wardCode, address`). |
| 20 | `Shipment.ts` | `Shipment.ts` | Add `warehouseId`, `codAmount`, `weight`, `dimensions`, `labelUrl`, `trackingLogs[]`, `rawResponse`, `createdBy`. |
| 21 | `Promotion.ts` | *(New in `tm-admin`)* | Add `applicableCategories[]`, `applicableProducts[]`, `customerSegmentIds[]`, `minOrderAmount`, `maxDiscountAmount`, `perCustomerLimit`, `isDeleted`. |
| 22 | `Warehouse.ts` | `Warehouse.ts` | Add `managerId`, `staffIds[]`, `provinceCode`, `districtCode`, `wardCode`, `isDeleted`. |
| 23 | `Supplier.ts` | `Supplier.ts` | Add `accountId`, `itemsSupplied[]`, `rating`, `paymentTerms`, `bankAccounts[]`, `isDeleted`. |
| 24 | `PurchaseOrder.ts` | `PurchaseOrder.ts` | Add `items[].variantId`, `items[].variantSku`, `items[].rejectedQuantity`, `items[].imeiCodes[]`, `expectedDeliveryDate`, `reconcileNote`, `paymentStatus`, `paidAmount`, `isDeleted`. |
| 25 | `StockMovement.ts` | `InventoryTransaction.ts` | Keep immutable ledger; add `variantId`, `variantSku`, `unitCost`, `totalValue`, `imeiCodes[]`, `referenceModel`, `referenceId`, `referenceCode`, `performerId`. |
| 26 | `FinanceTransaction.ts` | `PaymentTransaction.ts` | Add `source` (`pos | website | wholesale | admin | import | payroll`), `referenceModel` (`Order | PurchaseOrder | Payroll | Other`), `referenceId`, `referenceCode`, `partnerType`, `partnerId`, `bankingDetails`, `isDeleted`. |
| 27 | `Staff.ts` | `StaffProfile.ts` + `SalaryConfig.ts` | Link `accountId`, `warehouseId`, `workStatus` (`probation | official | resigned`), `baseSalary`, `allowances[]`, `isDeleted`. |
| 28 | `Attendance.ts` | `Attendance.ts` | Add `warehouseId`, `checkIn`, `checkOut`, `status` (`present | late | leave | absent`), `note`; unique `{ staffId, date }`. |
| 29 | `Payroll.ts` | `Payroll.ts` | Add `month`, `year`, `totalWorkDays`, `baseSalary`, `allowancesTotal`, `deductionsTotal`, `calculatedSalary`, `status` (`draft | pending | paid`), `financeTransactionId`; unique `{ staffId, month, year }`. |
| 30 | `Inquiry.ts` | *(New in `tm-admin`)* | Keep `ticketCode`, `type`, `status`, `priority`, `assignedTo`; link `customerId` / `supplierId`. |
| 31 | `Notification.ts` | `Notification.ts` | Add `taskId`, `recipientId`, `type`, `priority`, `actionUrl`, `isRead`, `readAt`, `archivedAt`. |

---

### Group B — Missing Models to Port from `nuxt4-cms` (14 New Models)

| # | Target Model (`tm-admin`) | `nuxt4-cms` Source | Collection | Purpose & Critical Invariants |
|---|---|---|---|---|
| 1 | `Inventory.ts` | `server/models/Inventory.ts` | `inventories` | **Materialized per-warehouse stock**: `productId`, `variantSku` (default `''`), `warehouseId`, `sku`, `quantityOnHand` (`min: 0`), `quantityReserved` (`min: 0`), `binLocation`, `lowStockThreshold`. **Unique**: `{ productId: 1, variantSku: 1, warehouseId: 1 }`. Replaces the full-scan aggregation in `tm-admin/app/api/inventory/balances/route.ts`. |
| 2 | `ItemSerial.ts` | `server/models/ItemSerial.ts` | `item_serials` | **IMEI / Serial tracking**: `code` (unique uppercase), `productId`, `variantSku`, `warehouseId`, `status` (`available | reserved | sold | transferring | defective | returned`), `importPoId`, `soldOrderId`, `soldToCustomerId`, `importedAt`, `soldAt`, `warrantyEndAt`. |
| 3 | `Counter.ts` | `server/models/Counter.ts` | `counters` | **Atomic sequential codes**: `counterName` (unique), `period` (`YYMM` or `YYMMDD`), `seq` (Number). Uses atomic MongoDB pipeline `findOneAndUpdate` (`nuxt4-cms/server/utils/generateCodeCounter.ts`). |
| 4 | `Attribute.ts` | `server/models/Attribute.ts` | `attributes` | Reusable product/content attribute definitions (`title`, `slug`, `type: 'product' | 'content'`, `values[]`, `sort`, `isDeleted`). Unique `{ slug, type }`. |
| 5 | `Option.ts` | `server/models/Option.ts` | `options` | Reusable variant option templates (`title`, `code` unique, `uiType: 'text' | 'color' | 'image' | 'dropdown' | 'radio' | 'checkbox'`, `values: [{ label, value, meta }]`, `isDeleted`). |
| 6 | `Keywords.ts` | `server/models/Keywords.ts` | `keywords` | Centralized tags/SEO keywords (`title`, `slug`, `type: 'tag' | 'keyword' | 'hashtag'`, `scope: 'product' | 'content' | 'shared'`, `color`, `count`, `isDeleted`). |
| 7 | `DocumentTemplate.ts` | `server/models/DocumentTemplate.ts` | `document_templates` | Customizable print/PDF templates (`code`, `name`, `type: 'quotation' | 'order' | 'invoice'`, `isDefault`, `primaryColor`, toggles for logo/SKU/thumbnail/UOM/discount/totalInWords/bankAccounts/signatures). |
| 8 | `Redirect.ts` | `server/models/Redirect.ts` | `redirects` | Automatic SEO 301/302 URL redirect table (`oldPath` unique, `newPath`, `statusCode`, `entityType`, `entityId`, `isActive`). Populated automatically when `Post`, `StaticPage`, `Category`, or `Product` `fullPath` changes. |
| 9 | `Payment.ts` | `server/models/Payment.ts` | `payments` | Payment gateway attempts & webhook reconciliation (`code`, `orderId`, `customerId`, `method`, `amount`, `currency`, `status`, `gatewayTransactionId`, `gatewayResponse`, `paymentUrl`, `paidAt`, `expiredAt`). |
| 10 | `Cart.ts` | `server/models/Cart.ts` | `carts` | Persistent customer portal shopping cart (`accountId`, `sessionId`, `items: [{ productId, variantSku, quantity, updatedAt }]`). TTL index on anonymous carts. |
| 11 | `UserSession.ts` | `server/models/UserSession.ts` | `user_sessions` | Multi-device session registry (`accountId`, `jti`, `deviceId`, `deviceType`, `browser`, `os`, `ip`, `deviceName`, `lastActiveAt`, `expiresAt` TTL, `isActive`, `revokedAt`). |
| 12 | `WebAuthnCredential.ts` | `server/models/WebAuthnCredential.ts` | `webauthn_credentials` | FIDO2/Passkey credentials (`accountId`, `credentialId` unique, `publicKey`, `counter`, `transports[]`, `deviceName`, `aaguid`, `lastUsedAt`). |
| 13 | `NotificationTask.ts` | `server/models/NotificationTask.ts` | `notification_tasks` | Targeted notification campaigns (`title`, `message`, `type`, `recipientType: 'all' | 'role' | 'users'`, `targetRoles[]`, `correlationId` unique sparse, `stats: { totalSent, totalRead }`, `scheduledAt`, `expiresAt`). |
| 14 | `SystemData.ts` | `server/models/SystemData.ts` | `system_datas` | Reference dictionaries (`type`, `code`, localized `title`, `group`, `meta`, `sort`, `isDeleted`) for UOMs, payment methods, expense categories. Unique `{ type, code }`. |

---

## 4. Concurrency, Atomic Operations & Indexing Strategy

### 4.1. Non-Negative Stock & Reservation Invariant
Every stock mutation MUST obey `quantityOnHand >= 0`, `quantityReserved >= 0`, and `available = quantityOnHand - quantityReserved`:
1. **Reservation (Order Created — Pending/Confirmed)**:
   ```ts
   await Inventory.findOneAndUpdate(
     {
       productId,
       variantSku: variantSku ?? '',
       warehouseId,
       $expr: { $gte: [{ $subtract: ['$quantityOnHand', '$quantityReserved'] }, qty] },
     },
     { $inc: { quantityReserved: qty } },
     { new: true, session }
   );
   ```
   If `null`, abort transaction with `409 Conflict` (`statusMessage: 'error.insufficient_stock'`).
2. **Shipment / POS Direct Export**:
   - Order shipping: `$inc: { quantityOnHand: -qty, quantityReserved: -qty }` (with guard `quantityOnHand >= qty && quantityReserved >= qty`).
   - POS instant checkout: `$inc: { quantityOnHand: -qty }` (with guard `available >= qty`).
3. **Sync Back to `Product`**:
   - `inventoryService.syncProductStockTotals(productId, session)` aggregates `Inventory` across active warehouses and writes `Product.stock`, `Product.reserved`, and `Product.variants[i].stock` so catalog reads stay $O(1)$.

### 4.2. Atomic Sequence Generator (`server/db/counter.ts`)
Port `nuxt4-cms/server/utils/generateCodeCounter.ts` verbatim: single atomic MongoDB `findOneAndUpdate` aggregation pipeline that resets `seq` to `1` when `period` (`YYMM` / `YYMMDD`) changes and increments `seq` otherwise.

### 4.3. Essential Compound & Partial Indexes
- **Products**: `{ sku: 1 }` (unique), `{ barcode: 1 }` (partial unique string), `{ 'variants.sku': 1 }` (partial unique), `{ status: 1, isDeleted: 1, updatedAt: -1 }`, `{ 'slugIndex.locale': 1, 'slugIndex.value': 1 }` (unique sparse), `{ searchString: 'text' }`.
- **Orders**: `{ orderCode: 1 }` (unique), `{ idempotencyKey: 1 }` (unique sparse), `{ status: 1, createdAt: -1 }`, `{ customerId: 1, createdAt: -1 }`, `{ paymentStatus: 1, createdAt: -1 }`.
- **Inventories**: `{ productId: 1, variantSku: 1, warehouseId: 1 }` (unique), `{ warehouseId: 1, quantityOnHand: 1 }`.
- **StockMovements**: `{ movementCode: 1 }` (unique), `{ warehouseId: 1, createdAt: -1 }`, `{ productId: 1, createdAt: -1 }`, `{ referenceModel: 1, referenceId: 1 }`.
- **FinanceTransactions**: `{ code: 1 }` (unique), `{ type: 1, status: 1, createdAt: -1 }`, `{ referenceModel: 1, referenceId: 1 }`, `{ partnerType: 1, partnerId: 1, createdAt: -1 }`.
- **Notifications**: `{ recipientId: 1, isRead: 1, createdAt: -1 }`.
- **UserSessions & RevokedSessions**: TTL `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`.

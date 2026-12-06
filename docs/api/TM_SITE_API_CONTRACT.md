# TM_SITE_API_CONTRACT — Public & Service v1 API Contract (`tm-admin` ↔ `tm-site`)

> Authoritative Phase A3 integration contract (`A3-T2`, `A3-T3`, `A3-T5`, `A3-T6`, `ADR-011`).
> Producer: `tm-admin` (`app/api/v1/public/*`, `app/api/v1/service/*`, `app/api/v1/openapi/route.ts`).
> Consumer: external `tm-site` project (separate repository, out of scope for `tm-admin` implementation).
> Shared npm bridge: `@tuanmjnh/tm-admin-contracts@^0.2.0` and `@tuanmjnh/tm-core@^0.6.0`.
> Related: [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) (`D3`, `D5`), [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-007`, `ADR-011`), [`../integration/tm-platform-packages.md`](../integration/tm-platform-packages.md), [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md).

---

## 1. Architectural Boundary & Shared npm Bridge

`tm-site` is developed and deployed as a **separate project**. It must **never** connect directly to `tm-admin`'s MongoDB database or import Mongoose models. All reads and writes cross the versioned HTTP v1 boundary defined here and validated via shared npm packages:

| Package | Version | Role |
|---|---|---|
| `@tuanmjnh/tm-admin-contracts` | `^0.2.0` | Shared Zod schemas, TypeScript DTOs, `PUBLIC_API_CONTRACT_VERSION` (`'2026-04-v1'`), `FORBIDDEN_PUBLIC_FIELDS`, and `assertNoPrivatePublicFields` across `./common`, `./public/v1`, and `./service/v1`. |
| `@tuanmjnh/tm-core` | `^0.6.0` | Shared pure runtime helpers (`sanitizePublicHref`, `resolveLocalized`, `clampPagination`, `normalizeRedirectFromPath`) ensuring producer (`tm-admin`) and consumer (`tm-site`) apply identical normalization rules. |

### Global Contract Rules

1. **Explicit Allowlist DTOs (`ADR-011`)**: every `/api/v1/public/*` and `/api/v1/service/*` route maps lean MongoDB records into explicit allowlisted DTO objects. Raw Mongoose documents are never returned.
2. **Forbidden Private Fields**: public responses must never contain `costPrice`, `unitCost`, `margin`, `internalNote`, `passwordHash`, `encryptedSecrets`, `webhookSecretEncrypted`, `accessTokenEncrypted`, `supplierId`, `supplierCode`, `supplierName`, `debtBalance`, `baseSalary`, `hubUserId`, `linkedEntityCode`, or `lastWebhookDigest` (enforced via `FORBIDDEN_PUBLIC_FIELDS` in `scripts/verify-core.mjs`). Exception: the dedicated supplier PO lookup route (§3.2) is a verified-supplier endpoint outside the public storefront contract.
3. **Global Publish Gate**: all `/api/v1/public/*` routes inspect `SystemConfig.publishToWebsite` (`key: 'primary'`). When explicitly `false`, routes fail closed with HTTP `403` (`{ enabled: false, error: 'Public API disabled' }`).
4. **Correlation & Headers**: every v1 route emits `X-Request-Id` and explicit `Cache-Control` headers.
5. **Money Representation (`R-06`)**: numeric money fields (`price`, `compareAtPrice`, `subtotal`, `discount`, `total`, `unitPrice`, `lineTotal`) are returned as raw numbers matching `SystemConfig` currency conventions without string formatting. Consumers format display values using `currency` metadata from `/api/v1/public/bootstrap`.
6. **Commerce & Identity Authority (`D3`, `D5`)**: `tm-admin` remains the authoritative system of record for catalog pricing, stock, orders, and workspace/portal accounts. When `tm-site` adds customer login or checkout in its separate repository, it must authenticate and submit orders through versioned `tm-admin` APIs (future `contracts@0.3.0+`) rather than maintaining a parallel password store or mutating business collections directly.

---

## 2. Public Storefront API Surface (`@tuanmjnh/tm-admin-contracts/public/v1`)

All 8 routes below are contract-frozen in `@tuanmjnh/tm-admin-contracts@0.2.0` and verified against Zod schemas in `scripts/verify-core.mjs`.

| Route | Method | Auth | Rate Limit | Cache-Control | Contract Schema |
|---|---|---|---|---|---|
| `/api/v1/public/bootstrap` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicBootstrapResponseSchema` |
| `/api/v1/public/branding` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicBrandingResponseSchema` |
| `/api/v1/public/push-config` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicPushConfigResponseSchema` |
| `/api/v1/public/products` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=30, stale-while-revalidate=120` | `PublicProductsResponseSchema` |
| `/api/v1/public/pages` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicPagesResponseSchema` |
| `/api/v1/public/posts` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicPostsResponseSchema` |
| `/api/v1/public/redirects` | `GET` | Public (`publishToWebsite`) | None (read-only) | `public, s-maxage=60, stale-while-revalidate=300` | `PublicRedirectLookupResponseSchema` / `PublicRedirectListResponseSchema` |
| `/api/v1/public/inquiries` | `POST` | Public (`publishToWebsite`) | `8 / 5 min / IP` (`public:inquiries`) | `no-store` | `PublicCreateInquiryRequestSchema` / `PublicCreateInquiryResponseSchema` |

### 2.1 Field Allowlists & Exclusions

- **`GET /api/v1/public/bootstrap`** (`?locale=vi`)
  - **Allowed**: `version`, `enabled`, `locale`, `company` (`name`, `shortName`, `tagline`, `logo`, `logoDark`, `favicon`, `email`, `phone`, `hotline`, `address`, `website`, `taxId`, `workingHours`, `socialLinks`, `seo`), `localization` (`defaultLocale`, `locales[]`), `currency` (`default`, `supported[]`), `menus` (`header[]`, `footer[]`, `quickLinks[]` — every `url` sanitized via `sanitizePublicHref`), `categories` (`products[]`, `posts[]`), `pages[]`, `generatedAt`.
  - **Excluded**: internal settings, provider secrets, draft pages, inactive categories/menus, internal notes.
- **`GET /api/v1/public/branding`** (`?locale=vi`)
  - **Allowed**: `version`, `enabled`, `locale`, `company` (`name`, `shortName`, `tagline`, `logo`, `logoDark`, `favicon`, `email`, `phone`, `hotline`, `address`, `website`, `socialLinks`, `seo`), `currency`, `localization`.
  - **Excluded**: internal system flags, secrets, provider configuration.
- **`GET /api/v1/public/push-config`**
  - **Allowed**: `enabled`, `vapidPublicKey`, `subject` (read from `infra:web_push` `ProviderConfig.config` only).
  - **Excluded**: `vapidPrivateKey`, `encryptedSecrets`, any non-push provider config.
- **`GET /api/v1/public/products`** (`?locale=vi&q=&categoryId=&slug=&sku=&featured=true&page=1&limit=20`)
  - **Allowed per item**: `id`, `sku`, `barcode`, `uom`, `name`, `slug`, `summary`, `description`, `price`, `compareAtPrice`, `inStock`, `stock`, `categoryId`, `featured`, `thumbnail`, `gallery[]`, `tags[]`, `attributes[]`, `options[]`, `variants[]` (`sku`, `title`, `price`, `compareAtPrice`, `inStock`, `stock`, `image`, `attributes`), `seo`, `updatedAt`.
  - **Pagination**: `clampPagination` (`limit` 1..100, default 20), returns `total`, `page`, `limit`.
  - **Excluded**: `costPrice`, variant cost/margin fields, draft/archived products (only `status: 'active'` returned), supplier references, internal notes.
- **`GET /api/v1/public/pages`** (`?locale=vi&slug=`)
  - **Allowed per item**: `id`, `title`, `slug`, `content`, `seo`, `updatedAt` (ISO string). Only `status: 'published'`.
  - **Excluded**: draft/archived pages, internal author metadata.
- **`GET /api/v1/public/posts`** (`?locale=vi&slug=&category=&q=&page=1&limit=12`)
  - **Allowed per item**: `id`, `title`, `slug`, `excerpt`, `content`, `category`, `featuredImage`, `tags[]`, `seo`, `publishedAt`, `updatedAt` (ISO string). Only `status: 'published'`.
  - **Pagination**: `clampPagination` (`limit` 1..50, default 12), returns `total`, `page`, `limit`.
  - **Excluded**: draft/archived posts, internal author notes.
- **`GET /api/v1/public/redirects`** (`?path=/old-path` or no `path` for list)
  - **Lookup mode (`?path=`)**: normalizes path with `normalizeRedirectFromPath`; matches active `exact` then longest-prefix `prefix` rule; returns `{ enabled: true, matched, redirect: { id, fromPath, toPath, matchType, statusCode } | null }`.
  - **List mode**: returns `{ enabled: true, items: [...] }` (capped at 500 active rules).
  - **Excluded**: inactive rules, internal `notes`, `hits` write side-effects on list.
- **`POST /api/v1/public/inquiries`**
  - **Request body**: validated by `PublicCreateInquiryRequestSchema` (`type`, `customerName`, `phone`, `email`, `subject`, `message`, `source`, `website` honeypot).
  - **Honeypot behavior**: if hidden `website` field is non-empty, returns HTTP `201` with `{ accepted: true, ticketCode: 'SPAM-IGNORED' }` without writing to MongoDB.
  - **Response (`201`)**: `{ accepted: true, ticketCode, status: 'new' }`.
  - **Excluded**: `internalNote`, existing inquiries, customer PII echoes.

---

## 3. Specialized Public Lookup Endpoints (Outside `contracts@0.2.0`)

Two lookup endpoints exist under `/api/v1/public/*` for direct portal/tracking links and are intentionally **not** part of the anonymous storefront catalog contract in `@tuanmjnh/tm-admin-contracts@0.2.0`:

### 3.1 `GET /api/v1/public/orders/lookup`

- **Query**: `code` (exact `orderCode`, max 40 chars) + `phone` (4..20 digits; matches full normalized phone or last 4 digits).
- **Rate limit**: `20 / min / IP` (`public:order-lookup`).
- **Cache-Control**: `no-store`.
- **Allowed response fields**: `found: true`, `order: { orderCode, customerLabel (masked), channel, status, paymentStatus, subtotal, discount, total, items[{ sku, productName, quantity, unitPrice, lineTotal }], createdAt, updatedAt }`.
- **Excluded**: full `customerName`, `customerPhone`, `customerEmail`, shipping address, `costPrice`, internal notes.

### 3.2 `GET /api/v1/public/supplier/orders`

- **Query**: `code` (exact `poCode`, max 40 chars) + `phone` (4..20 digits; matches linked `Supplier.phone` full digits or last 4 digits).
- **Rate limit**: `20 / min / IP` (`public:supplier-po-lookup`).
- **Cache-Control**: `no-store`.
- **Allowed response fields**: `found: true`, `purchaseOrder: { poCode, supplierName, supplierCode, status, total, receivedAt, items[{ sku, productName, quantity, unitCost, lineTotal }], createdAt, updatedAt }`.
- **Note**: exposes purchase-order `unitCost` only after verifying PO code + supplier contact phone. Authenticated supplier accounts should prefer `GET /api/v1/portal/my-purchase-orders`.

### 3.3 Security Hardening Analysis for `S-08` (`A3-T5`)

**Current risk (`S-08`, Medium)**: matching only the last 4 phone digits against a known order/PO code creates a `10,000`-value keyspace. At `20 req/min/IP` with per-process rate limiting (`S-03`), a distributed or persistent client with a known order code could brute-force the 4-digit suffix over several hours.

**Hardening options for `tm-site` integration & Phase A5**:

| Option | Mechanism | Trade-off | Recommendation |
|---|---|---|---|
| **Option 1 (Recommended for next contract minor `0.3.0`)** | Require **full normalized phone number** (≥ 9 digits) OR an **HMAC-signed time-limited lookup token** (`?token=...` emailed/SMSed on order confirmation, 7-day TTL) while deprecating 4-digit suffix matching. | Slightly higher friction for manual lookup unless the user clicks their tracking link; eliminates the 4-digit enumeration space completely. | Adopt when `tm-site` integrates tracking links. |
| **Option 2** | One-time verification code (OTP via Email/SMS) before returning order details. | Requires transactional email/SMS provider configured in `ProviderConfig`; highest UX friction. | Reserve for PII-bearing lookups (addresses/invoices). |
| **Interim posture (accepted residual risk for A3)** | Keep both routes masked (`customerLabel`, no address/email/phone echoed), `Cache-Control: no-store`, `404` uniform error on code or phone mismatch, and `20/min` rate limit until Option 1 ships with `tm-site` tracking links and shared rate limiting (`S-03`). | Documented residual risk tracked under `S-08` in `API_SECURITY_AUDIT.md`. | Active until `contracts@0.3.0` / Phase A5. |

---

## 4. Server-to-Server Service API Surface (`@tuanmjnh/tm-admin-contracts/service/v1`)

All 3 routes require `requireAdminOrServiceKey`: either header `X-Service-Key` matching `TM_ADMIN_SERVICE_KEY` (≥ 16 chars, SHA-256 + `timingSafeEqual`) OR an authenticated `root`/`admin` workspace session.

| Route | Method | Cache-Control | Contract Schema | Key Fields & Exclusions |
|---|---|---|---|---|
| `/api/v1/service/summary` | `GET` | `no-store` | `ServiceSummaryResponseSchema` | `service: 'tm-admin'`, `version: 'v1'`, `authMode: 'service_key' \| 'session'`, `publishToWebsite`, `counts` (`products`, `activeProducts`, `orders`, `customers`, `inquiries`, `pendingInquiries`, `publishedPosts`, `publishedPages`), `generatedAt`. *(Contract drift fixed 2026-12-06: `authMode` aligned to `'service_key' \| 'session'`.)* |
| `/api/v1/service/catalog` | `GET` (`?q=&status=active\|all&page=1&limit=50`) | `no-store` | `ServiceCatalogResponseSchema` | `total`, `page`, `limit`, `items[{ id, sku, barcode, name, slug, price, compareAtPrice, stock, lowStockThreshold, status, categoryId, featured, thumbnail, updatedAt }]`. **Explicitly excludes `costPrice`.** |
| `/api/v1/service/orders` | `GET` (`?status=&channel=&from=&to=&page=1&limit=50`) | `no-store` | `ServiceOrdersResponseSchema` | Read-only ERP reconciliation list: `total`, `page`, `limit`, `items[{ id, orderCode, customerName, customerPhone, channel, status, paymentStatus, subtotal, discount, total, paidAmount, itemCount, createdAt, updatedAt }]`. |

### OpenAPI Discovery

- `GET /api/v1/openapi` returns the live OpenAPI 3.1.0 specification covering public, service, portal, auth, and workspace settings routes (including `/api/settings/modules`).

---

## 5. Provider Credential Storage Comparison (`A3-T6`, Read-Only Reference Note)

Comparison between `tm-admin`'s active `ProviderConfig` design (`ADR-007`) and the read-only reference `nuxt4-cms` `Connect` design:

| Dimension | `tm-admin` (`ProviderConfig`, Active) | `nuxt4-cms` (`Connect`, Read-Only Reference) |
|---|---|---|
| Collection / Model | `provider_configs` (`server/models/ProviderConfig.ts`) | `connects` / `Connect` model (`docs/reference/nuxt4-cms/CONNECT_PROVIDERS.md`) |
| Grouping | `group: 'ai' \| 'infra'` (19 AI + 16 Infra providers in `lib/providerCatalog.ts`) | Typed connect providers (storage, email, payment, AI, webhooks) |
| Encryption at rest | AES-256-GCM (`v1:iv:tag:ciphertext`) via `server/providers/runtime.ts` | Encrypted config store keyed by `CONFIG_ENCRYPTION_KEY` |
| Key source | `TM_PROVIDER_SECRET_KEY` (with fallback chain `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI`, tracked for hardening under `S-06`) | Dedicated `CONFIG_ENCRYPTION_KEY` environment variable |
| Client DTO safety | Masked secrets (`abcd••••wxyz`) + `source: 'database' \| 'env' \| 'none'`; plaintext never leaves server | Server-side decryption only; masked admin previews |
| Key rotation (`S-06`) | Ciphertext carries `v1:` prefix; rotation script (`v1:` → `v2:`) not built yet (Phase A5) | Requires re-encryption when `CONFIG_ENCRYPTION_KEY` rotates |

**Conclusion (`A3-T6`)**: `tm-admin`'s `ProviderConfig` model already covers all active AI and infrastructure providers (including `infra:web_push` read by `/api/v1/public/push-config`) with versioned AES-256-GCM ciphertext. No migration to `nuxt4-cms`'s `Connect` schema is needed. Hardening `TM_PROVIDER_SECRET_KEY` isolation (removing fallback to `MONGODB_URI` in production) and adding a `v1:` → `v2:` re-encryption CLI remain scheduled in Phase A5 (`S-06`).

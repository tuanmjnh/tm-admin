# TM-Admin Public API v1 Contract (Handover for TM-Site)

> **Historical (`docs/README.md`).** Early handover draft only. Phase A3 will replace this with `docs/api/TM_SITE_API_CONTRACT.md` (allowlisted DTOs, auth `D3`, commerce authority `D5`, lookup hardening `S-08`); see [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) §5.

Version: `v1`  
Base path: `/api/v1/public`  
Runtime: Next.js Node.js Server Runtime (never static export).

## General Guarantees

1. **Read-Only & Published-Only**: Public routes never return `draft`, `scheduled`, inactive categories, or internal admin fields.
2. **Feature-Flag Controlled**: Controlled by `SystemConfig.publishToWebsite`. When disabled, public endpoints return HTTP `403` with `{ enabled: false }`.
3. **Locale Resolution**: Pass `?locale=<code>` (e.g. `vi`, `en`, `ja`). Fallback chain is deterministic:
   `requested locale -> system default locale -> first non-empty localized entry`.
4. **Caching & Correlation**: Read responses include `Cache-Control: public, s-maxage=60, stale-while-revalidate=300` while error, lookup, and submission responses return `Cache-Control: no-store`. Every response emits an `X-Request-Id` header for cross-service log correlation.
5. **Rate Limits & Output Hardening**: Public read endpoints enforce 120 req/min per IP (`429` with `Retry-After`), lookup endpoints enforce 20 req/min per IP, and inquiry submissions enforce 8 req/5 min per IP. Rich HTML fields (`description`, `body`) and menu `href` URLs are sanitized on read-out as defense-in-depth.
6. **Health Check**: `GET /api/health` returns `{ ok, service, database, timestamp }` without exposing any credentials or URIs.

## Endpoints

### `GET /api/v1/public/bootstrap?locale=vi`
Returns initial storefront bootstrap payload:
- `company`: localized `companyName`, `brandName`, `email`, `phone`, `address`, localized `about`.
- `seo`: `titleTemplate`, `siteShortName`.
- `localization`: `fallbackLocale`, `autoDetectLocale`, `urlStrategy`, `country`, `measurementUnit`.
- `dateTime`: `timezone`, `dateFormat`, `timeFormat`, `firstDayOfWeek`, `numberFormat`.
- `currency`: `baseCurrency`, `currencyPosition`, `currencySpace`, `decimalPlaces`, `taxEnabled`, `taxRate`, `taxInclusive`, enabled `currencies[]` (`code`, `name`, `symbol`, `exchangeRate`, `decimalPlaces`).
- `menus`: `{ header, footer, quick }` active navigation links resolved to `locale` (`id`, `label`, `href`, `linkType`, `parentId`, `openInNewTab`, `sortOrder`).
- `languages`: enabled languages (`code`, `name`, `nativeName`, `isDefault`).
- `categories`: active `post` and `product` categories resolved to `locale`.

### `GET /api/v1/public/posts?locale=vi&category=&page=1&limit=20`
Returns paginated `published` articles:
- `pagination`: `{ page, limit, total, totalPages }`
- `items`: `{ id, title, slug, body, category, views, updatedAt }` (HTML body is sanitized server-side).

### `GET /api/v1/public/products?locale=vi&categoryId=&page=1&limit=20`
Returns paginated `active` storefront catalog products:
- `pagination`: `{ page, limit, total, totalPages }`
- `items`: `{ id, sku, name, slug, description, categoryId, categoryName, price, compareAtPrice, inStock, stock }`
- All monetary values (`price`, `compareAtPrice`) are integer VND values.

### `GET /api/v1/public/pages?locale=vi&slug=`
Returns `published` multi-language static pages (about, policy, contact, landing pages) with resolved SEO metadata:
- `locale`: resolved locale code
- `total`: total published pages matched
- `items`: `{ id, title, slug, body, template, showInSitemap, seo: { title, description }, updatedAt }`

### `POST /api/v1/public/inquiries`
Accepts public customer contact, warranty, support, and B2B wholesale quote submissions from TM-Site forms:
- **Request JSON**: `{ type?: "contact" | "wholesale" | "warranty" | "support", customerName: string, phone?: string, email?: string, company?: string, subject: string, message: string }`
- **Security**: Server forces `status: "new"` and `source: "website"`, rejects invalid payloads with HTTP `400`, respects `SystemConfig.publishToWebsite` (returns `403` when disabled), and automatically creates an unread admin notification.
- **Response (`201 Created`)**: `{ ok: true, ticketCode: "YC-YYMM-XXXX", status: "new", createdAt }`

### `GET /api/v1/public/orders/lookup?code=DH-2611-4821&phone=1890`
Public order status lookup for TM-Site and the `/portal` Customer Self-Service Portal:
- **Anti-Enumeration Verification**: Requires both exact `code` (`orderCode`) and matching customer phone number (full digits or last 4 digits). Returns `404` when either does not match.
- **Privacy & Rate Limit**: Masks `customerName` into `customerLabel` (e.g., `Nguyễn *** Quân`), omits raw phone/email/internal admin notes, sets `Cache-Control: no-store`, and enforces 20 req/min per IP (`429` with `Retry-After`).
- **Feature Flag**: Respects `SystemConfig.publishToWebsite` (`403` when disabled).
- **Response (`200 OK`)**: `{ found: true, order: { orderCode, customerLabel, channel, status, paymentStatus, subtotal, discount, total, items: [{ sku, productName, quantity, unitPrice, lineTotal }], createdAt, updatedAt } }`

### `GET /api/v1/public/supplier/orders?code=PN-2611-3108&phone=4411`
Supplier Purchase Order status lookup for `/supplier` (Supplier Portal):
- **Verification**: Requires exact `code` (`poCode`) and matching Supplier contact phone (full digits or last 4 digits). Returns `404` on mismatch.
- **Security & Rate Limit**: Sets `Cache-Control: no-store`, respects `SystemConfig.publishToWebsite`, and enforces 20 req/min per IP.
- **Response (`200 OK`)**: `{ found: true, purchaseOrder: { poCode, supplierName, supplierCode, status, total, receivedAt, items: [{ sku, productName, quantity, unitCost, lineTotal }], createdAt, updatedAt } }`

### `GET /api/v1/public/push-config`
Returns Web Push VAPID server readiness (`{ enabled, vapidPublicKey }`) with `Cache-Control: no-store`. Strictly never exposes `VAPID_PRIVATE_KEY`.

### Authenticated Self-Service Portal History (`/api/v1/portal/*`)
- **`GET /api/v1/portal/my-orders`**: Requires an active `customer` (or `admin`) Bearer session (`Cache-Control: no-store`). Ownership is strictly resolved server-side from the signed-in account's `email` or `linkedEntityCode` — client-supplied owner parameters are never accepted.
- **`GET /api/v1/portal/my-purchase-orders`**: Requires an active `supplier` (or `admin`) Bearer session (`Cache-Control: no-store`). Ownership is strictly resolved server-side from the signed-in supplier's `linkedEntityCode` or `email`.

### `GET /api/v1/openapi` & `GET /api/ready`
- **`GET /api/v1/openapi`**: Returns machine-readable OpenAPI 3.1 JSON covering all v1 public, portal, service, and auth endpoints (respects `TM_SITE_ALLOWED_ORIGINS` CORS allowlist).
- **`GET /api/ready`**: Readiness probe verifying live MongoDB connectivity via `ping()`, returning `200 OK` or `503 Service Unavailable` with `X-Request-Id` and `Cache-Control: no-store`.


# TM-Admin API Inventory & Security Matrix

> **Historical / incomplete (`MASTER.md` §4).** Missing `hr/*`, `quotations/*`, `shipping/*`, `redirects`, `seo/audit`, `ai/assist`, `analytics/dashboard`, `customer-segments`, `providers/*`, `system/{seed,migrate,snapshot}`, `v1/webhooks/shipping/[carrierCode]`, `v1/portal/my-quotations`, and still lists retired `/api/auth/setup`. For the verified 99-route inventory and security audit, read [`../audit/API_INVENTORY.md`](../audit/API_INVENTORY.md) and [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md).

All API routes run in the Next.js App Router Node.js runtime (`export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`) and emit `X-Request-Id` on every response.

## 1. Authentication & Session Endpoints (`/api/auth/*`)

All auth endpoints enforce `Cache-Control: no-store`.

| Endpoint | Method | Rate Limit | Auth Required | Purpose |
| --- | --- | --- | --- | --- |
| `/api/auth/me` | `GET` | 120 / 1m | Optional Bearer | Returns current session user, home route, `setupRequired`, `passcodeConfigured`, `hubConfigured`. |
| `/api/auth/setup` | `POST` | 5 / 5m | None (one-time) | Claims initial `admin` account (`scrypt` hash); locks permanently once claimed or when `ADMIN_PASSCODE`/TM-Hub is set. |
| `/api/auth/login` | `POST` | 10 / 5m | Public | Verifies `ADMIN_PASSCODE` or `Account` password hash; issues 12h HMAC-SHA256 Bearer token. |
| `/api/auth/refresh` | `POST` | 20 / 5m | Bearer | Rotates active Bearer token and revokes the previous `jti`. |
| `/api/auth/register-portal` | `POST` | 6 / 10m | Public | Self-registration strictly restricted to `customer` or `supplier` portal accounts with `linkedEntityCode` ownership verification. |
| `/api/auth/hub-callback` | `GET` | 20 / 5m | Public (TM-Hub) | Exchanges TM-Hub authorization code for a local role-scoped Bearer session. |
| `/api/auth/logout` | `POST` | — | Optional Bearer | Revokes active token `jti` on the server. |

## 2. Public Read & Portal APIs (`/api/v1/public/*`, `/api/v1/portal/*`, `/api/v1/openapi`)

Public website endpoints are gated by `SystemConfig.publishToWebsite` (return `404` when disabled).

| Endpoint | Method | Rate Limit | Cache Policy | Purpose |
| --- | --- | --- | --- | --- |
| `/api/v1/openapi` | `GET` | — | `public, max-age=300` | Machine-readable OpenAPI 3.1 contract for TM-Site and service consumers. |
| `/api/v1/public/bootstrap` | `GET` | — | `s-maxage=60` | Company profile, public config, locales, navigation menus. |
| `/api/v1/public/branding` | `GET` | — | `public, max-age=300` | Server-resolved tenant branding & PWA icon asset URLs. |
| `/api/v1/public/push-config` | `GET` | — | `no-store` | Web Push VAPID public key readiness metadata (never exposes private key). |
| `/api/v1/public/pages` | `GET` | — | `s-maxage=60` | Published static pages and SEO metadata. |
| `/api/v1/public/posts` | `GET` | — | `s-maxage=60` | Published blog/news articles with locale resolution. |
| `/api/v1/public/products` | `GET` | — | `s-maxage=60` | Published active catalog items (hides internal cost/drafts). |
| `/api/v1/public/orders/lookup` | `GET` | 20 / 1m | `no-store` | Exact order code + customer phone/last-4 verification. |
| `/api/v1/public/supplier/orders` | `GET` | 20 / 1m | `no-store` | Exact PO code + supplier phone/last-4 verification. |
| `/api/v1/public/inquiries` | `POST` | 8 / 5m | `no-store` | Public customer/partner inquiry submission. |
| `/api/v1/portal/my-orders` | `GET` | 30 / 1m | `no-store` | Authenticated `customer` order history strictly scoped to verified Bearer session. |
| `/api/v1/portal/my-purchase-orders` | `GET` | 30 / 1m | `no-store` | Authenticated `supplier` purchase order history strictly scoped to verified Bearer session. |

## 3. Authenticated Service APIs (`/api/v1/service/*`)

Require `X-Service-Key` (`TM_ADMIN_SERVICE_KEY`) or an authenticated `admin` Bearer token. All enforce `Cache-Control: no-store`.

| Endpoint | Method | Rate Limit | Cache Policy | Purpose |
| --- | --- | --- | --- | --- |
| `/api/v1/service/summary` | `GET` | 60 / 1m | `no-store` | Operational counts, company/config snapshot for TM-Site/platform sync. |
| `/api/v1/service/catalog` | `GET` | 60 / 1m | `no-store` | Paginated full catalog feed with allowlisted `status` & `sort`. |
| `/api/v1/service/orders` | `GET` | 60 / 1m | `no-store` | Paginated orders reconciliation feed with allowlisted `status` & `channel`. |

## 4. Admin Workspace Domain APIs (`/api/*`)

All Admin Workspace routes enforce server-side `requireWorkspacePermission(req, module, action, requestId)` and return `Cache-Control: no-store` + `X-Request-Id`.

- **Health & Readiness**: `GET /api/health` (liveness), `GET /api/ready` (MongoDB ping readiness).
- **Accounts & Maintenance (Admin-only RBAC)**: `GET/POST /api/accounts`, `PATCH/DELETE /api/accounts/[id]`, `GET/POST /api/system/maintenance`.
- **Core Business Domains**: `/api/settings`, `/api/languages` (`GET` public for i18n hydration; mutations admin-only), `/api/categories`, `/api/products`, `/api/products/[id]/stock`, `/api/warehouses`, `/api/inventory/movements`, `/api/orders` (atomic stock deduction + `X-Idempotency-Key`), `/api/customers`, `/api/suppliers`, `/api/purchasing` (goods-receipt inventory ledger sync), `/api/finance`, `/api/promotions`, `/api/staff`, `/api/roles`, `/api/posts`, `/api/pages`, `/api/menus`, `/api/media`, `/api/inquiries`, `/api/notifications`, `/api/audit`.


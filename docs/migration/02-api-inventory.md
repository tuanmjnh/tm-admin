# TM-Admin API Inventory & Security Matrix

All API routes run in the Next.js App Router Node.js runtime (`export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`).

## 1. Authentication & Session Endpoints (`/api/auth/*`)

| Endpoint | Method | Rate Limit | Auth Required | Purpose |
| --- | --- | --- | --- | --- |
| `/api/auth/me` | `GET` | — | Optional Bearer | Returns current session user, home route, `setupRequired`, `passcodeConfigured`, `hubConfigured`. |
| `/api/auth/setup` | `POST` | 5 / 5m | None (one-time) | Claims initial `admin` account (`scrypt` hash); locks permanently once claimed or when `ADMIN_PASSCODE`/TM-Hub is set. |
| `/api/auth/login` | `POST` | 10 / 5m | Public | Verifies `ADMIN_PASSCODE` or `Account` password hash; issues 12h HMAC-SHA256 Bearer token. |
| `/api/auth/register-portal` | `POST` | 6 / 10m | Public | Self-registration strictly restricted to `customer` or `supplier` portal accounts. |
| `/api/auth/logout` | `POST` | — | Optional Bearer | Revokes active token `jti` on the server. |

## 2. Public Read & Portal APIs (`/api/v1/public/*`)

Gated by `SystemConfig.publishToWebsite` (returns `403`/`404` when disabled).

| Endpoint | Method | Rate Limit | Cache Policy | Purpose |
| --- | --- | --- | --- | --- |
| `/api/v1/public/bootstrap` | `GET` | — | `s-maxage=60` | Company profile, public config, locales, navigation menus. |
| `/api/v1/public/pages` | `GET` | — | `s-maxage=60` | Published static pages and SEO metadata. |
| `/api/v1/public/posts` | `GET` | — | `s-maxage=60` | Published blog/news articles with locale resolution. |
| `/api/v1/public/products` | `GET` | — | `s-maxage=60` | Published active catalog items (hides internal cost/drafts). |
| `/api/v1/public/orders/lookup` | `GET` | 20 / 1m | `no-store` | Exact order code + customer phone/last-4 verification. |
| `/api/v1/public/supplier/orders` | `GET` | 20 / 1m | `no-store` | Exact PO code + supplier phone/last-4 verification. |
| `/api/v1/public/inquiries` | `POST` | 8 / 5m | `no-store` | Public customer/partner inquiry submission. |

## 3. Authenticated Service APIs (`/api/v1/service/*`)

Require `X-Service-Key` (`TM_ADMIN_SERVICE_KEY`) or an authenticated `admin` Bearer token.

| Endpoint | Method | Rate Limit | Cache Policy | Purpose |
| --- | --- | --- | --- | --- |
| `/api/v1/service/summary` | `GET` | 60 / 1m | `no-store` | Operational counts, company/config snapshot for TM-Site/platform sync. |
| `/api/v1/service/catalog` | `GET` | 60 / 1m | `no-store` | Paginated full catalog feed with allowlisted `status` & `sort`. |

## 4. Admin Workspace Domain APIs (`/api/*`)

- **Health**: `GET /api/health` (returns connection status without leaking DB URI).
- **Accounts (Admin Bearer enforced)**: `GET/POST /api/accounts`, `PATCH/DELETE /api/accounts/[id]`.
- **Core Business Domains**: `/api/settings`, `/api/languages`, `/api/categories`, `/api/products`, `/api/products/[id]/stock`, `/api/warehouses`, `/api/inventory`, `/api/orders`, `/api/customers`, `/api/suppliers`, `/api/purchasing`, `/api/finance`, `/api/promotions`, `/api/staff`, `/api/roles`, `/api/posts`, `/api/pages`, `/api/menus`, `/api/media`, `/api/inquiries`, `/api/notifications`, `/api/audit`.

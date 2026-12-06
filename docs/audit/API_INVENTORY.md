# API Inventory — `tm-admin`

> Generated directly from source on 2026-12-05 at commit `f972cf2`. Method: `find app/api -name route.ts`, plus grep for
> `export (async) function (GET|POST|...)` and for guard imports/calls. Total: **99** route files.
> **Method warning:** the guard column is the *first* guard found in the file. A file with several methods may use a
> different guard per method (for example `accounts/[id]` PATCH uses `settings:edit` while DELETE uses `settings:delete`;
> `products/bulk` uses `products:edit` plus a `root` check in force mode). Per-method detail belongs to A1.
> No endpoint was called: the guard column is `Verified` from code, runtime behavior is `Not tested`.

## 1. Admin group (`/api/*`, 81 files = 74 business + 4 auth + `health` + `ready` + `media/file`)

| Route | Methods | Guard |
|---|---|---|
| `/api/accounts/[id]` | PATCH, DELETE | permission(settings:edit; DELETE uses settings:delete) |
| `/api/accounts` | GET, POST | permission(settings:view / settings:edit) |
| `/api/ai/assist` | POST | workspace + RBAC |
| `/api/analytics/dashboard` | GET | workspace + RBAC |
| `/api/audit` | GET, POST | workspace + RBAC |
| `/api/categories/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/categories` | GET, POST | workspace + RBAC |
| `/api/customer-segments/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/customer-segments` | GET, POST | workspace + RBAC |
| `/api/customers/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/customers` | GET, POST | workspace + RBAC |
| `/api/finance/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/finance/debts` | GET | workspace + RBAC |
| `/api/finance/payments` | POST | workspace + RBAC |
| `/api/finance` | GET, POST | workspace + RBAC |
| `/api/health` | GET | public (liveness) |
| `/api/hr/attendances` | GET, POST, DELETE | workspace + RBAC |
| `/api/hr/payrolls/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/hr/payrolls` | GET, POST | workspace + RBAC |
| `/api/inquiries/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/inquiries` | GET, POST | workspace + RBAC |
| `/api/inventory/balances` | GET | workspace + RBAC |
| `/api/inventory/movements` | GET, POST | workspace + RBAC |
| `/api/languages/[code]` | PATCH | workspace + RBAC |
| `/api/languages` | GET, POST | workspace + RBAC |
| `/api/media/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/media/file/[...path]` | GET | public (serves files; `nosniff` + CSP sandbox) |
| `/api/media` | GET, POST | workspace + RBAC |
| `/api/media/sync` | POST | workspace + RBAC |
| `/api/menus/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/menus/groups/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/menus/groups` | POST | workspace + RBAC |
| `/api/menus` | GET, POST | workspace + RBAC |
| `/api/notifications/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/notifications` | GET, POST, PATCH | workspace + RBAC |
| `/api/orders/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/orders/bulk` | POST | workspace + RBAC |
| `/api/orders` | GET, POST | workspace + RBAC (POST accepts `X-Idempotency-Key`, per ADR-06) |
| `/api/pages/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/pages` | GET, POST | workspace + RBAC |
| `/api/posts/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/posts` | GET, POST | workspace + RBAC |
| `/api/products/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/products/bulk` | POST | workspace + RBAC, plus root-only for force mode |
| `/api/products` | GET, POST | workspace + RBAC |
| `/api/promotions/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/promotions` | GET, POST | workspace + RBAC |
| `/api/providers/models` | POST | workspace + RBAC |
| `/api/providers` | GET, PUT | workspace + RBAC |
| `/api/providers/test` | POST | workspace + RBAC |
| `/api/purchasing/[id]/receive` | POST | workspace + RBAC |
| `/api/purchasing/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/purchasing` | GET, POST | workspace + RBAC |
| `/api/quotations/[id]/convert` | POST | workspace + RBAC |
| `/api/quotations/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/quotations` | GET, POST | workspace + RBAC |
| `/api/ready` | GET | public (MongoDB ping readiness) |
| `/api/redirects` | GET, POST | workspace + RBAC |
| `/api/roles/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/roles` | GET, POST | workspace + RBAC |
| `/api/seo/audit` | GET | workspace + RBAC |
| `/api/settings` | GET, PUT | workspace + RBAC |
| `/api/shipping/calculate` | POST | workspace + RBAC |
| `/api/shipping/carriers/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/shipping/carriers` | GET, POST | workspace + RBAC |
| `/api/shipping/shipments/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/shipping/shipments` | GET, POST | workspace + RBAC |
| `/api/staff/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/staff` | GET, POST | workspace + RBAC |
| `/api/suppliers/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/suppliers` | GET, POST | workspace + RBAC |
| `/api/system/maintenance` | GET, POST | permission(settings:view / settings:edit) |
| `/api/system/migrate` | GET, POST | permission(settings:view / settings:edit) |
| `/api/system/seed` | GET, POST | root-only |
| `/api/system/snapshot` | GET, POST | root-only |
| `/api/warehouses/[id]` | PATCH, DELETE | workspace + RBAC |
| `/api/warehouses` | GET, POST | workspace + RBAC |

## 2. Auth (`/api/auth/*`, 4 files)

| Route | Methods | Guard |
|---|---|---|
| `/api/auth/login` | POST | public + rate limit |
| `/api/auth/logout` | POST | public + rate limit (revokes when the token is valid) |
| `/api/auth/me` | GET | public + rate limit (returns the user when the token is valid) |
| `/api/auth/refresh` | POST | public + rate limit (rotates the token) |

Not present: `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/hub-callback`. The older docs describe them incorrectly; see `MASTER.md` §4.

## 3. Versioned API (`/api/v1/*`, 18 files)

| Route | Methods | Guard |
|---|---|---|
| `/api/v1/openapi` | GET | public (OpenAPI 3.1 contract) |
| `/api/v1/portal/my-orders` | GET | authenticated (scoped by `linkedEntityCode`) |
| `/api/v1/portal/my-purchase-orders` | GET | authenticated |
| `/api/v1/portal/my-quotations` | GET, POST | authenticated |
| `/api/v1/public/bootstrap` | GET | public + rate limit |
| `/api/v1/public/branding` | GET | public |
| `/api/v1/public/inquiries` | POST | public + rate limit |
| `/api/v1/public/orders/lookup` | GET | public + rate limit |
| `/api/v1/public/pages` | GET | public + rate limit |
| `/api/v1/public/posts` | GET | public + rate limit |
| `/api/v1/public/products` | GET | public + rate limit |
| `/api/v1/public/push-config` | GET | public (public key only) |
| `/api/v1/public/redirects` | GET | public + rate limit |
| `/api/v1/public/supplier/orders` | GET | public + rate limit |
| `/api/v1/service/catalog` | GET | admin session or `X-Service-Key` |
| `/api/v1/service/orders` | GET | admin session or `X-Service-Key` |
| `/api/v1/service/summary` | GET | admin session or `X-Service-Key` |
| `/api/v1/webhooks/shipping/[carrierCode]` | POST | HMAC signature (401 when missing) |

## 4. Guard summary

| Guard | Files |
|---|---|
| `requireWorkspacePermission` | 68 |
| `requirePermission(settings, ...)` | 4 |
| `requireRootUser` | 3 files (`system/seed`, `system/snapshot`, `products/bulk`; the last is also counted under workspace) |
| `requireAdminOrServiceKey` | 3 |
| `requireAuthenticatedUser` | 3 |
| HMAC signature | 1 |
| Public by design | 14 (`health`, `ready`, `media/file`, `v1/openapi`, 10 under `v1/public/*`) |
| Auth (rate-limited) | 4 |

Distinct files: **99**. `products/bulk` appears in both the workspace and root rows, so the rows overlap by one.

## 5. Gaps to close in A1

- Per-endpoint input schema and error contract are not documented; Zod appears in 16 API files, so most routes validate manually and each needs verification.
- Orphan endpoints (not called by any view or client) are unidentified; this needs a cross-check of `apiFetch` usage across the 27 views and the portals.
- Idempotency is only evident on `POST /api/orders`; per-mutation side effects and audit logging are unverified.
- Rate limit coverage of sensitive public endpoints is partial: `/v1/public/branding` and `/v1/public/push-config` do not call `rateLimit`.
- CORS (`server/security/cors.ts`, `TM_SITE_ALLOWED_ORIGINS`) is unverified on `/v1/public/*`.

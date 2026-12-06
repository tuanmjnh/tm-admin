# TM-Admin Internal & Service API Contract

> **Historical (`docs/README.md`).** Partly out of sync (for example warehouse routes live at `/api/warehouses` rather than `/api/inventory/warehouses`, and `/api/v1/service/*` accepts `root` or `admin`). For the verified 99-route inventory, screen contracts and auth guards, read [`../audit/API_INVENTORY.md`](../audit/API_INVENTORY.md), [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) and [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md).

Version: `v1`  
Runtime: Next.js 15 App Router Node.js Runtime (`export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`)  
Persistence: MongoDB Atlas via Mongoose (`/server/db/mongodb.ts`) with cached global connection.

## 1. Security & Runtime Conventions

1. **Server-Only Secrets**: `MONGODB_URI` and `MONGODB_DB_NAME` are read strictly in server-side modules. They are never exposed to client components, browser bundles, or health endpoints.
2. **Graceful Unconfigured Fallback**: When `MONGODB_URI` is not set in local/preview environments, internal GET routes return `{ connected: false, items: [] }` (HTTP `200`) and write routes return HTTP `503` `{ connected: false, error }` so the Admin UI transparently operates on local session state without crashing.
3. **HTML Sanitization**: Rich-text HTML fields (`Post.body`, `StaticPage.body`, `Product.description`) are sanitized server-side (`lib/sanitizeHtml.ts`) on create and update before persistence and before public exposure.
4. **DTO Normalization**: Mongoose `Map<String, String>` localized fields are converted to plain `Record<string, string>` objects via shared helpers; MongoDB `_id` is normalized to string `id`.
5. **Non-Negative Stock Invariant, Ledger Sync & Order Idempotency**: Stock adjustments (`PATCH /api/products/[id]`), warehouse movements (`POST /api/inventory/movements`), and sales orders (`POST /api/orders`) use atomic conditional MongoDB updates to prevent negative stock under concurrent requests (`409` on insufficient inventory). `POST /api/orders` supports optional `X-Idempotency-Key` (`^[a-zA-Z0-9._-]{8,128}$`), auto-records `StockMovement` export entries, and idempotently records cashbook income vouchers when paid; cancelling an order (`PATCH /api/orders/[id]`) restores product stock and blocks reopening cancelled orders (`409`). Receiving a Purchase Order (`PATCH /api/purchasing/[id]` → `received`) atomically adds stock, writes `StockMovement` imports, creates an idempotent supplier payable voucher, and increments supplier debt balance.
6. **Web Push Readiness**: `GET /api/v1/public/push-config` returns `{ enabled, vapidPublicKey }` (`Cache-Control: no-store`) and strictly keeps `VAPID_PRIVATE_KEY` server-only.
7. **Navigation URL Safety, Tree Integrity & Request Correlation**: Navigation menu `href` maps allow only `https://`, `http://`, single-slash `/...`, `#...`, or empty strings (`400` on `javascript:`, `data:`, `vbscript:`, or `//`). Category and menu updates reject self-parenting (`400`) and detach orphaned children on delete. System roles, default warehouse, default language, and suppliers with unsettled debt or open POs are protected from destructive changes (`403`/`409`). Settling a `pending` supplier payable voucher (`PATCH /api/finance/[id]` → `completed`) atomically reduces `Supplier.debtBalance` (`>= 0`) and writes an `AuditLog`. All hardened API routes and `/api/v1/service/*` emit `X-Request-Id` correlation headers.

## 2. Resource Endpoint Matrix

| Domain | Collection Route | Item / Action Routes |
| --- | --- | --- |
| Health | `GET /api/health` | — |
| Settings & Company | `GET / PUT /api/settings` | — |
| Languages | `GET / POST /api/languages` | `PATCH / DELETE /api/languages/[code]` |
| Categories | `GET / POST /api/categories` | `PATCH / DELETE /api/categories/[id]` |
| Products | `GET / POST /api/products` | `PATCH / DELETE /api/products/[id]`, `POST /api/products/[id]/stock` |
| Warehouses | `GET / POST /api/inventory/warehouses` | `PATCH / DELETE /api/inventory/warehouses/[id]` |
| Stock Ledger | `GET / POST /api/inventory/movements` | — |
| Orders & POS | `GET / POST /api/orders` | `PATCH /api/orders/[id]` |
| Customers | `GET / POST /api/customers` | `PATCH / DELETE /api/customers/[id]` |
| Suppliers | `GET / POST /api/suppliers` | `PATCH / DELETE /api/suppliers/[id]` |
| Purchase Orders | `GET / POST /api/purchasing` | `PATCH /api/purchasing/[id]` (auto-adds stock on `received`) |
| Finance / Cashbook | `GET / POST /api/finance` | `PATCH / DELETE /api/finance/[id]` |
| Promotions | `GET / POST /api/promotions` | `PATCH / DELETE /api/promotions/[id]` |
| Staff & Payroll | `GET / POST /api/staff` | `PATCH / DELETE /api/staff/[id]` |
| Roles & RBAC | `GET / POST /api/roles` | `PATCH / DELETE /api/roles/[id]` |
| System Accounts (Admin Auth) | `GET / POST /api/accounts` | `PATCH / DELETE /api/accounts/[id]` |
| Posts / Articles | `GET / POST /api/posts` | `PATCH / DELETE /api/posts/[id]` |
| Static Pages & SEO | `GET / POST /api/pages` | `PATCH / DELETE /api/pages/[id]` |
| Navigation Menus | `GET / POST /api/menus` | `PATCH / DELETE /api/menus/[id]` |
| Media Library | `GET / POST /api/media` | `PATCH / DELETE /api/media/[id]` |
| Inquiries Inbox | `GET / POST /api/inquiries` | `PATCH / DELETE /api/inquiries/[id]` |
| Notifications | `GET / POST /api/notifications` | `PATCH / DELETE /api/notifications/[id]` |
| Audit Logs | `GET / POST /api/audit` | — |

## 3. Authenticated Service APIs (`/api/v1/service/*`)

All `/api/v1/service/*` endpoints are strictly authenticated (`Cache-Control: no-store`) and accept either:
- **Server-to-Server Key**: `X-Service-Key: <TM_ADMIN_SERVICE_KEY>` (verified with constant-time SHA-256 digest comparison; disabled when unset), **OR**
- **Administrator Session**: `Authorization: Bearer <token>` issued to an active `admin` account.

| Endpoint | Rate Limit | Query Allowlist | Response Summary |
| --- | --- | --- | --- |
| `GET /api/v1/service/summary` | 60 req / min | — | Company profile metadata, system config flags (`publishToWebsite`, `baseCurrency`, `timezone`), and live domain counts (`activeProducts`, `publishedPosts`, `publishedPages`, `openOrders`, `unreadInquiries`, `activeWarehouses`). |
| `GET /api/v1/service/catalog` | 60 req / min | `page` (≥1), `limit` (1..100), `status` (`active` \| `draft` \| `out_of_stock`), `sort` (`updated_desc` \| `price_asc` \| `price_desc` \| `stock_asc` \| `sku_asc`) | Paginated localized product DTOs including inventory counts and pricing for TM-Site SSR or ERP sync. |
| `GET /api/v1/service/orders` | 60 req / min | `page` (≥1), `limit` (1..100), `status` (`pending` \| `confirmed` \| `shipping` \| `completed` \| `cancelled`), `channel` (`pos` \| `website` \| `wholesale`) | Paginated orders feed for ERP & TM-Site reconciliation. |
| `GET / POST /api/system/maintenance` | 12 req / 5m (POST) | Admin Bearer required | Non-destructive MongoDB collection counts, integrity diagnostics, dry-run check, and idempotent stock-status reconciliation. |

## 4. Standard Error Response Shape

```json
{
  "error": "Human-readable validation or domain error message"
}
```

- `400 Bad Request`: Missing required fields, invalid ObjectId, or malformed payload.
- `401 Unauthorized`: Missing, expired, or revoked Bearer session / invalid service key.
- `403 Forbidden`: Insufficient RBAC permission or Public API disabled via `SystemConfig.publishToWebsite`.
- `404 Not Found`: Document ID or code not found.
- `409 Conflict`: Insufficient inventory, duplicate unique code (`sku`, `email`, `orderCode`), or last-active-admin safeguard triggered.
- `429 Too Many Requests`: Sliding-window rate limit exceeded (`Retry-After` header included).
- `500 Internal Server Error`: Unexpected server failure (stack traces and DB URIs are never leaked).
- `503 Service Unavailable`: Database not configured in the current environment.

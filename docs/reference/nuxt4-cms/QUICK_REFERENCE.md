# ⚡ Nuxt4 CMS — Quick Reference

> **Last verified against code: 2026-10-19**
> Package manager: **pnpm 10.32.1** (`packageManager` in `package.json`) — never `npm`.

---

## 📁 1. Project structure at a glance

| Area | Count | Path |
|------|------:|------|
| Pages | 94 | `app/pages/` |
| Components (`.vue`) | 193 | `app/components/` |
| Composables | 66 | `app/composables/` (domain folders: `commerce`, `content`, `core`, `customer`, `finance`, `hr`, `inventory`, `products`, `public`, `services`, `shared`, `system`, `ui`) |
| Pinia stores | 23 | `app/stores/` |
| API handlers | 364 | `server/api/` (24 under `/api/auth/*`, 340 under `/api/v1/*`) |
| Mongoose models | 43 | `server/models/` (including `WebAuthnCredential`, `Quotation`, `ShippingCarrier`, `Shipment`) |
| Services | 29 | `server/services/` |
| Server middleware | 2 | `server/middleware/0.mongodb.ts`, `server/middleware/1.auth.ts` |
| Server plugins | 2 | `server/plugins/0.config.ts`, `server/plugins/1.cacheBust.ts` |
| i18n locales | 2 | `i18n/locales/en.json`, `i18n/locales/vi.json` |

**Stack (from `package.json`):** `nuxt ^4.4.2` · `vue ^3.5.30` · `@nuxt/ui ^4.5.1` · `tailwindcss ^4.2.1` · `@pinia/nuxt ^0.11.3` + `pinia-plugin-persistedstate 4.7.1` · `mongoose ^9.3.0` · `zod ^4.3.6` · `jsonwebtoken ^9.0.3` · `@nuxtjs/i18n ^10.2.3` · `nuxt-csurf ^1.6.5`

`nuxt.config.ts` sets **`ssr: false`** (client-only SPA) and `future.compatibilityVersion: 4`.

---

## 🌐 2. API routes by group

Base groups = `/api/auth/*` + 7 × `/api/v1/<group>/*`. Examples below are real handler files.

| Prefix | Guard (from `1.auth.ts`) | Verified example paths |
|--------|--------------------------|------------------------|
| `/api/auth` | login/register/refresh/logout/totp-login/passkey-login exempt; other `/api/auth/*` need token | `POST /api/auth/login` · `POST /api/auth/refresh` · `GET /api/auth/me` · `POST /api/auth/logout` · `POST /api/auth/totp/login` · `POST /api/auth/passkey/login/start` · `POST /api/auth/passkey/login/finish` · `GET /api/auth/routes` · `POST /api/auth/register` |
| `/api/v1/admin` | token required + `hasPermission()` check (`isRoot` bypasses) | `GET /api/v1/admin/dashboard` · `GET /api/v1/admin/system/users` · `POST /api/v1/admin/commerce/pos/checkout` · `GET /api/v1/admin/finance/reports/pnl` |
| `/api/v1/customer` | token read if present (no token → no user context) | `GET /api/v1/customer/cart` · `POST /api/v1/customer/checkout` · `GET /api/v1/customer/orders` |
| `/api/v1/supplier` | token required + `supplierId`/`isRoot` + permission check | `GET /api/v1/supplier/dashboard` · `GET /api/v1/supplier/items` |
| `/api/v1/public` | public (middleware not applied) | `GET /api/v1/public/company` · `GET /api/v1/public/menus/:position` · `GET /api/v1/public/resolve/...slug` · `GET /api/v1/public/system/config` |
| `/api/v1/notify` | token read if present (no token → no user context) | `GET /api/v1/notify` · `POST /api/v1/notify/read-all` · `POST /api/v1/notify/subscribe` |
| `/api/v1/root` | **`isRoot` required** (403 `error.root_access_required`) | `POST /api/v1/root/seed/:module` · `DELETE /api/v1/root/seed/:module` · `GET /api/v1/root/seed` · `GET /api/v1/root/recalc` |
| `/api/v1/system` | ⚠️ directory exists but has **0 handlers today** — system endpoints live under `/api/v1/admin/system/*` (users, roles, routes, config, data, import) | — |

---

## 🔐 3. Auth flow

```text
Client (useAuth, app/composables/system/useAuth.ts)
  POST /api/auth/login  { usernameOrEmail, password, deviceId, deviceType? }
        │                 deviceType: 'pc' | 'mobile' | 'tablet' | 'web' (default 'web')
        ▼
login.post.ts → userService.login() → { success, data: { user, accessToken } }
  Set-Cookie: auth_refresh_token (httpOnly, sameSite=lax, 7 days)
  Set-Cookie: auth_logged_in     (7 days)
  Client stores accessToken in cookie `auth_token` (7d, sameSite=lax, secure in prod)
        ▼
Subsequent requests:  Authorization: Bearer <accessToken>
                      (fallback: `auth_token` cookie — server/middleware/1.auth.ts)
        ▼
verifyAccessToken(JWT) → load user (cached) → check UserSession.isActive
  → event.context.user = { ...payload, permissions, allowedRouteIds, isRoot, type, ... }
  → admin/supplier: userService.hasPermission(path, method, permissions)
        ▼
Expired access token → POST /api/auth/refresh  (reads `auth_refresh_token` cookie)
  → { success, data: { accessToken } }
Logout → POST /api/auth/logout
```

**Permission strings** come from `role.allowedRoutes[].permissions`, format **`METHOD:/path`**, matched in `auth.service.ts → hasPermission()`:

```text
GET:/api/v1/admin/products/items   exact/prefix match on path
ALL:... or no ':' → method ignored          trailing * → prefix match
/:param segments → regex match              * alone → allow everything
```

Public/whitelisted paths in `1.auth.ts`: `/api/auth/login`, `/register`, `/refresh`, `/logout`, `/api/auth/totp/login`, `/api/auth/passkey/login/start`, `/api/auth/passkey/login/finish`, `/api/v1/admin/auth/login`.

---

## 🛠 4. Key commands (`pnpm run <script>`)

| Script | Purpose |
|--------|---------|
| `dev` | `nuxt dev` |
| `dev:https` | HTTPS dev server using `./mkcert/*.pem` certs |
| `build` | `nuxt build` (`prebuild` auto-runs `cache:clear`) |
| `preview` | `nuxt preview` |
| `typecheck` | `nuxt typecheck` |
| `lint` | `eslint .` |
| `build:vercel` | Vercel preset build (8 GB heap) |
| `deploy:vercel` | `vercel deploy --prebuilt --archive=tgz` |
| `run:local` | `node .output/server/index.mjs` |
| `cache:clear` | rimraf `.nuxt .vercel node_modules/.cache node_modules/.vite .output` |
| `pwa-generator` | PWA icons from `images/logo.png` |
| `scripts:generate-vapid-keys` | `node scripts/generate-vapid-keys.js` (web push) |
| `mkcert:install` / `mkcert:localhost` / `mkcert:lan` / `mkcert:root` | local HTTPS certificate management |

Also: `generate`, `dev:vercel`, `build:debug`, `build:node-server`, `nuxt:info`.

---

## 📖 5. Common enums & constants — `shared/utils/constants.ts`

| Constant | Exact values |
|----------|--------------|
| `ORDER_STATUSES` | `pending`, `processing`, `shipped`, `completed`, `cancelled` |
| `PAYMENT_STATUSES` | `unpaid`, `paid`, `partial`, `refunded` |
| `PURCHASE_ORDER_STATUSES` | `draft`, `ordered`, `receiving`, `pending`, `completed`, `cancelled` |
| `TRANSACTION_STATUSES` | `pending`, `completed`, `failed` |
| `PAYMENT_METHODS` | `cash`, `banking`, `cod`, `card`, `other` |
| `PAYMENT_TYPES` | `debt`, `now`, `partial` |
| `PAYMENT_GATEWAY_METHODS` | `cod`, `banking`, `momo`, `stripe`, `paypal` |
| `PAYMENT_GATEWAY_STATUSES` | `pending`, `processing`, `success`, `failed`, `refunded`, `expired` |
| `TRANSACTION_TYPES` | `in`, `out` |
| `TRANSACTION_SOURCES` | `pos`, `portal`, `admin`, `import` |
| `PARTNER_TYPES` | `Customer`, `Supplier`, `Employee`, `Other` |
| `REF_MODELS` | `Order`, `PurchaseOrder`, `Other`, `None` |
| `INVENTORY_TRANSACTION_TYPES` | `import`, `export`, `return_in`, `return_out`, `transfer_in`, `transfer_out`, `adjustment_inc`, `adjustment_dec` |
| `INVENTORY_REF_MODELS` | `PurchaseOrder`, `Order`, `InventoryTransfer`, `InventoryAdjustment` |
| `QUOTATION_STATUSES` | `draft`, `submitted`, `quoted`, `revision_requested`, `confirmed`, `converted`, `rejected`, `expired`, `cancelled` |
| `SHIPPING_CARRIERS` | `viettel_post`, `vnpost`, `spx_express`, `manual` |
| `SHIPMENT_STATUSES` | `ready_to_pick`, `picking`, `picked`, `in_transit`, `out_for_delivery`, `delivered`, `delivery_failed`, `returning`, `returned`, `cancelled` |
| `SYSTEM_ID` | `'000000000000000000000001'` |

Each has a matching `export type X = typeof X[number]`. `server/models/Schemas.ts` re-exports spread copies (`ORDER_STATUSES_ENUM`, `PAYMENT_STATUSES_ENUM`, `TRANSACTION_STATUSES_ENUM`, `PURCHASE_ORDER_STATUSES_ENUM`, `PAYMENT_GATEWAY_STATUSES_ENUM`, `QUOTATION_STATUSES_ENUM`, `SHIPPING_CARRIERS_ENUM`, `SHIPMENT_STATUSES_ENUM`) for Mongoose validation. Login-only enum: `deviceType: 'pc' | 'mobile' | 'tablet' | 'web'` (`server/api/auth/login.post.ts`).

---

## 🗄 6. State management pattern

- **Pinia setup stores** — `defineStore('orders', () => { … })` with `ref`/`reactive` state + exported actions (see `app/stores/orders.ts`).
- Typical store shape: entity list + `currentX`, **cursor pagination** (`{ cursor, limit: 20 }`, `canLoadMore`), per-view `loading = reactive({ list, item, action })`, dedupe-merge setters (`setOrders(reset)`), `resetState()`.
- **Stores hold data only** — fetching/serialization lives in the 66 **composables** (domain folders) using `$fetch('/api/...')`.
- Types come from the global **`Models.*`** namespace (`declare namespace Models` in `shared/types/<domain>/*.d.ts`).
- Auth state is *not* a store: `useState('auth_user')` + `useState('auth_token')` inside `useAuth`.
- `pinia-plugin-persistedstate` is registered in `nuxt.config.ts`, but no store currently sets `persist: true`.

---

## 🧭 7. File naming conventions

**Nitro handlers (`server/api/…`)** — filename = path + HTTP method:

| File | Route |
|------|-------|
| `admin/products/items/index.get.ts` | `GET /api/v1/admin/products/items` |
| `admin/products/items/index.post.ts` | `POST /api/v1/admin/products/items` |
| `admin/products/items/list.post.ts` | `POST /api/v1/admin/products/items/list` |
| `[id]/index.get.ts` / `[id]/index.put.ts` | `GET` / `PUT …/:id` |
| `[id]/update-status.patch.ts` | `PATCH …/:id/update-status` |
| `[key].get.ts`, `[position].get.ts`, `[module].post.ts` | single dynamic segment |
| `public/resolve/[...slug].get.ts` | catch-all `…/:slug(.*)` |

**Pages (`app/pages/…`)** — dynamic segments use `[id].vue`, `[slug].vue` (verified present); domain folders: `commerce`, `content`, `customer`, `finance`, `hr`, `inventory`, `notifications`, `notify`, `products`, `profile`, `root`, `settings`, `supplier`, `system`.

---

## 🐛 8. Troubleshooting

| Symptom / topic | Reality in code |
|-----------------|-----------------|
| **401 vs 403** | `401` = missing/invalid/expired token, revoked session (`error.invalid_session`), user gone; `403` = permission denied (`error.access_denied`), non-root hitting `/api/v1/root/*`, locked account (`error.account_locked`) |
| **Seed endpoints bypass auth** | `1.auth.ts`: any `/api/v1/root/seed/*` path in `NODE_ENV=development` gets a fake context `{ userId: 'system-seed', isRoot: true, type: 'system' }` — **no token needed in dev**; production requires real root token |
| **MongoDB connection** | `server/middleware/0.mongodb.ts` calls `connectMongoDB()` before every request. `nuxt.config.ts` default: `MONGODB_URI` → `mongodb://localhost:27017`, `MONGODB_NAME` → `nuxt4-cms`; `mongo.database.ts` throws `MONGODB_URI is not defined` if empty. Pool sizes kept tiny for serverless (`maxPoolSize: 1`), `bufferCommands: false` |
| **JWT env vars** | `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRE` (default `1h`), `JWT_REFRESH_EXPIRE` (default `7d`) — defined in `nuxt.config.ts → runtimeConfig`. Expiry can be overridden at runtime via DB config keys `jwt_expire` / `jwt_refresh_expire` (`config.service.ts`) |
| **Cookies** | `auth_token` (client-set access token), `auth_refresh_token` (httpOnly, server-set), `auth_logged_in`, `deviceId` (10 years) |
| **No SSR** | `ssr: false` — everything renders client-side; don't expect server-rendered HTML |
| **Build caches** | `prebuild` runs `cache:clear`; run it manually if `.nuxt`/`.output` goes stale |
| **Permission checks fail for admin routes** | Permissions are `METHOD:/path` strings on `role.allowedRoutes`; `isRoot` bypasses all checks, everyone else must match exactly (or via `*` / prefix / `/:param` rules) |

---

## 🔗 9. Related docs

- [INDEX.md](./INDEX.md) — documentation map
- [API_REFERENCE.md](./API_REFERENCE.md) — endpoint details
- [ARCHITECTURE.md](./ARCHITECTURE.md) — architecture
- [modules/SYSTEM_MODULE.md](./modules/SYSTEM_MODULE.md) — auth, RBAC, configuration
- [../README.md](../README.md) — project overview & setup

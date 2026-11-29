# System Module

> Last verified against code: 2026-10-19

## Overview

The System module owns authentication, sessions, user/role administration, the
permission-route catalogue, system configuration, dictionary data, bulk import,
CMS menus and notifications.

There is **no per-endpoint auth helper** (no `requireAuth` utility exists in this
codebase). All access control is enforced centrally in
`server/middleware/1.auth.ts` — every request passes through it before any route
handler runs.

**Related docs:** [../API_REFERENCE.md](../API_REFERENCE.md),
[../ARCHITECTURE.md](../ARCHITECTURE.md), [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md),
[../QUICK_REFERENCE.md](../QUICK_REFERENCE.md), [../ENVIRONMENT.md](../ENVIRONMENT.md),
[CATALOG_MODULE.md](CATALOG_MODULE.md), [COMMERCE_MODULE.md](COMMERCE_MODULE.md)

### Verified endpoint map

| Area | Base path | Endpoints |
|------|-----------|-----------|
| Auth, profile, sessions | `/api/auth/*` | 24 |
| Users | `/api/v1/admin/system/users*` | 19 |
| Roles | `/api/v1/admin/system/roles*` | 10 |
| Permission routes | `/api/v1/admin/system/routes*` | 9 |
| Configuration | `/api/v1/admin/system/config*` | 6 (+1 public) |
| Dictionary data | `/api/v1/admin/system/data*` | 10 |
| Bulk import | `/api/v1/admin/system/import*` | 2 |
| CMS menus (admin) | `/api/v1/admin/menu*` | 17 |
| CMS menus (public) | `/api/v1/public/menus/[position]` | 1 |
| Notifications | `/api/v1/admin/notifications*` (6), `/api/v1/notify*` (6) | 12 |

Full request/response detail: [../API_REFERENCE.md](../API_REFERENCE.md).

---

## 1. Authentication & Sessions

### 1.1 Login

```
POST /api/auth/login
```

```json
{
  "usernameOrEmail": "admin@cms.local",
  "password": "secret123",
  "deviceType": "pc",
  "deviceId": "device-001"
}
```

- `usernameOrEmail`, `password` (min 6) and `deviceId` are **required**;
  `deviceType` is optional: `pc | mobile | tablet | web` (default `web`).
- Lookup is case-insensitive on email **or** username; inactive accounts are not matched.
- Passwords are bcrypt-hashed with 10 salt rounds in a `pre('save')` hook
  (`server/models/User.ts`), compared with `user.comparePassword()`.
- A `UserSession` document is created/updated per `deviceId` (7-day expiry) and its
  id is embedded in both tokens as `sessionId`.
- Response: `{ success, data: { user, accessToken } }` plus cookies
  `auth_refresh_token` (HttpOnly, 7 days) and `auth_logged_in`.

Other entry points: `POST /api/auth/register`, `POST /api/auth/refresh`
(reads the refresh cookie, rotates `accessToken`), `POST /api/auth/logout`,
`GET /api/auth/me`, `GET /api/auth/routes`.

### 1.2 Token model

| | Access token | Refresh token |
|---|---|---|
| Signing key | runtime `jwtSecret` | runtime `jwtRefreshSecret` |
| Expiry config key | `jwt_expire` (default `1h`) | `jwt_refresh_expire` (default `30d`) |
| Delivered as | `Authorization: Bearer …` (client also mirrors it into `auth_token` cookie) | `auth_refresh_token` HttpOnly cookie |
| Payload | `{ userId, email, username, name, roles, deviceType?, sessionId }` | same payload |

Expiry values live in system config (group `security`) and can be changed at
runtime; the code falls back to `config.jwtExpire` / `'1h'` and
`config.jwtRefreshExpire` / `'7d'`.

### 1.3 Profile & session endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/auth/profile` | Current user profile (role + `allowedRoutes` populated) |
| `PUT /api/auth/profile` | Update own profile |
| `PUT /api/auth/profile/password` | Change own password |
| `POST /api/auth/profile/fcm-token` | Register/remove FCM token |
| `GET /api/auth/profile/sessions` | List own sessions |
| `PATCH /api/auth/profile/sessions` | Bulk toggle own sessions |
| `PATCH /api/auth/profile/sessions/[id]` | Activate/deactivate one session |
| `DELETE /api/auth/profile/sessions/[id]` | Revoke one session |
| `POST /api/auth/totp/setup` | Generate TOTP secret & QR code for 2FA setup |
| `POST /api/auth/totp/verify` | Verify initial OTP code, enable 2FA and get recovery codes |
| `POST /api/auth/totp/disable` | Turn off 2FA with current OTP or recovery code |
| `POST /api/auth/totp/login` | Complete login challenge using TOTP code |
| `POST /api/auth/passkey/register/start` | Request WebAuthn registration options & challenge |
| `POST /api/auth/passkey/register/finish` | Verify device attestation & save passkey |
| `POST /api/auth/passkey/login/start` | Request WebAuthn authentication options & challenge |
| `POST /api/auth/passkey/login/finish` | Verify passkey assertion & complete login |
| `GET /api/auth/passkey/list` | List user's registered passkeys |
| `DELETE /api/auth/passkey/delete` | Remove a registered passkey |

---

## 2. Authorization (RBAC)

### 2.1 Where permissions live

Two collections, one direction of reference:

```
Role.allowedRoutes ──► SystemRoute (_id[])
SystemRoute.permissions: ["GET:/api/v1/admin/system/users", "POST:/api/v1/admin/system/users/list", …]
```

- **`SystemRoute`** (`server/models/SystemRoute.ts`): navigation/permission tree —
  `path` (UI path, e.g. `/system/users`), `name` (unique), `label`, `icon`,
  `permissions[]`, `sort`, `isVisible`, `parent`.
  The tree is seeded from `server/data/system-routes/*.json`
  (dashboard, products, commerce, inventory, finance, content, hr, notify, settings, system).
- **`Role`** (`server/models/Role.ts`): `code` (unique, uppercase), `title`,
  `description`, `color`, `icon`, `allowedRoutes[]` (ObjectIds of SystemRoute),
  `types[]`, `isDefault`, `sort`.
- A permission string is either `METHOD:/api/path` or a bare `/api/path`
  (which matches **any** HTTP method). `*` matches everything.

### 2.2 Request-time enforcement

`server/middleware/1.auth.ts` runs for `/api/auth`, `/api/v1/admin`,
`/api/v1/root`, `/api/v1/customer`, `/api/v1/supplier` and `/api/v1/notify`:

1. Skips `login`, `register`, `refresh`, `logout`, `totp/login`, `passkey/login/start`, `passkey/login/finish` (and dev seed routes).
2. Reads token from `Authorization: Bearer`, falling back to `auth_token` cookie.
3. Verifies the access token; if it carries `sessionId`, checks the session is still
   active (RAM cache, revalidated every 60 s) → otherwise `401 error.invalid_session`.
4. Loads the user (cached) → inactive user ⇒ `403 error.account_locked`.
5. Builds context from `role.allowedRoutes`:
   - `permissions` = flattened, de-duplicated `route.permissions[]`
   - `allowedRouteIds` = the route ObjectIds
   - plus `userId`, `isRoot`, `customerId`, `supplierId`, `warehouseId`, `type`.
6. Enforcement:
   - `/api/v1/admin/*`, non-root → `hasPermission(path, method, permissions)` or `403 error.access_denied`
   - `/api/v1/root/*` → requires `isRoot`, else `403 error.root_access_required`
   - `/api/v1/supplier/*` → requires `supplierId` (+ permission check for non-root)
   - root users bypass permission checks entirely

Matching rules (`authService.hasPermission`, `server/services/auth.service.ts`):

- query string is stripped before matching;
- `*` in the user's permissions allows everything;
- exact match, or request path starts with `permissionPath + '/'` (prefix grant);
- trailing `*` in the permission grants a prefix;
- `/:param` segments in the permission match `[^/]+`;
- method must be `ALL` (bare path) or equal the request method.

### 2.3 Menu visibility

`GET /api/auth/routes` returns `routeService.getForUser(permissions, allowedRouteIds)`:

- Non-root users see **only routes whose ids are in `role.allowedRoutes`**
  (visibility is id-based);
- routes carrying `permissions[]` are additionally filtered by permission match
  (used for root/legacy fall-through);
- children are included only if their parent chain is accessible.

The same tree drives the client via `useSystemRoute()` (`app/composables/system/useSystemRoute.ts`).

### 2.4 Client-side checks

```ts
// app/composables/system/usePermission.ts
const { hasPermission } = usePermission()
if (hasPermission('POST:/api/v1/admin/system/roles/list')) showRolesButton.value = true
```

The composable derives permissions from the fetched route tree
(`route.permissions` of allowed routes) — it mirrors, but does not replace,
server-side enforcement.

### 2.5 Seeded roles

`server/data/seed-data/roles.ts` seeds 13 roles. `ROOT` carries `["*"]`
(all route ids at seed time); all others carry API path prefixes that
`seedRoles()` maps onto SystemRoute ids (excluding route nodes for
`/delete`, `/system/seed` and route create/edit/trash for non-ROOT/non-ADMIN):

`ROOT`, `ADMIN`, `MANAGER`, `CONTENT_APPROVER`, `CONTENT_EDITOR`, `CONTENT_WRITER`,
`PRODUCT_MANAGER`, `SALES_STAFF`, `WAREHOUSE_MANAGER`, `ACCOUNTANT`, `HR_MANAGER`,
`CUSTOMER` (default), `SUPPLIER`.

---

## 3. Users

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/users` | Paged list |
| `POST /api/v1/admin/system/users` | Create user |
| `POST /api/v1/admin/system/users/list` | Filtered/paged query |
| `PATCH /api/v1/admin/system/users` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/system/users` | Permanent bulk delete (`{ ids }`) |
| `PATCH /api/v1/admin/system/users/status` | Bulk activate/lock (`{ ids, isActive }`) |
| `POST /api/v1/admin/system/users/check` | Uniqueness check (email/username) |
| `POST /api/v1/admin/system/users/authors` | Author picker list |
| `GET /api/v1/admin/system/users/[id]` | Detail |
| `PUT /api/v1/admin/system/users/[id]` | Update one |
| `DELETE /api/v1/admin/system/users/[id]` | Soft delete one |
| `PATCH /api/v1/admin/system/users/[id]/status` | Toggle active |
| `POST /api/v1/admin/system/users/[id]/change-password` | Admin sets new password |
| `POST /api/v1/admin/system/users/[id]/reset-password` | Reset password |
| `GET /api/v1/admin/system/users/[id]/sessions` | Sessions of that user |
| `PATCH /api/v1/admin/system/users/[id]/sessions` | Bulk toggle |
| `DELETE /api/v1/admin/system/users/[id]/sessions` | Revoke all |
| `GET /api/v1/admin/system/users/[id]/staff-profile` | Linked staff profile |
| `GET /api/v1/admin/system/users/[id]/history` | Change history |

### 3.1 Entity (`server/models/User.ts`)

`email` (unique), `username` (unique, min 3), `password` (min 6, bcrypt),
`profile` (shared `ProfileSchema`: fullName, phone, avatar, address, city, country,
gender, birthday, bio, social, bankAccounts…), `type` (free string, default
`system`; `customer`/`supplier` link to their entities), `roleId`,
`warehouseId`, `supplierId`, `isRoot`, `isActive`, `lastLoginAt`, `lastLoginIp`,
`pushSubscriptions[]`, `history[]`. `customerId` is a **virtual** (one user ↔ one customer).

### 3.2 Create user

`POST /api/v1/admin/system/users` validates with `createUserSchema`
(`shared/schemas/user.ts`) — `email`, `username`, `roleId` required:

```json
{
  "email": "thanh@cms.local",
  "username": "thanh",
  "password": "secret123",
  "type": "system",
  "roleId": "<role ObjectId>",
  "profile": { "fullName": "Nguyen Van Thanh", "phone": "0900000000" },
  "isActive": true
}
```

`roleId` may be a 24-hex ObjectId **or** a role `code` — `POST …/users` resolves a
non-hex value via `Role.findOne({ code })` before delegating to
`userService.createUser()` (which also handles the linked Customer/StaffProfile
records). `PUT …/users/[id]` validates with `createUserSchema(...).partial()` and
resolves role codes the same way.

---

## 4. Roles

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/roles` | Paged list |
| `POST /api/v1/admin/system/roles` | Create role |
| `POST /api/v1/admin/system/roles/list` | Filtered query |
| `PATCH /api/v1/admin/system/roles` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/system/roles` | Permanent bulk delete (`{ ids }`) |
| `PUT /api/v1/admin/system/roles/sort` | Reorder |
| `POST /api/v1/admin/system/roles/check` | Uniqueness check on `code` |
| `PUT /api/v1/admin/system/roles/[id]` | Update one (clears the auth RAM cache) |
| `DELETE /api/v1/admin/system/roles/[id]` | Permanent delete |
| `GET /api/v1/admin/system/roles/[id]/history` | Change history |

```json
POST /api/v1/admin/system/roles
{
  "code": "ORDER_MANAGER",
  "title": "Order manager",
  "description": "Manage orders and customers",
  "allowedRoutes": ["<SystemRoute id>", "<SystemRoute id>"],
  "types": ["staff"],
  "color": "#3b82f6",
  "icon": "i-lucide-shield-check",
  "sort": 14
}
```

`allowedRoutes` is a plain array of SystemRoute ids (validated by
`createRoleSchema`, `shared/schemas/role.ts`). Changing a role takes effect on the
next request — permissions are re-derived from the database per request.

---

## 5. System Routes (permission catalogue)

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/routes` | Paged list |
| `POST /api/v1/admin/system/routes` | Create node (reloads route cache) |
| `POST /api/v1/admin/system/routes/list` | Filtered query |
| `PATCH /api/v1/admin/system/routes` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/system/routes` | Permanent bulk delete (`{ ids }`) |
| `PUT /api/v1/admin/system/routes/order` | Reorder |
| `PUT /api/v1/admin/system/routes/[id]` | Update one (reloads route cache) |
| `DELETE /api/v1/admin/system/routes/[id]` | Permanent delete |
| `GET /api/v1/admin/system/routes/[id]/history` | Change history |

```json
POST /api/v1/admin/system/routes
{
  "name": "system-users-create",
  "label": "Create",
  "path": "/system/users/create",
  "icon": "i-lucide-plus",
  "sort": 1,
  "isVisible": false,
  "parent": "<parent SystemRoute id>",
  "permissions": ["POST:/api/v1/admin/system/users", "POST:/api/v1/admin/system/users/check"]
}
```

Routes are cached in RAM (`routeService.load()` at boot, `reload()` after writes).
`GET /api/auth/routes` falls back to a reload when the cache is empty.

---

## 6. System Configuration

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/config` | All keys with metadata (label, group, type, widget, value — `configService.list()`, `fields` projection) |
| `POST /api/v1/admin/system/config` | Upsert one object **or** an array of `{ key, value, … }` |
| `POST /api/v1/admin/system/config/list` | Stored `SystemConfig` rows only, paged (`q`, `group`, `limit`, `page`, `sort`) |
| `GET /api/v1/admin/system/config/defaults` | Flat `{ ...public, ...private }` default values |
| `GET /api/v1/admin/system/config/[key]` | One value (`null` when unset) |
| `GET /api/v1/admin/system/config/[id]/history` | Change history |
| `GET /api/v1/public/system/config` | Public keys only, plain key → value map (no auth, no wrapper) |

- Storage: `SystemConfig` (`key`, `value`, `type` `string|number|boolean|json|image`,
  `inputType`, `isPublic`, `group`, `subGroup`, `options`, `sort`).
- Metadata (labels, groups, input widgets, defaults) is static
  (`configMeta` in `server/services/config.service.ts`); DB rows override values.
- Writes go through `configService.setMany()` (bulk upsert) and update the RAM
  cache immediately — no restart needed.
- Representative keys: `site_name`, `site_url`, `logo`/`favicon`, `maintenance_mode`,
  `content_locales`, `content_locale`, `i18n_config`, `date_settings`,
  `finance_settings.default_currency`, `image_storage_mode`, `route_load_mode`,
  `jwt_expire`, `jwt_refresh_expire`.

```json
POST /api/v1/admin/system/config
[
  { "key": "site_name", "value": "My Shop" },
  { "key": "maintenance_mode", "value": false },
  { "key": "jwt_expire", "value": "2h" }
]
```

---

## 7. System Data (dictionaries)

Reusable lookup values (`SystemData`: `title`, `code`, `type`, `group`, `sort`).

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/data` | Paged list |
| `POST /api/v1/admin/system/data` | Create entry |
| `POST /api/v1/admin/system/data/list` | Filtered query |
| `PATCH /api/v1/admin/system/data` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/system/data` | Permanent bulk delete (`{ ids }`) |
| `PUT /api/v1/admin/system/data/sort` | Reorder |
| `GET/PUT/DELETE /api/v1/admin/system/data/[id]` | Read / update / delete |
| `GET /api/v1/admin/system/data/[id]/history` | Change history |

---

## 8. Bulk Import

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/system/import` | Sample/template rows for a target |
| `POST /api/v1/admin/system/import` | Validate + apply rows |

```json
POST /api/v1/admin/system/import
{ "target": "items", "locale": "vi", "autoFixSlug": true, "rows": [ … ] }
```

- Implemented targets: `items`, `item_categories`, `posts`, `pages`, `post_categories`.
- `serials` returns **400 “not implemented”** — there is no serial/IMEI bulk import.
- There is no per-module import endpoint (e.g. no `/api/…/items/import` inside the
  products module); the products module exposes read/list endpoints only.

---

## 9. CMS Menus

Site navigation menus (distinct from the admin sidebar, which is the SystemRoute tree).

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/menu` | Paged list |
| `POST /api/v1/admin/menu` | Create menu |
| `POST /api/v1/admin/menu/list` | Filtered query |
| `PATCH /api/v1/admin/menu` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/menu` | Permanent bulk delete (`{ ids }`) |
| `PUT /api/v1/admin/menu/sort` | Reorder menus |
| `GET/PUT/DELETE /api/v1/admin/menu/[id]` | Read / update / delete |
| `PATCH /api/v1/admin/menu/[id]/settings` | Menu settings (incl. permission type) |
| `POST /api/v1/admin/menu/[id]/items` | Add item |
| `PUT /api/v1/admin/menu/[id]/items` | Update items |
| `PUT /api/v1/admin/menu/[id]/items/order` | Reorder items |
| `PUT/DELETE /api/v1/admin/menu/[id]/items/[itemId]` | Update / delete one item |
| `GET /api/v1/admin/menu/[id]/items/[itemId]/history` | Item change history |
| `GET /api/v1/admin/menu/[id]/history` | Menu change history |
| `GET /api/v1/public/menus/[position]` | Public menu by `position` (no auth) |

`MenuItem.type` is `url | post | item | category | tag | page`;
`permission.type` is `public | auth | guest` (visibility, not RBAC).

---

## 10. Notifications

| Endpoint | Purpose |
|----------|---------|
| `GET/POST/DELETE /api/v1/admin/notifications` | List / broadcast / bulk delete |
| `GET /api/v1/admin/notifications/stats` | Unread stats |
| `GET/DELETE /api/v1/admin/notifications/[id]` | Read / delete one |
| `GET /api/v1/notify` | Current user inbox (`limit`, `cursor`, `unreadOnly`, `type`, `priority`, `q`) |
| `POST /api/v1/notify/read-all` | Mark all read |
| `PATCH /api/v1/notify/[id]/read` | Mark one read |
| `DELETE /api/v1/notify` | Bulk delete own notifications (`{ ids }`) |
| `POST /api/v1/notify/subscribe` / `unsubscribe` | Push subscription |

Server-side producers (`notificationService.sendToAdmins`, `sendToCustomer`)
are triggered by inventory, order and other domain events — see
[INVENTORY_MODULE.md](INVENTORY_MODULE.md) and [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md).

---

## 11. Data flows

### Login

```
POST /api/auth/login {usernameOrEmail, password, deviceId}
        │
        ▼
user lookup (isActive) ── bcrypt compare ──► 401 on failure
        │
        ▼
UserSession upsert (per deviceId, 7d) ── sign access (jwt_expire) + refresh (jwt_refresh_expire)
        │
        ▼
200 { user, accessToken } + cookies auth_refresh_token / auth_logged_in
```

### Authenticated request

```
Request ──► 1.auth middleware
              │ token from Bearer / auth_token cookie
              │ verify JWT (401 invalid_access_token)
              │ session active? (60s cache) ──► 401 invalid_session
              │ user active? ──► 403 account_locked
              │ permissions = flatten(role.allowedRoutes.permissions)
              ▼
        /api/v1/admin/* & !root ── hasPermission(path, method, perms) ──► 403 access_denied
        /api/v1/root/*         ── isRoot? ──► 403 root_access_required
              │
              ▼
        event.context.user = { userId, permissions, allowedRouteIds, isRoot, … }
              │
              ▼
        route handler
```

---

## 12. Common tasks

**Add a protected admin endpoint**

1. Create the file: `server/api/v1/admin/<module>/<path>/<name>.<verb>.ts`
   → URL `/api/v1/admin/<module>/<path>/<name>` (trailing `/index` stripped).
2. Add `"VERB:/api/v1/admin/<module>/<path>/<name>"` to `permissions[]` of the
   matching node in `server/data/system-routes/<module>.json`.
3. Grant that route (or its parent) to the roles that need it — either re-run the
   seed or assign the route id via `PUT /api/v1/admin/system/roles/[roleId]`.
4. Non-root callers are then blocked by the middleware unless granted.

**Grant a role access to an area**

```json
PUT /api/v1/admin/system/roles/[roleId]
{ "allowedRoutes": ["<routeId1>", "<routeId2>"] }
```

The handler `$set`s the body (history/_id/createdAt/updatedAt are stripped) and
clears the auth RAM cache so the new permissions apply immediately.

**Change a config value**

```json
POST /api/v1/admin/system/config
{ "key": "site_name", "value": "New name" }
```

**Create an admin user** — see §3.2; give the user a role that already carries the
needed routes.

---

## 13. Best practices & gotchas

- Never rely on client-side `hasPermission()` for security — it only shapes the UI.
- Permission strings must match the real URL: `POST:/api/v1/admin/system/roles/list`
  is a different grant from `/api/v1/admin/system/roles`.
- A bare path grant (`/api/v1/admin/products`) allows **all methods** on that path
  and every sub-path — use `METHOD:` prefixes for write endpoints.
- Role/route edits do not require a restart: permissions are re-read per request,
  route tree changes reload the RAM cache on write.
- `/api/v1/root/*` is reserved for `isRoot` accounts (double-checked in
  `authService.ensureRoot`).
- Changing `jwt_expire` / `jwt_refresh_expire` affects newly issued tokens only.
- Sessions can be revoked per device (`/api/auth/profile/sessions`,
  `/api/v1/admin/system/users/[id]/sessions`); revocation is detected within 60 s.

---

## 14. Related documentation

- [../API_REFERENCE.md](../API_REFERENCE.md) — full endpoint list (regenerated 2026-09-27)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — layering and request pipeline
- [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md) — token/session lifecycle details
- [../QUICK_REFERENCE.md](../QUICK_REFERENCE.md) — endpoint cheat sheet
- [../ENVIRONMENT.md](../ENVIRONMENT.md) — secrets (`JWT_SECRET`, `JWT_REFRESH_SECRET`, `TURNSTILE_SECRET_KEY`, …)
- [CATALOG_MODULE.md](CATALOG_MODULE.md), [COMMERCE_MODULE.md](COMMERCE_MODULE.md),
  [INVENTORY_MODULE.md](INVENTORY_MODULE.md), [CONTENT_MODULE.md](CONTENT_MODULE.md),
  [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md), [POS_GUIDE.md](POS_GUIDE.md)

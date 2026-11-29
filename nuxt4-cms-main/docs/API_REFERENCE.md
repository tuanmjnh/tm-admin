# API Reference

> Last verified against code: 2026-10-19

All endpoints are defined as file-based server routes under `server/api/**` and are served under the `/api` prefix. Dev base URL: `http://localhost:3000` (example: `http://localhost:3000/api/auth/login`).

Conventions used in this document:

- **364 handler files total**: 24 under `/api/auth/*`, 340 under `/api/v1/*` (admin 303, customer 17, public 8, notify 6, root 4, supplier 2). The directory `server/api/v1/system/` exists but contains no handlers.
- Route path = file path minus `server/api` minus `.ts`; a trailing `/index` never appears in the URL - `foo/index.get.ts` is `GET /api/foo` and `foo/[id]/index.put.ts` is `PUT /api/foo/[id]` (this matches Nitro's route scanner, which strips `/index`). HTTP method comes from the file extension (`.get` / `.post` / `.put` / `.patch` / `.delete`).
- Path parameters keep Nuxt's bracket notation: `[id]` is requested as the concrete segment (e.g. `/api/v1/admin/attributes/64f...`), `[...slug]` is a catch-all.
- Unless stated otherwise, request/response bodies shown were read directly from the handler source. Tables where the Notes column is a terse action ("List", "Create", ...) are derived from the handler filename only — see the handler file for exact payloads.

Related documentation: [INDEX.md](INDEX.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

Contents:

1. [Authentication](#authentication)
2. [Admin API](#admin)
3. [System API](#system)
4. [Root API](#root)
5. [Customer API](#customer)
6. [Supplier API](#supplier)
7. [Public API](#public)
8. [Notifications API](#notify)
9. [Errors, status codes & permission checks](#errors)

<a id="authentication"></a>
## 1. Authentication - /api/auth (24 routes)

Gated by `server/middleware/1.auth.ts`; handlers in `server/api/auth/`. Session/token internals: [AUTH_SESSIONS.md](AUTH_SESSIONS.md), [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md).

### 1.1 Access control contract

- **Gate coverage** - the middleware only runs for paths starting with `/api/auth`, `/api/v1/admin`, `/api/v1/root`, `/api/v1/customer`, `/api/v1/supplier` or `/api/v1/notify`. Everything else (notably `/api/v1/public/*`) passes untouched (open).
- **Skipped routes** - `/api/auth/login`, `/api/auth/register`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/totp/login`, `/api/auth/passkey/login/start`, `/api/auth/passkey/login/finish` never require a token.
- **Token extraction** - `Authorization: Bearer <accessToken>` header first; falls back to the `auth_token` cookie. The login response returns `accessToken` in the body; the SPA mirrors it into the `auth_token` cookie (client-set, 7 days, SameSite=Lax - see `app/composables/system/useAuth.ts`).
- **Session check** - the access-token JWT carries `sessionId`; the session must exist and be `isActive` (status cached in RAM for 60s), otherwise **401** `error.invalid_session`.
- **User state** - missing user **401** `error.user_not_found`; inactive account **403** `error.account_locked`.
- **Context** - handlers read `event.context.user`: JWT payload plus `permissions` (flattened, de-duplicated `role.allowedRoutes[].permissions`), `allowedRouteIds`, `isActive`, `isRoot`, `customerId`, `supplierId`, `warehouseId`, `type`.
- **No token** - admin/root/supplier routes and non-skipped `/api/auth/*` routes throw **401** `error.unauthorized`. `/api/v1/customer/*` and `/api/v1/notify/*` fall through to the handler, which returns 401 itself when it needs a user.

### 1.2 Endpoints

#### Core Authentication & Profile
| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/login` | Sign in (password auth, triggers TOTP challenge if enabled) |
| POST | `/api/auth/refresh` | Exchange `auth_refresh_token` cookie for a new access token |
| POST | `/api/auth/register` | Self-registration, creates a `customer`-type user |
| POST | `/api/auth/logout` | Revoke session and clear auth cookies (always succeeds) |
| GET | `/api/auth/me` | Current user with populated role/permissions & `totpEnabled` |
| GET | `/api/auth/routes` | Backend-driven menu/route list filtered by user permissions |
| GET | `/api/auth/profile` | Current user profile (role populated, customer/supplier links) |
| PUT | `/api/auth/profile` | Update own profile |
| PUT | `/api/auth/profile/password` | Change own password |
| POST | `/api/auth/profile/fcm-token` | Save FCM push token |
| GET | `/api/auth/profile/sessions` | List own sessions (`items`, `currentSessionId`) |
| PATCH | `/api/auth/profile/sessions` | Revoke all other sessions, then client logs out |
| PATCH | `/api/auth/profile/sessions/[id]` | Revoke one session |
| DELETE | `/api/auth/profile/sessions/[id]` | Delete one session |

#### Two-Factor Authentication (TOTP / Authenticator)
| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/totp/setup` | Generate TOTP secret and QR code (auth required) |
| POST | `/api/auth/totp/verify` | Verify initial 6-digit OTP code, enable 2FA and get recovery codes |
| POST | `/api/auth/totp/disable` | Disable 2FA with current OTP or recovery code |
| POST | `/api/auth/totp/login` | Complete login challenge using OTP or recovery code (public) |

#### Passkeys (WebAuthn / FIDO2)
| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/passkey/register/start` | Generate WebAuthn registration options & challenge (auth required) |
| POST | `/api/auth/passkey/register/finish` | Verify device attestation & save passkey credential (auth required) |
| POST | `/api/auth/passkey/login/start` | Generate WebAuthn authentication options & challenge (public) |
| POST | `/api/auth/passkey/login/finish` | Verify device assertion & issue user session (public) |
| GET | `/api/auth/passkey/list` | List registered passkeys for current user (auth required) |
| DELETE | `/api/auth/passkey/delete` | Remove a registered passkey by credentialId (auth required) |

### 1.3 POST /api/auth/login

Request body (Zod-validated):

```json
{
  "usernameOrEmail": "admin",
  "password": "<password, min 6 chars>",
  "deviceType": "web",
  "deviceId": "7f3e...-uuid"
}
```

- `usernameOrEmail`: required, non-empty.
- `password`: required, min 6 chars.
- `deviceId`: required, non-empty (the SPA stores it in a `deviceId` cookie).
- `deviceType`: optional enum `pc | mobile | tablet | web`, defaults to `web`.

Response `200` (Normal flow):

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "...", "email": "...", "username": "...", "name": "...",
      "profile": {}, "role": "<roleId>", "roles": ["<roleId>"],
      "avatar": null, "type": "...", "customerId": null,
      "supplierId": null, "warehouseId": null, "isRoot": false,
      "totpEnabled": false
    },
    "accessToken": "<JWT>"
  }
}
```

Response `200` (When TOTP 2FA is enabled on user account):

```json
{
  "success": true,
  "data": {
    "totpRequired": true,
    "pendingTotpToken": "<JWT, 5 min TTL>",
    "user": {
      "id": "...", "email": "...", "username": "...", "name": "..."
    }
  }
}
```

Cookies set: `auth_refresh_token` (HttpOnly, SameSite=Lax, Secure in production, 7 days) and `auth_logged_in=true` (JS-readable hint used to decide whether to attempt a refresh). The access token itself is **not** set as an HttpOnly cookie by the server - the client copies it into `auth_token`.

Errors: **400** `error.validation` (Zod failure, `data` = Zod issues), **500** `error.server_error`; login failures from the service surface with their own status/statusMessage.

### 1.4 POST /api/auth/refresh

- No body; reads the HttpOnly `auth_refresh_token` cookie. Missing cookie -> **401** `error.token_required`.
- Response `200`: `{ "success": true, "data": { "accessToken": "<JWT>" } }` - the client stores the new token in `auth_token`. The refresh cookie is managed by the service (rotation) during refresh.
- On `GET /api/auth/me` returning 401, the SPA calls this endpoint once (single-flight promise) and retries before logging out.

### 1.5 POST /api/auth/register

- Not gated by middleware (skipped like login). Body (Zod): `email` (valid), `username` (min 3, `a-zA-Z0-9_-`), `password` (min 6), `name` (min 2), optional `role` (role code, resolved case-insensitively; falls back to the role coded `CUSTOMER`, then the default role). The service always creates a user with `type: "customer"`.
- Response `200`: `{ "success": true, "data": { "user": { "id", "email", "username", "profile", "roleId" } } }`.
- Errors: **400** `error.validation`, **500** `error.server_error` / `error.invalid_role`.

### 1.6 POST /api/auth/logout

- Revokes the session referenced by the `auth_refresh_token` cookie, then deletes `auth_refresh_token`, `auth_token` and `auth_logged_in`. Errors are swallowed: always returns `{ "success": true, "message": "Logout successfully" }`.

### 1.7 GET /api/auth/me

- Requires `event.context.user` (**401** `error.unauthorized`); user must exist and be active (**404** `error.user_not_found`).
- Response `200` data: `id`, `email`, `username`, `type`, `isRoot`, `role` (role doc with `allowedRoutes.permissions` populated), `roles` (array, compatibility), `totpEnabled`, `lastLoginAt`, `lastLoginIp`, `profile`, `customer`, `supplier`, `warehouseId`. Password is excluded.

### 1.8 GET /api/auth/routes

- Returns `{ success, data: [...] }` - the backend route/menu catalogue (`SystemRoute`) filtered in RAM by the caller's `permissions` / `allowedRouteIds` via `routeService`. If the cache is empty but the collection is not, it reloads once and retries.
- **401** `error.unauthorized` when called without auth context.

### 1.9 Profile & password

- `GET /api/auth/profile` - like `/me` but additionally populates `customerId` with `customerSegment`; **404** `error.not_found` when inactive.
- `PUT /api/auth/profile` - body is the profile payload handled by `userService.updateUser` (the SPA sends profile + avatar/bank-account image fields).
- `PUT /api/auth/profile/password` - body `{ "currentPassword": "...", "newPassword": "..." }`; **400** `error.validation` when either is missing, **400** `error.invalid_current_password` from the service on mismatch; returns `{ success, message }`.
- `POST /api/auth/profile/fcm-token` - body carries the push token/endpoint; **401** when unauthenticated.

### 1.10 Sessions

- `GET /api/auth/profile/sessions?limit&cursor&status` - returns `{ success, data: { items, currentSessionId } }`; every item carries `isCurrent`.
- `PATCH /api/auth/profile/sessions` - revokes all **other** sessions of the user (the current one is kept: `revokeAllOtherSessions(userId, sessionId)`); the client then logs out anyway (see `useAuth.revokeAllSessions`).
- `PATCH /api/auth/profile/sessions/[id]` - revoke (deactivate) one session; if it is the current session the client logs out.
- `DELETE /api/auth/profile/sessions/[id]` - delete one session document; same current-session handling.
- All session endpoints: **401** `error.unauthorized` without auth context, **500** `error.server_error` on failure.

### 1.11 Two-Factor Authentication (TOTP) Endpoints

- **`POST /api/auth/totp/setup`**:
  - Gated (auth required). Generates a fresh 20-byte secret and encrypts it with AES-256-GCM in `User.totpSecret`.
  - Response `200`: `{ "success": true, "data": { "secret": "<base32>", "qrCode": "data:image/png;base64,..." } }`.
- **`POST /api/auth/totp/verify`**:
  - Gated (auth required). Body: `{ "code": "123456" }`.
  - Generates 10 one-time recovery codes (`XXXXX-XXXXX`), stores their SHA-256 hashes, sets `totpEnabled: true`.
  - Response `200`: `{ "success": true, "data": { "recoveryCodes": ["...", "..."] } }`.
- **`POST /api/auth/totp/disable`**:
  - Gated (auth required). Body: `{ "code": "<6-digit-otp or recovery-code>" }`.
  - Resets `totpEnabled: false`, wipes `totpSecret` and `recoveryCodes`.
  - Response `200`: `{ "success": true, "message": "2FA disabled successfully" }`.
- **`POST /api/auth/totp/login`**:
  - Public. Body: `{ "pendingTotpToken": "<JWT>", "code": "<6-digit-otp or recovery-code>", "deviceId": "...", "deviceType": "web" }`.
  - Verifies token challenge, validates code, issues session, sets auth cookies.
  - Response `200`: `{ "success": true, "data": { "user": { ... }, "accessToken": "<JWT>" } }`.

### 1.12 Passkey (WebAuthn) Endpoints

- **`POST /api/auth/passkey/register/start`**:
  - Gated (auth required). Body: `{ "deviceName": "MacBook TouchID" }`.
  - Response `200`: WebAuthn registration options (`challenge`, `rp`, `user`, `pubKeyCredParams`, `timeout`, `attestation`).
- **`POST /api/auth/passkey/register/finish`**:
  - Gated (auth required). Body: `{ "response": <RegistrationResponseJSON>, "deviceName": "..." }`.
  - Verifies attestation and saves credential in `WebAuthnCredential` collection.
  - Response `200`: `{ "success": true, "message": "Passkey registered successfully" }`.
- **`POST /api/auth/passkey/login/start`**:
  - Public. Response `200`: WebAuthn authentication options with challenge.
- **`POST /api/auth/passkey/login/finish`**:
  - Public. Body: `{ "response": <AuthenticationResponseJSON>, "deviceId": "...", "deviceType": "web" }`.
  - Verifies assertion and counter, looks up credential user, issues session, sets auth cookies.
  - Response `200`: `{ "success": true, "data": { "user": { ... }, "accessToken": "<JWT>" } }`.
- **`GET /api/auth/passkey/list`**:
  - Gated (auth required). Returns list of user's registered passkeys: `[ { id, credentialId, deviceName, createdAt, lastUsedAt } ]`.
- **`DELETE /api/auth/passkey/delete`**:
  - Gated (auth required). Body: `{ "credentialId": "..." }`. Deletes credential record.

### 1.13 Permission strings

Permissions are plain strings on `role.allowedRoutes[].permissions`, matched by `authService.hasPermission(path, method, permissions)` - format `METHOD:/path` (e.g. `GET:/api/v1/admin/products/items`). Details in [section 9.3](#errors).

<a id="admin"></a>
## 2. Admin API - /api/v1/admin (247 routes)

Admin console endpoints. Requires a valid token; non-root callers additionally need a matching `METHOD:/path` permission for every request (403 `error.access_denied` otherwise). Root users bypass the permission check.

#### 2.1 attributes (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/attributes/[id]/history` | Change history |
| DELETE | `/api/v1/admin/attributes/[id]` | Delete by ID |
| GET | `/api/v1/admin/attributes/[id]` | Get by ID |
| PUT | `/api/v1/admin/attributes/[id]` | Update by ID |
| POST | `/api/v1/admin/attributes/check` | Uniqueness check |
| DELETE | `/api/v1/admin/attributes` | Delete (by ids) |
| PATCH | `/api/v1/admin/attributes` | Update (partial, by ids) |
| POST | `/api/v1/admin/attributes` | Create |
| POST | `/api/v1/admin/attributes/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/attributes/sort` | Update sort order |

#### 2.2 commerce / customers (8)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/commerce/customers/[id]/history` | Change history |
| GET | `/api/v1/admin/commerce/customers/[id]` | Get by ID |
| PUT | `/api/v1/admin/commerce/customers/[id]` | Update by ID |
| DELETE | `/api/v1/admin/commerce/customers` | Delete (by ids) |
| GET | `/api/v1/admin/commerce/customers` | List |
| PATCH | `/api/v1/admin/commerce/customers` | Update (partial, by ids) |
| POST | `/api/v1/admin/commerce/customers` | Create |
| POST | `/api/v1/admin/commerce/customers/list` | List (filtered, paginated) |

#### 2.3 commerce / orders (12)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/admin/commerce/orders/[id]/cancel` | Cancel order |
| POST | `/api/v1/admin/commerce/orders/[id]/confirm` | Confirm order |
| GET | `/api/v1/admin/commerce/orders/[id]/history` | Change history |
| GET | `/api/v1/admin/commerce/orders/[id]` | Get by ID |
| PUT | `/api/v1/admin/commerce/orders/[id]` | Update by ID |
| GET | `/api/v1/admin/commerce/orders/[id]/payments` | List order payments |
| POST | `/api/v1/admin/commerce/orders/[id]/ship` | Ship order |
| PATCH | `/api/v1/admin/commerce/orders/[id]/update-status` | Update order status |
| GET | `/api/v1/admin/commerce/orders` | List |
| POST | `/api/v1/admin/commerce/orders` | Create |
| POST | `/api/v1/admin/commerce/orders/list` | List (filtered, paginated) |
| POST | `/api/v1/admin/commerce/orders/return` | Process order return / refund |

#### 2.4 commerce / quotations (8)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/commerce/quotations/[id]/history` | Change history |
| POST | `/api/v1/admin/commerce/quotations/[id]/convert` | Convert confirmed quotation to order |
| GET | `/api/v1/admin/commerce/quotations/[id]` | Get quotation detail (includes import prices & margin) |
| PUT | `/api/v1/admin/commerce/quotations/[id]` | Update quotation / action (send_quote, confirm, reject, cancel) |
| GET | `/api/v1/admin/commerce/quotations` | List quotations (cursor paginated) |
| POST | `/api/v1/admin/commerce/quotations` | Create quotation (draft / quoted) |
| POST | `/api/v1/admin/commerce/quotations/list` | List quotations (filtered, paginated) |
| POST | `/api/v1/admin/commerce/quotations/product-search` | Advanced product search with inventory & supplier prices |

#### 2.5 commerce / pos (2)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/admin/commerce/pos/checkout` | POS checkout (create order) |
| POST | `/api/v1/admin/commerce/pos/search` | POS product search |

#### 2.5 commerce / segments (9)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/commerce/segments/[id]/history` | Change history |
| DELETE | `/api/v1/admin/commerce/segments/[id]` | Delete by ID |
| PUT | `/api/v1/admin/commerce/segments/[id]` | Update by ID |
| DELETE | `/api/v1/admin/commerce/segments` | Delete (by ids) |
| GET | `/api/v1/admin/commerce/segments` | List |
| PATCH | `/api/v1/admin/commerce/segments` | Update (partial, by ids) |
| POST | `/api/v1/admin/commerce/segments` | Create |
| POST | `/api/v1/admin/commerce/segments/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/commerce/segments/sort` | Update sort order |

#### 2.6 content / categories (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/content/categories/[id]/history` | Change history |
| DELETE | `/api/v1/admin/content/categories/[id]` | Delete by ID |
| PUT | `/api/v1/admin/content/categories/[id]` | Update by ID |
| POST | `/api/v1/admin/content/categories/check` | Uniqueness check |
| DELETE | `/api/v1/admin/content/categories` | Delete (by ids) |
| GET | `/api/v1/admin/content/categories` | List |
| PATCH | `/api/v1/admin/content/categories` | Update (partial, by ids) |
| POST | `/api/v1/admin/content/categories` | Create |
| POST | `/api/v1/admin/content/categories/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/content/categories/order` | Update display order |

#### 2.7 content / pages (11)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/content/pages/[id]/history` | Change history |
| DELETE | `/api/v1/admin/content/pages/[id]` | Delete by ID |
| GET | `/api/v1/admin/content/pages/[id]` | Get by ID |
| PUT | `/api/v1/admin/content/pages/[id]` | Update by ID |
| POST | `/api/v1/admin/content/pages/check` | Uniqueness check |
| DELETE | `/api/v1/admin/content/pages` | Delete (by ids) |
| GET | `/api/v1/admin/content/pages` | List |
| PATCH | `/api/v1/admin/content/pages` | Update (partial, by ids) |
| POST | `/api/v1/admin/content/pages` | Create |
| POST | `/api/v1/admin/content/pages/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/content/pages/order` | Update display order |

#### 2.8 content / posts (11)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/content/posts/[id]/history` | Change history |
| DELETE | `/api/v1/admin/content/posts/[id]` | Delete by ID |
| GET | `/api/v1/admin/content/posts/[id]` | Get by ID |
| PUT | `/api/v1/admin/content/posts/[id]` | Update by ID |
| POST | `/api/v1/admin/content/posts/check` | Uniqueness check |
| DELETE | `/api/v1/admin/content/posts` | Delete (by ids) |
| GET | `/api/v1/admin/content/posts` | List |
| PATCH | `/api/v1/admin/content/posts` | Update (partial, by ids) |
| POST | `/api/v1/admin/content/posts` | Create |
| POST | `/api/v1/admin/content/posts/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/content/posts/order` | Update display order |

#### 2.9 dashboard (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/dashboard` | Admin dashboard KPIs (query: period, startDate, endDate) |

#### 2.10 finance / payments (2)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/finance/payments` | List payments |
| POST | `/api/v1/admin/finance/payments/webhook` | Payment gateway webhook receiver |

#### 2.11 finance / reports (11)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/finance/reports/categories` | Report: sales by category |
| GET | `/api/v1/admin/finance/reports/debt-details` | Report: debt details |
| GET | `/api/v1/admin/finance/reports` | Report overview |
| GET | `/api/v1/admin/finance/reports/inventory-value` | Report: inventory value |
| GET | `/api/v1/admin/finance/reports/inventory` | Report: stock inventory |
| GET | `/api/v1/admin/finance/reports/partner-transactions` | Report: partner transactions |
| GET | `/api/v1/admin/finance/reports/pnl` | Report: profit & loss |
| GET | `/api/v1/admin/finance/reports/revenue-chart` | Report: revenue chart |
| GET | `/api/v1/admin/finance/reports/stats` | Report: statistics |
| GET | `/api/v1/admin/finance/reports/top-debtors` | Report: top debtors |
| GET | `/api/v1/admin/finance/reports/top-products` | Report: top products |

#### 2.12 finance / transactions (2)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/finance/transactions` | List financial transactions |
| POST | `/api/v1/admin/finance/transactions` | Create financial transaction |

#### 2.13 hr / attendance (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/hr/attendance` | List attendance records |

#### 2.14 hr / payroll (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/hr/payroll` | List payroll records |

#### 2.15 hr / salary (3)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/hr/salary/[id]/history` | Change history |
| GET | `/api/v1/admin/hr/salary` | List salary records |
| POST | `/api/v1/admin/hr/salary` | Create salary record |

#### 2.16 hr / staff (6)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/hr/staff/[id]/history` | Change history |
| PUT | `/api/v1/admin/hr/staff/[id]` | Update by ID |
| DELETE | `/api/v1/admin/hr/staff` | Delete (by ids) |
| GET | `/api/v1/admin/hr/staff` | List |
| PATCH | `/api/v1/admin/hr/staff` | Update (partial, by ids) |
| POST | `/api/v1/admin/hr/staff` | Create |

#### 2.17 inventory (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/inventory/sku` | Lookup item/variant by SKU or barcode (query: code, warehouseId) |

#### 2.18 inventory / purchase-orders (5)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/admin/inventory/purchase-orders/[id]` | Delete by ID |
| GET | `/api/v1/admin/inventory/purchase-orders/[id]` | Get by ID |
| PUT | `/api/v1/admin/inventory/purchase-orders/[id]` | Update by ID |
| GET | `/api/v1/admin/inventory/purchase-orders` | List |
| POST | `/api/v1/admin/inventory/purchase-orders` | Create |

#### 2.19 inventory / stock (4)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/inventory/stock/[id]` | Get by ID |
| GET | `/api/v1/admin/inventory/stock` | List |
| POST | `/api/v1/admin/inventory/stock` | Create |
| POST | `/api/v1/admin/inventory/stock/list` | List (filtered, paginated) |

#### 2.20 inventory / suppliers (13)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/inventory/suppliers/[id]/history` | Change history |
| DELETE | `/api/v1/admin/inventory/suppliers/[id]` | Delete by ID |
| GET | `/api/v1/admin/inventory/suppliers/[id]` | Get by ID |
| PUT | `/api/v1/admin/inventory/suppliers/[id]` | Update by ID |
| GET | `/api/v1/admin/inventory/suppliers/[id]/items` | List supplier items |
| PATCH | `/api/v1/admin/inventory/suppliers/[id]/items` | Update supplier items |
| POST | `/api/v1/admin/inventory/suppliers/check` | Uniqueness check |
| DELETE | `/api/v1/admin/inventory/suppliers` | Delete (by ids) |
| GET | `/api/v1/admin/inventory/suppliers` | List |
| PATCH | `/api/v1/admin/inventory/suppliers` | Update (partial, by ids) |
| POST | `/api/v1/admin/inventory/suppliers` | Create |
| POST | `/api/v1/admin/inventory/suppliers/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/inventory/suppliers/sort` | Update sort order |

#### 2.21 inventory / transactions (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/inventory/transactions` | List |

#### 2.22 inventory / warehouses (13)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/inventory/warehouses/[id]/history` | Change history |
| DELETE | `/api/v1/admin/inventory/warehouses/[id]` | Delete by ID |
| GET | `/api/v1/admin/inventory/warehouses/[id]` | Get by ID |
| PUT | `/api/v1/admin/inventory/warehouses/[id]` | Update by ID |
| GET | `/api/v1/admin/inventory/warehouses/[id]/staff` | List warehouse staff |
| PUT | `/api/v1/admin/inventory/warehouses/[id]/staff` | Assign warehouse staff |
| POST | `/api/v1/admin/inventory/warehouses/check` | Uniqueness check |
| DELETE | `/api/v1/admin/inventory/warehouses` | Delete (by ids) |
| GET | `/api/v1/admin/inventory/warehouses` | List |
| PATCH | `/api/v1/admin/inventory/warehouses` | Update (partial, by ids) |
| POST | `/api/v1/admin/inventory/warehouses` | Create |
| POST | `/api/v1/admin/inventory/warehouses/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/inventory/warehouses/sort` | Update sort order |

#### 2.23 keywords (8)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/keywords/[id]/history` | Change history |
| DELETE | `/api/v1/admin/keywords/[id]` | Delete by ID |
| PUT | `/api/v1/admin/keywords/[id]` | Update by ID |
| DELETE | `/api/v1/admin/keywords` | Delete (by ids) |
| GET | `/api/v1/admin/keywords` | List |
| PATCH | `/api/v1/admin/keywords` | Update (partial, by ids) |
| POST | `/api/v1/admin/keywords` | Create |
| POST | `/api/v1/admin/keywords/list` | List (filtered, paginated) |

#### 2.24 media (2)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/media/config` | Media configuration |
| POST | `/api/v1/admin/media/items` | List media files (folder/type/search/limit/cursor) |

#### 2.25 media / cloudinary (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/media/cloudinary/signature` | Cloudinary upload signature |

#### 2.26 media / cloudinary / files (3)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/admin/media/cloudinary/files/[id]` | Delete Cloudinary file |
| GET | `/api/v1/admin/media/cloudinary/files` | List Cloudinary files |
| PUT | `/api/v1/admin/media/cloudinary/files/rename` | Rename Cloudinary file |

#### 2.27 media / cloudinary / folders (3)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/admin/media/cloudinary/folders/[folder]` | Delete Cloudinary folder |
| GET | `/api/v1/admin/media/cloudinary/folders` | List Cloudinary folders |
| POST | `/api/v1/admin/media/cloudinary/folders` | Create Cloudinary folder |

#### 2.28 menu (11)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/menu/[id]/history` | Change history |
| DELETE | `/api/v1/admin/menu/[id]` | Delete by ID |
| GET | `/api/v1/admin/menu/[id]` | Get by ID |
| PUT | `/api/v1/admin/menu/[id]` | Update by ID |
| PATCH | `/api/v1/admin/menu/[id]/settings` | Update menu settings |
| DELETE | `/api/v1/admin/menu` | Delete (by ids) |
| GET | `/api/v1/admin/menu` | List |
| PATCH | `/api/v1/admin/menu` | Update (partial, by ids) |
| POST | `/api/v1/admin/menu` | Create |
| POST | `/api/v1/admin/menu/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/menu/sort` | Update sort order |

#### 2.29 menu / items (6)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/menu/[id]/items/[itemId]/history` | Change history |
| DELETE | `/api/v1/admin/menu/[id]/items/[itemId]` | Delete by ID |
| PUT | `/api/v1/admin/menu/[id]/items/[itemId]` | Update by ID |
| POST | `/api/v1/admin/menu/[id]/items` | Create |
| PUT | `/api/v1/admin/menu/[id]/items` | Update (full) |
| PUT | `/api/v1/admin/menu/[id]/items/order` | Update display order |

#### 2.30 notifications (6)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/admin/notifications/[id]` | Delete by ID |
| GET | `/api/v1/admin/notifications/[id]` | Get by ID |
| DELETE | `/api/v1/admin/notifications` | Delete notifications (by ids) |
| GET | `/api/v1/admin/notifications` | List notifications |
| POST | `/api/v1/admin/notifications` | Create / broadcast notification |
| GET | `/api/v1/admin/notifications/stats` | Statistics summary |

#### 2.31 products / categories (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/products/categories/[id]/history` | Change history |
| DELETE | `/api/v1/admin/products/categories/[id]` | Delete by ID |
| PUT | `/api/v1/admin/products/categories/[id]` | Update by ID |
| POST | `/api/v1/admin/products/categories/check` | Uniqueness check |
| DELETE | `/api/v1/admin/products/categories` | Delete (by ids) |
| GET | `/api/v1/admin/products/categories` | List |
| PATCH | `/api/v1/admin/products/categories` | Update (partial, by ids) |
| POST | `/api/v1/admin/products/categories` | Create |
| POST | `/api/v1/admin/products/categories/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/products/categories/order` | Update display order |

#### 2.32 products / items (16)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/products/items/[id]/history` | Change history |
| DELETE | `/api/v1/admin/products/items/[id]` | Delete by ID |
| GET | `/api/v1/admin/products/items/[id]` | Get by ID |
| PUT | `/api/v1/admin/products/items/[id]` | Update by ID |
| GET | `/api/v1/admin/products/items/[id]/serials` | List item serials |
| GET | `/api/v1/admin/products/items/[id]/suggestion` | Item suggestions |
| GET | `/api/v1/admin/products/items/[id]/supplier-comparison` | Supplier price comparison |
| POST | `/api/v1/admin/products/items/[id]/supplier-price` | Set supplier price for item |
| GET | `/api/v1/admin/products/items/[id]/suppliers` | List item suppliers |
| POST | `/api/v1/admin/products/items/[id]/variants` | Create item variant |
| POST | `/api/v1/admin/products/items/check` | Uniqueness check |
| DELETE | `/api/v1/admin/products/items` | Delete (by ids) |
| GET | `/api/v1/admin/products/items` | List |
| PATCH | `/api/v1/admin/products/items` | Update (partial, by ids) |
| POST | `/api/v1/admin/products/items` | Create |
| POST | `/api/v1/admin/products/items/list` | List (filtered, paginated) |

#### 2.33 products / items / variants (1)

| Method | Path | Notes |
|---|---|---|
| PUT | `/api/v1/admin/products/items/[id]/variants/[variantId]` | Update item variant |

#### 2.34 products / options (7)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/products/options/[id]/history` | Change history |
| GET | `/api/v1/admin/products/options/[id]` | Get by ID |
| PUT | `/api/v1/admin/products/options/[id]` | Update by ID |
| DELETE | `/api/v1/admin/products/options` | Delete (by ids) |
| PATCH | `/api/v1/admin/products/options` | Update (partial, by ids) |
| POST | `/api/v1/admin/products/options` | Create |
| POST | `/api/v1/admin/products/options/list` | List (filtered, paginated) |

#### 2.35 products / pricing (2)

| Method | Path | Notes |
|---|---|---|
| PATCH | `/api/v1/admin/products/pricing` | Update pricing rules |
| POST | `/api/v1/admin/products/pricing` | Create pricing rule |

#### 2.36 settings / company (3)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/settings/company/[id]/history` | Change history |
| GET | `/api/v1/admin/settings/company` | Get company settings |
| POST | `/api/v1/admin/settings/company` | Save company settings |

#### 2.37 settings / connect (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/settings/connect/[id]/auth` | Start OAuth authorization |
| GET | `/api/v1/admin/settings/connect/[id]/callback` | OAuth callback handler |
| GET | `/api/v1/admin/settings/connect/[id]/history` | Change history |
| DELETE | `/api/v1/admin/settings/connect/[id]` | Delete by ID |
| PUT | `/api/v1/admin/settings/connect/[id]` | Update by ID |
| GET | `/api/v1/admin/settings/connect/[id]/token` | Get connection access token |
| POST | `/api/v1/admin/settings/connect/disconnect` | Disconnect integration |
| GET | `/api/v1/admin/settings/connect` | List integrations |
| POST | `/api/v1/admin/settings/connect` | Create integration connection |
| PUT | `/api/v1/admin/settings/connect/status` | Update connection status |

#### 2.38 settings / mail (4)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/admin/settings/mail/[id]` | Delete mail account |
| GET | `/api/v1/admin/settings/mail/[id]` | Get mail account |
| GET | `/api/v1/admin/settings/mail` | List mail accounts |
| POST | `/api/v1/admin/settings/mail/send` | Send email |

#### 2.39 settings / shipping (5)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/settings/shipping` | List configured carriers & connection status |
| POST | `/api/v1/admin/settings/shipping` | Connect & verify carrier credentials |
| PUT | `/api/v1/admin/settings/shipping/status` | Toggle carrier active or default status |
| POST | `/api/v1/admin/settings/shipping/disconnect` | Disconnect carrier integration |
| PUT | `/api/v1/admin/settings/shipping/[code]` | Update warehouse mappings & carrier settings |

#### 2.40 shipping / shipments (4)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/admin/shipping/rates` | Calculate shipping fee across active carriers |
| GET | `/api/v1/admin/shipping/shipments` | List shipments (filter by carrier, status, order) |
| GET | `/api/v1/admin/shipping/shipments/[id]/track` | Get & sync tracking details from carrier |
| POST | `/api/v1/admin/shipping/shipments/[id]/cancel` | Cancel carrier shipment |

<a id="system"></a>
## 3. System API - /api/v1/admin/system (56 routes)

System administration (users, roles, system routes, config, system data, import/export). These files live under `server/api/v1/admin/system/` - note `server/api/v1/system/` itself is an empty directory. RBAC applies as in the Admin section. See [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md).

#### 3.1 config (6)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/system/config/[id]/history` | Change history |
| GET | `/api/v1/admin/system/config/[key]` | Get config by key |
| GET | `/api/v1/admin/system/config/defaults` | Default config values |
| GET | `/api/v1/admin/system/config` | List |
| POST | `/api/v1/admin/system/config` | Create |
| POST | `/api/v1/admin/system/config/list` | List (filtered, paginated) |

#### 3.2 data (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/system/data/[id]/history` | Change history |
| DELETE | `/api/v1/admin/system/data/[id]` | Delete by ID |
| GET | `/api/v1/admin/system/data/[id]` | Get by ID |
| PUT | `/api/v1/admin/system/data/[id]` | Update by ID |
| DELETE | `/api/v1/admin/system/data` | Delete (by ids) |
| GET | `/api/v1/admin/system/data` | List |
| PATCH | `/api/v1/admin/system/data` | Update (partial, by ids) |
| POST | `/api/v1/admin/system/data` | Create |
| POST | `/api/v1/admin/system/data/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/system/data/sort` | Update sort order |

#### 3.3 import (2)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/system/import` | Export sample rows for import templates (items, categories, serials, posts, pages) |
| POST | `/api/v1/admin/system/import` | Bulk import rows (body: rows, locale, target, autoFixSlug) |

#### 3.4 roles (10)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/system/roles/[id]/history` | Change history |
| DELETE | `/api/v1/admin/system/roles/[id]` | Delete by ID |
| PUT | `/api/v1/admin/system/roles/[id]` | Update by ID |
| POST | `/api/v1/admin/system/roles/check` | Uniqueness check |
| DELETE | `/api/v1/admin/system/roles` | Delete (by ids) |
| GET | `/api/v1/admin/system/roles` | List |
| PATCH | `/api/v1/admin/system/roles` | Update (partial, by ids) |
| POST | `/api/v1/admin/system/roles` | Create |
| POST | `/api/v1/admin/system/roles/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/system/roles/sort` | Update sort order |

#### 3.5 routes (9)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/system/routes/[id]/history` | Change history |
| DELETE | `/api/v1/admin/system/routes/[id]` | Delete by ID |
| PUT | `/api/v1/admin/system/routes/[id]` | Update by ID |
| DELETE | `/api/v1/admin/system/routes` | Delete (by ids) |
| GET | `/api/v1/admin/system/routes` | List |
| PATCH | `/api/v1/admin/system/routes` | Update (partial, by ids) |
| POST | `/api/v1/admin/system/routes` | Create |
| POST | `/api/v1/admin/system/routes/list` | List (filtered, paginated) |
| PUT | `/api/v1/admin/system/routes/order` | Update display order |

#### 3.6 users (19)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/admin/system/users/[id]/change-password` | Change user password |
| GET | `/api/v1/admin/system/users/[id]/history` | Change history |
| DELETE | `/api/v1/admin/system/users/[id]` | Delete by ID |
| GET | `/api/v1/admin/system/users/[id]` | Get by ID |
| PUT | `/api/v1/admin/system/users/[id]` | Update by ID |
| POST | `/api/v1/admin/system/users/[id]/reset-password` | Reset user password |
| DELETE | `/api/v1/admin/system/users/[id]/sessions` | Revoke all user sessions |
| GET | `/api/v1/admin/system/users/[id]/sessions` | List user sessions |
| PATCH | `/api/v1/admin/system/users/[id]/sessions` | Update user sessions |
| GET | `/api/v1/admin/system/users/[id]/staff-profile` | Get staff profile |
| PATCH | `/api/v1/admin/system/users/[id]/status` | Update user status |
| POST | `/api/v1/admin/system/users/authors` | User / author picker (filter: types, roles, q) |
| POST | `/api/v1/admin/system/users/check` | Uniqueness check |
| DELETE | `/api/v1/admin/system/users` | Delete (by ids) |
| GET | `/api/v1/admin/system/users` | List |
| PATCH | `/api/v1/admin/system/users` | Update (partial, by ids) |
| POST | `/api/v1/admin/system/users` | Create |
| POST | `/api/v1/admin/system/users/list` | List (filtered, paginated) |
| PATCH | `/api/v1/admin/system/users/status` | Update status |

<a id="root"></a>
## 4. Root API - /api/v1/root (4 routes)

**Root-only** endpoints: middleware returns **403** `error.root_access_required` for any non-root caller, and each handler re-checks `isRoot` (+ `userService.ensureRoot`). Dev exception: in `NODE_ENV=development`, requests to `/api/v1/root/seed/*` are auto-authenticated as a synthetic root user, so no token is needed locally.

#### 4.1 recalc (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/root/recalc` | Recalculate category/content paths & repair tags (query: module) |

#### 4.2 seed (3)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/root/seed/[module]` | Clear module data (query: reset=true/drop drops collections) |
| POST | `/api/v1/root/seed/[module]` | Seed / re-seed a module (body: { reset? }; supports group:*, all) |
| GET | `/api/v1/root/seed` | List available seed modules |

<a id="customer"></a>
## 5. Customer API - /api/v1/customer (17 routes)

Storefront endpoints for logged-in customers. The middleware lets tokenless requests through; handlers require `event.context.user` (and `customerId` for cart/checkout) and answer **401** themselves.

#### 5.1 cart (4)

| Method | Path | Notes |
|---|---|---|
| DELETE | `/api/v1/customer/cart` | Clear cart |
| GET | `/api/v1/customer/cart` | Get cart |
| POST | `/api/v1/customer/cart` | Add item to cart |
| PUT | `/api/v1/customer/cart` | Update cart quantities |

#### 5.2 checkout (1)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/customer/checkout` | Create order from cart (customerId from auth) |

#### 5.3 dashboard (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/customer/dashboard` | Customer dashboard summary |

#### 5.4 items (2)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/customer/items/[id]` | Item detail |
| GET | `/api/v1/customer/items` | List catalog items |

#### 5.5 orders (5)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/customer/orders/[id]/tracking` | Customer order shipment tracking & timeline |
| GET | `/api/v1/customer/orders/[id]` | Order detail |
| POST | `/api/v1/customer/orders/cancel` | Cancel my order |
| GET | `/api/v1/customer/orders` | List my orders |
| POST | `/api/v1/customer/orders` | Create order |

#### 5.6 quotations (4)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/customer/quotations` | List customer quotations (cost/import price sanitized) |
| POST | `/api/v1/customer/quotations` | Create quotation request (draft / submitted) |
| GET | `/api/v1/customer/quotations/[id]` | Get customer quotation detail (sanitized) |
| PUT | `/api/v1/customer/quotations/[id]` | Update draft / request revision / confirm / cancel |

<a id="supplier"></a>
## 6. Supplier API - /api/v1/supplier (2 routes)

Supplier portal endpoints. Requires a token; the caller must have `supplierId` (or be root) - **403** otherwise - plus a matching permission for non-root callers.

#### 6.1 dashboard (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/supplier/dashboard` | Supplier dashboard summary |

#### 6.2 items (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/supplier/items` | List supplier items |

<a id="public"></a>
## 7. Public API - /api/v1/public (8 routes)

**Open endpoints** - not covered by the auth middleware gate, no token required. Rate/abuse protection on checkout uses Cloudflare Turnstile CAPTCHA.

#### 7.1 commerce (1)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/public/commerce/checkout` | Guest checkout (Cloudflare Turnstile CAPTCHA; body: items, shippingAddress, paymentMethod, note, token) |

#### 7.2 company (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/company` | Public company info |

#### 7.3 data (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/data` | Public bootstrap / site data |

#### 7.4 icons (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/icons` | Icon catalog |

#### 7.5 menus (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/menus/[position]` | Menu by position |

#### 7.6 resolve (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/resolve/[...slug]` | Resolve URL slug to content/item/category/redirect (404 if none) |

#### 7.7 system (1)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/public/system/config` | Public system config |

#### 7.8 shipping (1)

| Method | Path | Notes |
|---|---|---|
| POST | `/api/v1/public/shipping/webhook/[carrier]` | Carrier webhook receiver (Viettel Post, VNPost, SPX Express) |

<a id="notify"></a>
## 8. Notifications API - /api/v1/notify (6 routes)

Per-user notifications. The gate passes requests through when no token is present; every handler then requires `event.context.user` and returns **401** `error.unauthorized` if absent. With a token, the JWT/session is fully validated.

#### 8.1 Endpoints (6)

| Method | Path | Notes |
|---|---|---|
| PATCH | `/api/v1/notify/[id]/read` | Mark notification as read |
| DELETE | `/api/v1/notify` | Delete my notifications |
| GET | `/api/v1/notify` | List my notifications (query: limit, cursor, unreadOnly, type, priority, q) |
| POST | `/api/v1/notify/read-all` | Mark all as read |
| POST | `/api/v1/notify/subscribe` | Register push subscription (endpoint / FCM token) |
| POST | `/api/v1/notify/unsubscribe` | Remove push subscription |

<a id="errors"></a>
## 9. Errors, status codes & permission checks

### 9.1 Error shape

Handlers throw h3 errors as `createError({ statusCode, message, statusMessage, data? })`. The wire payload is:

```json
{ "statusCode": 401, "statusMessage": "error.unauthorized", "message": "Authentication required" }
```

`statusMessage` is an i18n key (namespace `error.*`) that the SPA renders with `t(e.statusMessage)`; `message` is the English fallback. Successful handlers usually return `{ "success": true, "data": ... }` (some public endpoints return bare objects).

### 9.2 Status codes actually used

| Status | `statusMessage` keys seen in code | Raised when |
|---|---|---|
| 400 | `error.validation`, `error.bad_request`, `error.missing_captcha`, `error.invalid_captcha`, `error.empty_cart`, `error.invalid_current_password`, `error.invalid_role` | Zod/validation failures, malformed body, CAPTCHA problems, empty cart, insufficient stock (message only), bad import target |
| 401 | `error.unauthorized`, `error.invalid_access_token`, `error.invalid_session`, `error.access_token_expired`, `error.token_required`, `error.user_not_found` | No/invalid/expired token, revoked session, missing refresh cookie, unauthenticated caller in handler |
| 403 | `error.access_denied`, `error.root_access_required`, `error.account_locked` | RBAC permission miss on `/api/v1/admin/*` or `/api/v1/supplier/*`, non-root on `/api/v1/root/*`, inactive account |
| 404 | `error.not_found`, `error.user_not_found` | Unknown id/slug (`resolve`), missing or inactive user |
| 500 | `error.server_error` (some handlers pass the raw message as `statusMessage`) | Unhandled exception |

Notes:

- The middleware catch re-wraps failures: it keeps the original `statusMessage` when present and otherwise defaults to `error.access_token_expired`. It intentionally does **not** delete the `auth_token` cookie on 401, so the client can attempt a refresh first.
- A few handlers diverge from the convention (e.g. some return plain `message` strings, `customer/items` uses `statusMessage: "Internal Server Error"`, `finance/transactions/index.post` uses status 400 with an `error.server_error` statusMessage). The table lists the dominant keys.

### 9.3 Permission checks (`METHOD:/path`)

- **Source** - permissions come from `role.allowedRoutes[].permissions` (route documents with `permissions` string arrays). The middleware flattens and de-duplicates them into `event.context.user.permissions` and also stores `allowedRouteIds`.
- **Format** - `METHOD:/path`, e.g. `GET:/api/v1/admin/products/items`, `POST:/api/v1/admin/system/users`. If the string contains no `:`, the whole string is treated as the path and any method matches (`ALL`). The literal `*` grants everything.
- **Matching** (`authService.hasPermission`): exact path; child paths (`<perm>` matches `<perm>/...`); trailing-`*` prefix wildcards (`/api/v1/admin/*`); `/:param` segments are compiled to a regex (`/[^/]+`) so stored routes can use parameterised paths.
- **Where enforced** - `/api/v1/admin/*` for non-root users (root bypasses), and `/api/v1/supplier/*` for non-root callers (after the `supplierId` check). `/api/v1/root/*` does not use permissions - it requires `user.isRoot`. Customer and notify endpoints rely on ownership checks inside handlers instead.
- **Route catalogue** - the permission strings are administered via the System routes endpoints (`GET/POST /api/v1/admin/system/routes`, ...) and delivered to the client through `GET /api/auth/routes`. See [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md).

---

Generated from `server/api/**` (364 handler files). Cross-references: [INDEX.md](INDEX.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

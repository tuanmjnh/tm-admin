# Authentication, Sessions & RBAC

> Last verified against code: 2026-09-27

How a request becomes authenticated, how sessions are tracked/revoked, and how permissions are derived from roles. Endpoint contracts are cross-checked against [API_REFERENCE.md](API_REFERENCE.md) §1.

Related documentation: [INDEX.md](INDEX.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [API_REFERENCE.md](API_REFERENCE.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [QUICK_REFERENCE.md](QUICK_REFERENCE.md) · [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md)

Source files:

| Concern | File |
|---|---|
| Token issue/verify, permission matcher, TOTP challenges | `server/services/auth.service.ts` |
| Login / refresh / register / password / user cache / session issuing | `server/services/user.service.ts` |
| Session CRUD, revocation, status cache | `server/services/session.service.ts` |
| WebAuthn / Passkey service & challenge registry | `server/modules/webauthn/*` |
| TOTP 2FA service, secrets encryption & recovery | `server/modules/totp/*` |
| Request gate + context | `server/middleware/1.auth.ts` |
| Route/menu cache | `server/services/route.service.ts` |
| Models | `server/models/User.ts`, `UserSession.ts`, `WebAuthnCredential.ts`, `Role.ts`, `SystemRoute.ts` |
| HTTP handlers | `server/api/auth/**` (24 files) |
| Client store/actions | `app/composables/system/useAuth.ts`, `usePasskey.ts` |
| Client UI components | `app/pages/login.vue`, `SecurityPasskeys.vue`, `SecurityTwoFactor.vue` |
| Client route guard | `app/middleware/auth.global.ts` |

Contents:

1. [Endpoint map](#endpoints)
2. [Login (Password, TOTP 2FA & Passkey)](#login)
3. [Two-Factor Authentication (TOTP / Authenticator)](#totp)
4. [Passkeys (WebAuthn / FIDO2)](#passkey)
5. [Tokens & lifetimes](#tokens)
6. [Request pipeline (server middleware)](#pipeline)
7. [Refresh](#refresh) · [Logout](#logout) · [/me](#me) · [/routes](#routes)
8. [Sessions (UserSession)](#sessions)
9. [RBAC derivation](#rbac)
10. [Password management](#password)
11. [Register](#register)
12. [Client flow (`useAuth` + `usePasskey` + global middleware)](#client)
13. [Sequence diagram](#diagram)
14. [Cookies, caches & invalidation](#caches)
15. [Failure modes](#failures)
16. [Verified notes & gaps](#notes)

<a id="endpoints"></a>
## 1. Endpoint map

All 24 routes under `/api/auth` (matches [API_REFERENCE.md](API_REFERENCE.md) §1.2):

### 1.1 Core Authentication & Profile

| Method | Path | Auth | Handler | Notes |
|---|---|---|---|---|
| POST | `/api/auth/login` | skipped | `login.post.ts` | If TOTP disabled: returns `user` + `accessToken` + 2 cookies. If TOTP enabled: returns `totpRequired: true` + `pendingTotpToken`. |
| POST | `/api/auth/refresh` | skipped | `refresh.post.ts` | Reads HttpOnly `auth_refresh_token` cookie |
| POST | `/api/auth/register` | skipped | `register.post.ts` | Creates a `customer`-type user |
| POST | `/api/auth/logout` | skipped | `logout.post.ts` | Always `{ success: true }` |
| GET | `/api/auth/me` | required | `me.get.ts` | Current user, role populated, `totpEnabled` flag |
| GET | `/api/auth/routes` | required | `routes.get.ts` | Permission-filtered menu catalogue |
| GET | `/api/auth/profile` | required | `profile/index.get.ts` | Like `/me` + populated `customerId` |
| PUT | `/api/auth/profile` | required | `profile/index.put.ts` | Update own profile |
| PUT | `/api/auth/profile/password` | required | `profile/password.put.ts` | Change own password |
| POST | `/api/auth/profile/fcm-token` | required | `profile/fcm-token.post.ts` | Store push token |
| GET | `/api/auth/profile/sessions` | required | `profile/sessions/index.get.ts` | List own sessions |
| PATCH | `/api/auth/profile/sessions` | required | `profile/sessions/index.patch.ts` | Revoke all **other** sessions |
| PATCH | `/api/auth/profile/sessions/[id]` | required | `profile/sessions/[id].patch.ts` | Revoke one session |
| DELETE | `/api/auth/profile/sessions/[id]` | required | `profile/sessions/[id].delete.ts` | Calls the same revoke logic as PATCH |

### 1.2 Two-Factor Authentication (TOTP / Authenticator)

| Method | Path | Auth | Handler | Notes |
|---|---|---|---|---|
| POST | `/api/auth/totp/setup` | required | `totp/setup.post.ts` | Generates AES-256 encrypted secret + QR code Data URL |
| POST | `/api/auth/totp/verify` | required | `totp/verify.post.ts` | Verifies 6-digit code, activates 2FA, issues 10 SHA-256 hashed recovery codes |
| POST | `/api/auth/totp/disable` | required | `totp/disable.post.ts` | Disables 2FA with current OTP or unused recovery code |
| POST | `/api/auth/totp/login` | skipped | `totp/login.post.ts` | Step 2 of login: validates `pendingTotpToken` + OTP/recovery code, issues full session & cookies |

### 1.3 Passkeys (WebAuthn / FIDO2)

| Method | Path | Auth | Handler | Notes |
|---|---|---|---|---|
| POST | `/api/auth/passkey/login/start` | skipped | `passkey/login/start.post.ts` | Issues challenge options for passwordless login |
| POST | `/api/auth/passkey/login/finish` | skipped | `passkey/login/finish.post.ts` | Verifies WebAuthn assertion, issues full session & cookies |
| POST | `/api/auth/passkey/register/start` | required | `passkey/register/start.post.ts` | Initiates passkey creation options for current user |
| POST | `/api/auth/passkey/register/finish` | required | `passkey/register/finish.post.ts` | Verifies attestation and saves credential to `WebAuthnCredential` |
| GET | `/api/auth/passkey/list` | required | `passkey/list.get.ts` | Lists user's registered passkeys |
| DELETE | `/api/auth/passkey/delete` | required | `passkey/delete.delete.ts` | Deletes a registered passkey by `credentialId` |

Token acceptance order: `Authorization: Bearer <token>` header first, then the `auth_token` cookie (`1.auth.ts:33-35`).

<a id="login"></a>
## 2. Login — `POST /api/auth/login`

Request (Zod, `login.post.ts:4-16`):

```json
{
  "usernameOrEmail": "admin",
  "password": "secret123",
  "deviceId": "8f2c…uuid",
  "deviceType": "web"
}
```

- `usernameOrEmail`: required, non-empty.
- `password`: required, min 6 characters.
- **`deviceId`: required, non-empty** — the SPA generates a `crypto.randomUUID()` and stores it in a `deviceId` cookie with a 10-year max-age (`useAuth.ts:43-47`).
- `deviceType`: optional enum `pc | mobile | tablet | web`, defaults to `web`.

Server-side (`login.post.ts:18-29` → `user.service.ts:66-125`):

1. Captures `ip` (`getRequestIP(..., { xForwardedFor: true })`) and `user-agent`.
2. Finds an **active** user by lowercase email **or** username, populating `roleId.allowedRoutes.permissions` and `customerId`.
3. `user.comparePassword(password)` — bcrypt compare (`User.ts:108-110`). Failures: **401** `error.no_exist_account` / `error.invalid_credentials`.
4. Resolves the session: `UserSession.findOne({ user, deviceId })` — a returning device **reuses** its session document (`user.service.ts:86-87`); otherwise a new `ObjectId` is used.
5. Signs both JWTs with payload `{ userId, email, username, name, roles: [roleCode], deviceType, sessionId }` (`user.service.ts:89-97`).
6. Creates or updates the session (refresh token, `lastActiveAt`, `ip`, `isActive: true`, `expiresAt = now + 7 days`) and seeds `sessionStatusCache` (`user.service.ts:102-122`).

Response `200` (`login.post.ts:44-64`):

```json
{
  "success": true,
  "data": {
    "user": {
      "id": "…", "email": "…", "username": "…", "name": "…",
      "profile": {}, "role": "<roleId>", "roles": ["<roleId>"],
      "avatar": null, "type": "…", "customerId": null,
      "supplierId": null, "warehouseId": null, "isRoot": false
    },
    "accessToken": "<JWT>"
  }
}
```

Cookies set by the server (`login.post.ts:32-42`):

| Cookie | Flags | Max-Age | Purpose |
|---|---|---|---|
| `auth_refresh_token` | `httpOnly`, `sameSite=lax`, `secure` when `NODE_ENV=production` | 7 days | Opaque-ish refresh JWT, HttpOnly so JS cannot read it |
| `auth_logged_in` | not HttpOnly, `sameSite=lax`, `secure` in production | 7 days | Client hint: "attempt a refresh" (see `useAuth.ts:139-142`) |

The access token is **not** set as a cookie by the server: the SPA copies it into a client-set `auth_token` cookie (`useAuth.ts:23,61`).

<a id="totp"></a>
## 3. Two-Factor Authentication (TOTP / Authenticator)

Nuxt4 CMS provides RFC 6238 compliant Time-Based One-Time Password (TOTP) two-factor authentication compatible with Google Authenticator, Microsoft Authenticator, 1Password, Authy, etc.

### 3.1 Data Model
In `server/models/User.ts`:
- `totpSecret`: string, default `null`. The 20-byte base32 secret is encrypted at rest using AES-256-GCM (`server/modules/totp/encryption.ts`). Key is derived using scrypt from `CONFIG_ENCRYPTION_KEY` or `JWT_SECRET`.
- `totpEnabled`: boolean, default `false`. Flag indicating whether 2FA is active.
- `recoveryCodes`: string[], default `[]`. Array of 10 SHA-256 hashes representing one-time recovery codes (`XXXXX-XXXXX`).
- Security guarantee: Both `totpSecret` and `recoveryCodes` are explicitly deleted in `UserSchema.methods.toJSON()` and never leak in API responses.

### 3.2 Setup & Enablement Flow
1. **Initiate Setup (`POST /api/auth/totp/setup`)**:
   - Requires active authenticated session.
   - Generates 20-byte random secret (`otplib.generateSecret`).
   - Encrypts and stores secret in `user.totpSecret` (`totpEnabled` remains `false`).
   - Generates QR code as base64 Data URL for `otpauth://totp/Nuxt4%20CMS:<email>?secret=<secret>&issuer=Nuxt4%20CMS`.
2. **Verify & Enable (`POST /api/auth/totp/verify`)**:
   - Accepts `{ code: string }` (6 digits).
   - Verifies against decrypted `user.totpSecret` with a ±30-second epoch tolerance.
   - Generates 10 recovery codes (format `XXXXX-XXXXX`).
   - Sets `totpEnabled: true`, stores SHA-256 hashed recovery codes.
   - Returns plaintext recovery codes once to the user to copy.
3. **Disable (`POST /api/auth/totp/disable`)**:
   - Accepts `{ code: string }`.
   - Validates against either current 6-digit OTP or one unused recovery code (which is consumed/deleted upon use).
   - Resets `totpEnabled = false`, `totpSecret = null`, `recoveryCodes = []`.

### 3.3 Two-Step Login Flow with TOTP
1. User enters username/email + password on `POST /api/auth/login`.
2. `userService.login` checks password via bcrypt:
   - If `user.totpEnabled === true`, server does **not** issue cookies or session.
   - Signs a short-lived (5 min) `pendingTotpToken` JWT (`authService.signTotpChallenge`) containing `{ userId, deviceType, deviceId, purpose: 'totp' }`.
   - Returns:
     ```json
     {
       "success": true,
       "data": {
         "totpRequired": true,
         "pendingTotpToken": "<JWT>",
         "user": { "id": "...", "email": "...", "username": "...", "name": "..." }
       }
     }
     ```
3. Frontend transitions from password form to 6-digit OTP input.
4. User submits code to `POST /api/auth/totp/login` with `{ pendingTotpToken, code, deviceId, deviceType }`.
5. Server verifies `pendingTotpToken`, verifies OTP code (or consumes recovery code), calls `userService.issueUserSession`, sets cookies, and returns `{ user, accessToken }`.

<a id="passkey"></a>
## 4. Passkeys (WebAuthn / FIDO2)

Nuxt4 CMS supports passwordless biometric / hardware security key authentication conforming to the W3C WebAuthn Level 3 standard via `@simplewebauthn/server`.

### 4.1 Data Model
In `server/models/WebAuthnCredential.ts`:
- `user`: ObjectId ref `users`.
- `credentialId`: String (unique index, base64url encoded).
- `publicKey`: String (base64url encoded public key).
- `counter`: Number (replay attack counter, updated on every successful login).
- `transports`: Array of strings (`internal`, `usb`, `nfc`, `ble`, `hybrid`).
- `deviceName`: String (e.g. "Windows Hello", "Touch ID", "Passkey").
- `aaguid`: String (Authenticator Attestation GUID).
- `createdAt`: Number timestamp.
- `lastUsedAt`: Number timestamp.

### 4.2 Registration Flow (Profile Settings)
1. **Start (`POST /api/auth/passkey/register/start`)**:
   - Authenticated user requests passkey registration.
   - Server generates registration options (`generateRegistrationOptions`) with challenge, rpName ("Nuxt4 CMS"), rpId (hostname), and user info.
   - Challenge is stored in RAM with 5-minute TTL (`challengeRegistry`).
2. **Device Attestation**:
   - Client calls native `navigator.credentials.create({ publicKey })`.
   - Browser prompts biometric scan or security key tap.
3. **Finish (`POST /api/auth/passkey/register/finish`)**:
   - Client serializes credential response and POSTs to finish endpoint.
   - Server verifies response (`verifyRegistrationResponse`) against stored challenge, expected origin and RP ID.
   - Saves credential in `WebAuthnCredential` collection.

### 4.3 Passwordless Login Flow
1. **Start (`POST /api/auth/passkey/login/start`)**:
   - Public endpoint, generates authentication options with challenge.
   - `allowCredentials: []` allows discoverable credentials (resident keys).
   - Challenge stored in memory registry.
2. **Device Assertion**:
   - Client calls `navigator.credentials.get({ publicKey })`.
   - Authenticator prompts user for fingerprint / face / PIN.
3. **Finish (`POST /api/auth/passkey/login/finish`)**:
   - Server verifies assertion (`verifyAuthenticationResponse`) with counter checking.
   - Matches `credential.id` in `WebAuthnCredential`.
   - Loads user from MongoDB, checks `isActive: true`.
   - Issues session via `userService.issueUserSession`, sets cookies, and returns `{ user, accessToken }`.

<a id="tokens"></a>
## 5. Tokens & lifetimes

| Token | Signing key | Payload | Lifetime source | Effective default |
|---|---|---|---|---|
| Access | `runtimeConfig.jwtSecret` (`JWT_SECRET`) | `userId, email, username, name, roles, deviceType?, sessionId?` (`auth.service.ts:10-18`) | `configService.get('jwt_expire') \|\| config.jwtExpire \|\| '1h'` (`auth.service.ts:27`) | `1h` |
| Refresh | `runtimeConfig.jwtRefreshSecret` (`JWT_REFRESH_SECRET`) | same payload | `configService.get('jwt_refresh_expire') \|\| config.jwtRefreshExpire \|\| '7d'` (`auth.service.ts:36`) | **`30d`** — the config service default (`config.service.ts:43-44`) is non-empty, so it wins over `JWT_REFRESH_EXPIRE=7d` |

Enforced lifetimes (all three must expire for a device to be forced to log in again):

- Refresh JWT expiry: see above (`30d` default, overridable in System Settings → Security `jwt_refresh_expire`).
- `auth_refresh_token` cookie `maxAge`: **7 days** (`login.post.ts:36`).
- `UserSession.expiresAt`: `Date.now() + 7 * 24 * 60 * 60 * 1000` (`user.service.ts:84`), with a Mongo TTL index (`UserSession.ts:16` `expires: 0`) that auto-deletes the document.
- `auth_token` cookie (client): `maxAge` 7 days (`useAuth.ts:18`).

Because the session document is TTL-deleted after ~7 days, refresh fails with **401** `error.refresh_expired` even though the refresh JWT itself is still valid.

<a id="pipeline"></a>
## 6. Request pipeline — `server/middleware/1.auth.ts`

Runs for every Nitro request; only acts on these prefixes (`1.auth.ts:7-15`):

```
/api/auth/*   /api/v1/admin/*   /api/v1/root/*
/api/v1/customer/*   /api/v1/supplier/*   /api/v1/notify/*
```

Everything else (notably `/api/v1/public/*`) passes untouched.

Order of checks:

1. **Dev-only seed bypass** — path `/api/v1/root/**/seed/**` **and** `NODE_ENV=development` → injects `{ userId: 'system-seed', isRoot: true, type: 'system' }` and returns (`:17-23`). In production this bypass does not exist.
2. **Skipped routes (no token needed)**: `/api/v1/admin/auth/login`, `/api/auth/login`, `/api/auth/register`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/totp/login`, `/api/auth/passkey/login/start`, `/api/auth/passkey/login/finish` (`:25-31`).
3. **Token extraction**: Bearer header, else `auth_token` cookie (`:33-35`). No token → **401** `error.unauthorized` for admin/root/supplier and non-skipped `/api/auth/*`; customer/notify requests fall through to the handler (`:37-41`).
4. **Verify** (`authService.verifyAccessToken`, returns `null` on any JWT error) → **401** `error.invalid_access_token`. The cookie is deliberately *not* deleted here so the client can refresh first (`:45-49`).
5. **Session check** — if the payload carries `sessionId`: read `sessionStatusCache`; if missing or older than **60 000 ms**, re-read `UserSession.findById(sessionId).select('isActive')`; missing or `isActive: false` → **401** `error.invalid_session` (`:55-65`).
6. **User state** — `userService.getUserForAuth(userId)` (RAM cache `userStatusCache`, TTL **60 s**, `user.service.ts:17-18,28-61`). Missing → **401** `error.user_not_found`; `isActive: false` → **403** `error.account_locked`.
7. **Context** — `event.context.user = { ...jwtPayload, permissions, allowedRouteIds, isActive, isRoot, customerId, supplierId, warehouseId, type }` (`:94-104`).
8. **Authorization per route family** (`:106-141`):
   - `/api/v1/admin/*` → `isRoot` bypasses; otherwise `userService.hasPermission(path, method, permissions)` or **403** `error.access_denied`.
   - `/api/v1/root/*` → `isRoot` required, else **403** `error.root_access_required`.
   - `/api/v1/supplier/*` → requires `supplierId` **or** `isRoot` (else **403** `Supplier access required`), then the same permission check for non-root.
   - `/api/v1/customer/*` and `/api/v1/notify/*` → no middleware permission check; handlers decide.

<a id="refresh"></a>
## 7. Refresh, logout, /me, /routes

### POST `/api/auth/refresh`

- No body; reads `auth_refresh_token` cookie; missing → **401** `error.token_required` (`refresh.post.ts:5-6`).
- `userService.refreshToken` (`user.service.ts:127-149`):
  1. Verify refresh JWT → requires `sessionId` else **401** `error.invalid_refresh_token`.
  2. `UserSession.findOne({ _id: sessionId, isActive: true })` and `session.refreshToken === token` else **401** `error.refresh_expired`.
  3. User must exist and be `isActive` else **401** `error.account_locked`.
  4. Issues a **new access token** (roles re-read from `roleId`), touches `lastActiveAt`/`lastIp`/`userAgent`, refreshes `sessionStatusCache`.
- Response: `{ success: true, data: { accessToken } }`.
- **No rotation**: neither the session's stored `refreshToken` nor the cookie is replaced — the same refresh token is reused until the session/cookie expires.

<a id="logout"></a>
### POST `/api/auth/logout`

- Reads `auth_refresh_token`; if present, `sessionService.logoutByToken` sets `{ isActive: false, revokedAt: Date.now() }` on the matching session and drops its cache entry (`session.service.ts:55-63`).
- Deletes cookies `auth_refresh_token`, `auth_token`, `auth_logged_in` (`logout.post.ts:9-11`).
- Any error is swallowed: always `{ success: true, message: "Logout successfully" }`.

<a id="me"></a>
### GET `/api/auth/me`

- Requires `event.context.user` (401 `error.unauthorized`), user must be active (404 `error.user_not_found`).
- Re-queries `User` with `-password`, populating `roleId → allowedRoutes.permissions` and `customerId` (`me.get.ts:14-24`).
- Returns `id, email, username, type, isRoot, role, roles, totpEnabled, lastLoginAt, lastLoginIp, profile, customer, supplier, warehouseId`.

<a id="routes"></a>
### GET `/api/auth/routes`

- `routeService.getForUser(userPermissions, allowedRouteIds)` filters the in-RAM `SystemRoute` catalogue (`routes.get.ts:14`); if the cache is empty but the collection is not, it reloads once and retries (`:17-20`).
- Filtering rules (`route.service.ts:31-77`): with `allowedRouteIds !== null` a route is shown only if its `_id` is in the list (parent traversal stops there); otherwise each route's own `permissions` must all pass `hasPermission`, and access is inherited recursively through `parent`.

<a id="sessions"></a>
## 8. Sessions — `UserSession` model

Collection `user_sessions` (`server/models/UserSession.ts`):

| Field | Type | Notes |
|---|---|---|
| `user` | ObjectId → `users` | required |
| `refreshToken` | String, indexed | current refresh JWT for the device |
| `deviceId` | String, indexed | required; the login lookup key together with `user` |
| `deviceType` | `pc \| mobile \| tablet \| web` | default `web` |
| `userAgent` | String | captured at login/refresh |
| `ip` | String | captured at login |
| `lastActiveAt` | Number | touched on login and refresh |
| `expiresAt` | Number, **TTL index (`expires: 0`)** | auto-delete when expired |
| `isActive` | Boolean, indexed | `false` = revoked |
| `revokedAt` | Number | set by revocation |
| `history` | `[ChangeData]` | audit entries |

Service operations (`session.service.ts`):

| Function | Effect |
|---|---|
| `getUserSessions(userId)` | all sessions sorted by `lastActiveAt` desc |
| `revokeSession(userId, id)` | `{ isActive: false, revokedAt }` + cache delete |
| `revokeAllOtherSessions(userId, currentId)` | deactivates every other session, `sessionStatusCache.clear()` |
| `revokeAllUserSessions(userId)` | deactivates all, clears cache |
| `logoutByToken(refreshToken)` | revoke by refresh token (used by logout) |
| `deleteSession` / `deleteAllUserSessions` | hard delete (not wired to any `/api/auth` handler) |

`sessionStatusCache` is a module-level `Map<sessionId, { isActive, timestamp }>` (`session.service.ts:7`) with a **60-second** TTL re-check in the auth middleware (`1.auth.ts:56-64`). Consequence: revoking a session is noticed by API requests within at most ~60 s (immediately if the entry was evicted).

<a id="rbac"></a>
## 9. RBAC derivation

```
Role (roles)  ── allowedRoutes: [SystemRoute] ──►  permissions: ["METHOD:/path", …]
User          ── roleId ──► Role
SystemRoute   ── permissions: [String], parent, path, isVisible
```

- Permissions are **not stored on the user**: `1.auth.ts:81-92` flattens `role.allowedRoutes[].permissions` and de-duplicates them into `event.context.user.permissions`; `allowedRouteIds` holds the same routes' `_id`s.
- `Role.allowedRoutes` is an ObjectId array with `ref: 'system_routes'` (`Role.ts:12`); `isRoot` users bypass checks regardless of role.
- Middleware loads role+routes through `userService.getUserForAuth` (`user.service.ts:33-39`) — cached 60 s, so a role change reaches live requests within a minute.

### Permission string matching — `authService.hasPermission(path, method, permissions)` (`auth.service.ts:63-100`)

- Empty list → `false`; the literal `*` → allow everything.
- Format `METHOD:/path`; **no colon ⇒ method defaults to `ALL`** (any method).
- Match rules: exact path, path prefix (`path === reqPath + '/'…`), trailing `*` prefix wildcard, `/:param` segments compiled to a regex, and `*` inside the path converted to `.*`.
- The query string is stripped before comparison (`:67`).

Examples seen in seeds/docs: `GET:/api/v1/admin/products/items`, `POST:/api/v1/admin/content/posts`, `ALL:/api/v1/admin/…`.

### Route-family rules recap

| Prefix | Rule |
|---|---|
| `/api/v1/admin/*` | `isRoot` → allowed; else permission match → else 403 |
| `/api/v1/root/*` | `isRoot` only (plus the dev seed bypass) |
| `/api/v1/supplier/*` | `supplierId` or `isRoot`, then permission match for non-root |
| `/api/v1/customer/*`, `/api/v1/notify/*` | token optional at middleware level; handler enforces |
| everything else | untouched |

### Menu visibility

`GET /api/auth/routes` → `routeService.getForUser`: with `allowedRouteIds` set (any non-root user with a role), visibility is decided by route **ID membership**; `permissions` on the route are checked only in the legacy/root fallthrough (`route.service.ts:50-63`, default method `GET` there).

<a id="password"></a>
## 10. Password management

| Endpoint | Body | Behaviour |
|---|---|---|
| `PUT /api/auth/profile/password` | `{ currentPassword, newPassword }` | 400 `error.validation` when either missing; bcrypt-compares the current password (400 `error.invalid_current_password`), saves via `user.save()` (pre-save hook re-hashes, `User.ts:96-105`), sets `lastChangePassAt`, writes history `action: 'change_password'` (`user.service.ts:284-306`) |
| `POST /api/v1/admin/system/users/[id]/change-password` | `{ password }` | Admin sets an arbitrary password for a user (`resetPassword`, no current-password check) |
| `POST /api/v1/admin/system/users/[id]/reset-password` | none | Uses System Config `password_reset` if set, else a random 8-char string; returns `{ success, newPassword }` (`reset-password.post.ts:13-20`) |

Existing sessions are **not** invalidated by a password change (no `revokeAllUserSessions` call in these paths) — verified in `user.service.ts:263-306`.

Client wrapper: `useAuth().changePassword(payload)` → `PUT /api/auth/profile/password` (`useAuth.ts:258-274`).

<a id="register"></a>
## 11. Register — `POST /api/auth/register`

- Skipped by the auth middleware (no token required).
- Zod body (`register.post.ts:4-10`): `email` (valid), `username` (min 3, `[a-zA-Z0-9_-]`), `password` (min 6), `name` (min 2), optional `role` (role **code**).
- `userService.register` (`user.service.ts:248-261`): resolves `Role.findOne({ code: role.toUpperCase() || 'CUSTOMER' })`, falls back to the role with `isDefault: true`, else **500** `error.invalid_role`; then `createUser({ ...data, roleId, type: 'customer' })`.
- Response: `{ success: true, data: { user: { id, email, username, profile, roleId } } }`.
- The System Config flag `public_registration` exists (`config.service.ts:18`) but **no code path in `register.post.ts` checks it** (verified).

<a id="client"></a>
## 12. Client flow

### `app/composables/system/useAuth.ts` & `usePasskey.ts`

- State: `user` and `token` via `useState`; token mirrored to the `auth_token` cookie (`maxAge` 7 d, `path=/`, `secure` in production, `sameSite=lax`) with two-way `watch` sync (`:14-40`).
- `getDeviceId()` — `deviceId` cookie, 10-year max-age, generated with `crypto.randomUUID()` on first use (`:43-47`).
- `login()` — `POST /api/auth/login`, handles password auth and detects TOTP challenge (`totpRequired: true`), stores `accessToken`, then pre-fetches `fetchAllowedRoutes(true)`, `fetchPublicConfig()`, `fetchEssentials()` **before** setting `user.value` so menus/permissions are ready (`:50-87`).
- `verifyTotp(pendingTotpToken, code)` — `POST /api/auth/totp/login`, completes 2FA challenge and sets up user session.
- `passkeyLogin()` — `usePasskey().login()`, requests authentication challenge, prompts biometric assertion via browser WebAuthn API, verifies at `POST /api/auth/passkey/login/finish`.
- `refreshAccessToken()` — **single-flight** via `useState('auth_refresh_promise')` (`:123-165`). Fast paths: on the server it requires the `auth_refresh_token` cookie to be present in forwarded headers; on the client it requires the `auth_logged_in` hint cookie. Stores the new token, clears the hint on failure.
- `fetchUser()` — `GET /api/auth/me`; on **401** it refreshes once and retries, otherwise clears state and logs out (`:167-214`).
- `logout()` — `POST /api/auth/logout`, clears `token`/`user`/`auth_logged_in`, redirects to `/login?redirect=<current>` (`:89-121`).
- Session UI helpers: `fetchSessions` (`GET /api/auth/profile/sessions?cursor&limit=10`), `revokeSession` (`PATCH …/sessions/[id]`; if it is the current session it logs out), `deleteSession` (`DELETE …`), `revokeAllSessions` (`PATCH …/sessions`, then logs out) (`:283-396`).

### `app/middleware/auth.global.ts` (runs on every route)

1. Skips `/403`, `/auth*`, and the legal pages (`:25-32`).
2. `/login`: tries one refresh; if a token exists, redirects to `?redirect` or `/` (`:38-48`).
3. No token → `refreshAccessToken()`; failure → redirect to locale `/login?redirect=<fullPath>` (`:51-56`).
4. Missing user → `fetchUser()`; still missing → login redirect (`:59-64`).
5. Loads `allowedRoutes` from `GET /api/auth/routes` when empty (`:68-70`).
6. Permission evaluation (`:77-133`): always allow `/` and any `isRoot` user; `type === 'customer'` may enter `/customer*`, `type === 'supplier'` may enter `/supplier*`; `/profile` and `/notify` bypass; `/root*` and `/system/seed*` are blocked for non-root (toast + redirect to `/`); otherwise `checkPathPermission` walks the allowed-route tree (exact match or `route.path + '/'` prefix, recursive into `children`).
7. Denied → redirect to the first **leaf** route the user can access; if none, `abortNavigation('You do not have permission to access the system')`.

<a id="diagram"></a>
## 13. Sequence diagram

```mermaid
sequenceDiagram
    autonumber
    actor U as Browser (useAuth)
    participant API as Nitro /api/auth/*
    participant MW as middleware 1.auth.ts
    participant S as user.service / session.service
    participant DB as MongoDB (users, user_sessions)

    Note over U,DB: LOGIN
    U->>API: POST /api/auth/login {usernameOrEmail,password,deviceId,deviceType?}
    API->>S: userService.login(...)
    S->>DB: User.findOne(email|username, isActive) + comparePassword
    alt TOTP Enabled
        S-->>API: {totpRequired: true, pendingTotpToken}
        API-->>U: Prompt TOTP code
        U->>API: POST /api/auth/totp/login {pendingTotpToken, code, deviceId}
        API->>S: verify OTP & issueUserSession
    end
    S->>DB: UserSession.findOne({user,deviceId}) → create/update (expiresAt=+7d)
    S-->>API: {user, accessToken, refreshToken}
    API-->>U: 200 + Set-Cookie auth_refresh_token (HttpOnly 7d), auth_logged_in (7d)
    U->>U: store accessToken in auth_token cookie (JS-readable, 7d)

    Note over U,DB: AUTHENTICATED REQUEST
    U->>MW: GET /api/v1/admin/... (Bearer auth_token)
    MW->>MW: verifyAccessToken → payload.sessionId
    MW->>DB: sessionStatusCache miss (>60s) → UserSession.isActive
    MW->>DB: getUserForAuth (userStatusCache 60s) → role.allowedRoutes
    MW->>MW: permissions = flatten+dedup role.allowedRoutes[].permissions
    MW->>MW: isRoot ? allow : hasPermission(path, method, permissions)
    MW-->>U: handler response (401/403 on failure)

    Note over U,DB: ACCESS TOKEN EXPIRED
    U->>API: POST /api/auth/refresh (cookie auth_refresh_token)
    API->>S: verifyRefreshToken → session lookup → isActive + token match
    S-->>API: new accessToken
    API-->>U: {success, data:{accessToken}}
    U->>U: update auth_token, retry original request

    Note over U,DB: LOGOUT
    U->>API: POST /api/auth/logout
    API->>S: logoutByToken(refreshToken)
    S->>DB: session.isActive=false, revokedAt=now, cache delete
    API-->>U: {success:true} + clear auth_refresh_token, auth_token, auth_logged_in
    U->>U: state cleared → redirect /login?redirect=...
```

<a id="caches"></a>
## 14. Cookies, caches & invalidation

### Cookie inventory

| Cookie | Set by | Flags | Max-Age | Read by |
|---|---|---|---|---|
| `auth_token` | client (`useAuth.ts:23,32-40`) | JS-readable, `path=/`, `sameSite=lax`, `secure` in production | 7 days | server fallback token source (`1.auth.ts:35`) |
| `auth_refresh_token` | server (`login.post.ts:32-37`) | `httpOnly`, `sameSite=lax`, `secure` in production | 7 days | `refresh.post.ts:5`, `logout.post.ts:5` |
| `auth_logged_in` | server (`login.post.ts:38-42`) | JS-readable hint | 7 days | `useAuth.ts:140,154` (refresh fast-path) |
| `deviceId` | client (`useAuth.ts:43-47`) | JS-readable | 10 years | sent as `deviceId` on login |

`logout` deletes the first three (`logout.post.ts:9-11`); the client also clears `auth_logged_in` (`useAuth.ts:111-112`).

### In-RAM caches

| Cache | Location | TTL / refresh | Invalidation |
|---|---|---|---|
| `userStatusCache` | `user.service.ts:17-18` | 60 s per userId | `updateUser()` deletes the entry (`user.service.ts:243`) |
| `sessionStatusCache` | `session.service.ts:7` | 60 s per sessionId (re-read at `1.auth.ts:56-64`) | `sessionService.updateCache` / `delete` / `clear()` on revoke, logout, login |
| `routeCache` | `route.service.ts:5` | loaded at boot (`server/plugins/0.config.ts:14`), reloaded on empty response (`routes.get.ts:17-20`) | `routeService.reload()` |
| `configCache` | `config.service.ts:4` | loaded at boot (`0.config.ts:12`) | `configService.set/setMany/updateCache/reload` |

Consequence: role/permission changes reach API traffic within ~60 s (user cache) or after a route reload; session revocation within ~60 s.

<a id="failures"></a>
## 15. Failure modes

| HTTP | `statusMessage` | Thrown where | Cause |
|---|---|---|---|
| 400 | `error.validation` | `login.post.ts:67`, `register.post.ts:40`, `profile/password.put.ts:14` | Zod failure or missing password fields |
| 401 | `error.unauthorized` | `1.auth.ts:39`, `me.get.ts:8` | no token on a protected route, or no `event.context.user` |
| 401 | `error.invalid_access_token` | `1.auth.ts:48` | JWT signature/expiry failure (cookie intentionally kept for a refresh attempt) |
| 401 | `error.invalid_session` | `1.auth.ts:60` | session missing or `isActive: false` (revoked) |
| 401 | `error.user_not_found` | `1.auth.ts:68` | user id in the token no longer exists |
| 401 | `error.token_required` | `refresh.post.ts:6` | no `auth_refresh_token` cookie |
| 401 | `error.invalid_refresh_token` / `error.refresh_expired` | `user.service.ts:129,132` | bad refresh JWT, session gone/expired, or token mismatch |
| 401 | `error.no_exist_account` / `error.invalid_credentials` | `user.service.ts:78,81` | unknown user or wrong password |
| 403 | `error.account_locked` | `1.auth.ts:73`, `user.service.ts:135` | `isActive: false` |
| 403 | `error.access_denied` | `1.auth.ts:109` | non-root admin without a matching `METHOD:/path` permission |
| 403 | `error.root_access_required` | `1.auth.ts:121` | `/api/v1/root/*` for a non-root user |
| 403 | `error.invalid_current_password` | `user.service.ts:289` | password change with a wrong current password |
| 404 | `error.user_not_found` / `error.not_found` | `me.get.ts:12`, `profile/index.get.ts:14` | inactive or missing user |
| 404 | `error.invalid_role` (500) | `user.service.ts:254` | register could not resolve a role |

Client reactions: `fetchUser` treats 401 as "refresh once, then log out" (`useAuth.ts:177-208`); the global middleware redirects to `/login?redirect=…` when no token/user can be established (`auth.global.ts:51-64`).

<a id="notes"></a>
## 16. Verified notes & gaps

- **`max_devices_*` are not enforced.** `config.service.ts:45-48` defines `max_devices_pc/web/mobile/tablet`, but no code in `server/` or `app/` reads them; unlimited concurrent devices per user (one session document per `deviceId`).
- **`lastLoginAt` / `lastLoginIp` are never written.** They exist on the model (`User.ts:39-40`) and are returned by `/api/auth/me`, but `userService.login` does not update them (repo-wide grep, 2026-09-27).
- **Refresh tokens are not rotated** — see [§7](#refresh).
- **`DELETE /api/auth/profile/sessions/[id]` does not delete.** The handler calls `sessionService.revokeSession` (soft revoke), identical to the PATCH handler (`[id].delete.ts:11`); `sessionService.deleteSession` exists but is unused by routes.
- **`GET /api/auth/profile/sessions` ignores `limit`/`cursor`/`status`.** The query params are parsed (`index.get.ts:9-11`) but `getUserSessions(userId)` returns the full list; the response still carries `items` and `currentSessionId` (each item gets `isCurrent`).
- **Password change does not end other sessions** (see [§10](#password)).
- **`public_registration` is not consulted** by the register handler — the flag exists only as a System Config default/metadata pair (`config.service.ts:18,122`) and in `app.config.ts:79`; a repo-wide search found no handler that reads it (see [§11](#register)).
- **Client `DELETE`/`PATCH` on the current session** triggers a client-side logout (`useAuth.ts:331-336,361-366`).
- Deltas vs [API_REFERENCE.md](API_REFERENCE.md) §1 are limited to the session-list pagination claim and the DELETE wording above; payload/cookie/status contracts match its §1.3-§1.10.

---

See also: [API_REFERENCE.md](API_REFERENCE.md) §1 & §9.3 · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md) · [ENVIRONMENT.md](ENVIRONMENT.md) (JWT keys) · [QUICK_REFERENCE.md](QUICK_REFERENCE.md) §3 · [ARCHITECTURE.md](ARCHITECTURE.md)

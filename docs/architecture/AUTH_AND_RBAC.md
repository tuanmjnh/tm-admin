# Authentication and RBAC — Current Behaviour

> Scope: how `tm-admin` authenticates a request and authorises it, as implemented in this repository.
> Basis: source reading on 2026-12-06, `tm-admin` @ `b9c3f7c`, plus the dead-export cleanup of the same day. No app, database, or HTTP request was exercised; every statement is `Verified` against source unless labelled otherwise.
> Supersedes the authentication sections of `../migration/04-auth-permission-mapping.md` (which described a TM-Hub SSO design that does not exist).
> Related: [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md) (findings `S-01`…`S-14`), [`../ENVIRONMENT.md`](../ENVIRONMENT.md) (variables), [`../../server/auth/session.ts`](../../server/auth/session.ts), [`../../server/auth/guard.ts`](../../server/auth/guard.ts), [`../../server/policies/permissions.ts`](../../server/policies/permissions.ts).

## 1. Model in one paragraph

TM-Admin is **standalone**: accounts live in this application's MongoDB `accounts` collection, passwords are hashed with scrypt, and a successful sign-in mints a signed, expiring session token that is returned in the response body and also set as an HttpOnly cookie. There is no TM-Hub SSO, no `ADMIN_PASSCODE`, no first-run setup route and no public self-registration route. Every workspace API verifies the token and then evaluates a permission matrix that is built from the account's base `role`, its `roleCodes`, and the `roles` collection. Only `root` may perform permanent `delete`.

## 2. Routes

Exactly four auth route handlers exist (`app/api/auth/`):

| Route | Method | Rate limit | Behaviour |
|---|---|---|---|
| `/api/auth/login` | `POST` | 10 / 5 min per IP | Validates `identifier \| email` + `password` (Zod). Looks up the account by email or username, verifies the scrypt hash (timing-equalised dummy hash when the account is missing), rejects inactive accounts with 403, stamps `lastLoginAt`, returns `{ user, permissions, homeRoute, token, expiresAt }` and sets the session cookie. 503 when MongoDB is unconfigured or unreachable. |
| `/api/auth/refresh` | `POST` | 20 / 5 min per IP | Requires a valid, unrevoked token. Reloads the account from MongoDB, revokes the presented `jti` (`refresh_rotation`), and returns a rotated token. Rejects a missing account or `active: false` with 401 after revoking. If the database read throws, the verified claims are kept. |
| `/api/auth/logout` | `POST` | 30 / 1 min per IP | Revokes the presented `jti` in memory and in MongoDB, then clears the cookie. Always returns `200 { ok: true }`. |
| `/api/auth/me` | `GET` | 120 / 1 min per IP | Returns `{ authenticated, user, session, permissions, homeRoute, authMode: 'standalone' }`; `user` is `null` when anonymous. Never 401. |

All four return `Cache-Control: no-store` and `X-Request-Id`. `login`, `logout` and `refresh` reject a cross-origin cookie mutation with 403 (see §6).

Routes that are documented elsewhere but **do not exist**: `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/totp`, `/api/auth/hub-callback`, and the `/register` page. `scripts/verify-core.mjs` asserts they stay 404.

## 3. Session token

| Property | Value |
|---|---|
| Format | `<base64url(JSON payload)>.<base64url(HMAC-SHA256)>` |
| Claims | `sub` (account id), `email`, `username`, `name`, `role`, `roles` (from `roleCodes`), `code` (`linkedEntityCode`), `prv: 'local'`, `jti`, `iat`, `exp` |
| TTL | 12 hours (`SESSION_TTL_SEC`) |
| Signing | `HMAC-SHA256(sha256(AUTH_SESSION_SECRET))` over the encoded payload |
| Verification | Constant-time signature compare, `exp` check, `prv === 'local'`, in-memory revoked `jti` set, then MongoDB `revoked_sessions` lookup |
| Transport | `Authorization: Bearer <token>` **or** the `tm_admin_session` cookie; the Bearer header wins |
| Cookie | `HttpOnly`, `Path=/`, `SameSite=None; Secure; Partitioned` on HTTPS and `SameSite=Lax` on plain-HTTP loopback, `Max-Age` 12h |
| Browser storage | The token is kept in React memory only; `AuthProvider` actively deletes the legacy `localStorage`/`sessionStorage` keys on mount |

### 3.1 Signing key policy (changed 2026-12-06)

`getSigningKey()` now has exactly two paths:

1. `AUTH_SESSION_SECRET` of **at least 32 characters** → `sha256(secret)` is the HMAC key.
2. Otherwise, `NODE_ENV === 'production'` → **throws**. Signing and verifying fail closed, so a misconfigured production instance cannot mint or accept sessions.
3. Otherwise (development only) → `sha256('tm-admin-dev:<cwd>')`, a stable per-checkout key so a dev-server restart does not invalidate sessions.

There is no longer a `MONGODB_URI` fallback and no per-process random key. Rotating the database credential no longer invalidates sessions, and the connection string is never used as an HMAC key (`S-02`).

## 4. Revocation

Revocation is checked on two layers inside `verifySessionTokenVerified()`:

- **In-process**: `global.__tmRevokedJtis` (`jti → exp`), pruned of expired entries, authoritative for the lifetime of the process.
- **Persistent**: the `revoked_sessions` collection, written with `$setOnInsert` and a TTL index on `expiresAt`, so a `jti` stays dead across restarts and across instances.

Changed 2026-12-06: when the database lookup **throws**, the session is now treated as **revoked** (`F-04`, previously it failed open). Consequence to accept: during a MongoDB outage every authenticated request fails with 401 instead of accepting a possibly revoked token. When no database is configured at all, only the in-process set applies, which is consistent because sign-in itself requires the database.

Logout and refresh persist the revocation best-effort; a failed write leaves the in-memory revocation in place.

## 5. Roles and permissions

`AccountRole` is `'root' | 'admin' | 'staff' | 'customer' | 'supplier'`.

| Role | Effective permissions | Home route |
|---|---|---|
| `root` | Every module, every action, including permanent `delete` | `/` |
| `admin` | Every module, every action **except** `delete` | `/` |
| `staff` | Union of the matrices of its `roleCodes` (+ `staff`) read from the `roles` collection; `delete` is stripped | `/` |
| `customer` | `{}` — no workspace module access | `/portal` |
| `supplier` | `{}` — no workspace module access | `/supplier` |

Implementation notes:

- `canUserPerform()` denies `delete` for any non-`root` role before anything else, then short-circuits `root` and `admin` to `true`. `customer` and `supplier` are always `false`.
- The `roles` collection is converted into a matrix with `derivePermissionsFromLegacyRole()` and cached for **15 s** in `global.__tmRbacRoleCache`; `invalidateRbacCache()` is called after role writes.
- Modules and actions are the shared `ALL_ROLE_MODULES` / `ALL_ROLE_ACTIONS` constants from `server/models/Role.ts`, so sidebar visibility and API enforcement read the same source (`lib/adminRbac.ts`).
- `resolveUserPermissions()` is also used by `login` and `me`, so the client renders from the server's matrix rather than computing its own.

## 6. Cross-origin rule (CSRF)

`isCrossOriginCookieMutation()` rejects a state-changing request (POST/PUT/PATCH/DELETE) with `Origin` present and its host different from `Host`/`X-Forwarded-Host`. Requests authenticated with an `Authorization: Bearer` header are exempt, because a bearer token is not an ambient credential. A malformed `Origin` is treated as cross-origin. The check is applied by `requireAuthenticatedUser`, `requireRootUser`, `requirePermission`, `requireWorkspacePermission`, and directly in `logout` and `refresh`.

There is no CSRF token; the cookie is `SameSite=None` when served over HTTPS, so the origin check is the only CSRF control on cookie-authenticated mutations.

## 7. Guards

| Guard | What it enforces | Used by |
|---|---|---|
| `requireWorkspacePermission(req, module, action, requestId)` | Cross-origin rejection → 401 when unauthenticated → 403 when the RBAC matrix denies | 68 route files, 121 call sites |
| `requirePermission(req, module, action)` | Same as above without the `requestId` header plumbing | `accounts*`, `system/maintenance`, `system/migrate` |
| `requireRootUser(req, requestId)` | 401 unauthenticated, 403 unless `role === 'root'` | `system/seed`, `system/snapshot` |
| `requireAdminOrServiceKey(req)` | Valid `X-Service-Key` (constant-time, `TM_ADMIN_SERVICE_KEY` ≥ 16 chars) **or** a `root`/`admin` session | 4 `/api/v1/service/*` routes |
| `requireAuthenticatedUser(req)` | 401 unless a valid, unrevoked session | portal `my-*` routes |
| Shipping webhook HMAC | Signature header, ±5 min timestamp window, body digest | `/api/v1/webhooks/shipping/[carrierCode]` |

Public by design (no session guard): the eight `/api/v1/public/*` routes, `/api/media/file/[...path]` (served with `Content-Security-Policy: sandbox` and a safe-path resolver), `/api/health`, `/api/ready`, and `/api/v1/openapi`.

There is no bypass or preview flag: the guards deny by default. The former `isWorkspaceAuthEnforced()` helper (always `true`, never called) was removed on 2026-12-06.

## 8. Passwords and account provisioning

- Hashing: `scrypt` (`N`/`r`/`p` defaults of Node, 64-byte key, random 16-byte salt), stored as `scrypt$<salt>$<hex>`; verification uses `crypto.timingSafeEqual`. A missing account still runs a dummy scrypt derivation so response time does not reveal existence.
- `ensureEnvBootstrapAccounts()` runs before the first successful login and idempotently creates the accounts described by `SEED_ROOT_*` and `SEED_ADMIN_*` when they do not exist. It never overwrites an existing account, never resets a password, refuses passwords shorter than 8 characters, and refuses an admin spec that collides with the root email/username.
- Account deactivation (`active: false`) blocks login and is also caught by `refresh`.

## 9. Rate limits

Fixed-window, per-IP (`x-forwarded-for` first hop, then `x-real-ip`), in-process (`global.__tmRateLimitStore`); 429 with `Retry-After`. Auth budgets: login 10/5 min, refresh 20/5 min, logout 30/min, me 120/min. Public budgets include inquiries 8/5 min, order lookup 20/min, supplier lookup 20/min, public reads 120/min. Because the store is per process, the effective limit is multiplied by the number of instances.

## 10. Known gaps

| # | Gap | Status |
|---|---|---|
| `S-02` | Signing key derived from `MONGODB_URI` | **Fixed** 2026-12-06 — production now requires `AUTH_SESSION_SECRET` ≥ 32 chars |
| `F-04` | Revocation failed open on a database error | **Fixed** 2026-12-06 — fails closed |
| — | No automated auth tests; `scripts/verify-core.mjs` needs a running server and MongoDB | Open (`F-05`) |
| — | Rate limiting is in-process, not shared across instances | Open (documented in `API_SECURITY_AUDIT.md`) |
| — | No MFA/TOTP, no password-policy enforcement beyond length 8 on seeded accounts | Open |
| `S-11` | Dead auth exports: `getAuthenticatedUser()` (synchronous, skipped persistent revocation), `revokeSessionToken()` (memory-only) and `isWorkspaceAuthEnforced()`, plus the unreachable deprecated `hubRoles` alias | **Fixed** 2026-12-06 — removed from `session.ts` / `guard.ts` / `permissions.ts` |
| — | No runtime evidence: nobody has signed in against a live database in this audit programme | `Not tested` |

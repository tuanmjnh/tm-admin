# API_SECURITY_AUDIT — Authentication, Session, RBAC, Secrets (`tm-admin`)

> Scope: `app/api/**`, `server/auth/*`, `server/policies/*`, `server/security/*`, `server/providers/runtime.ts`, `lib/apiClient.ts`, `next.config.ts`.
> Method: static reading only — no app run, no request made, no login attempted, no database connection.
> Baseline: `tm-admin` @ `86d4157` (audit baseline `f972cf2`), read 2026-12-06.
> Related: [DATABASE_AUDIT.md](./DATABASE_AUDIT.md), [API_INVENTORY.md](./API_INVENTORY.md), [MASTER.md](./MASTER.md).

Labels: **Verified** (read in source), **Partially verified** (source read, not exercised at runtime), **Inferred**, **Unknown** / **Not tested**.

---

## 1. Summary

| Measure | Value | Label |
|---|---|---|
| Route handlers (`app/api/**/route.ts`) | 99 | Verified |
| Routes guarded by `requireWorkspacePermission` | 68 | Verified |
| Guard call sites (one per exported method) | 121 | Verified |
| Auth routes | 4: `login`, `logout`, `me`, `refresh` | Verified |
| Login/setup/SSO routes described by old docs but absent | `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/hub-callback` | Verified |
| Password hashing | `crypto.scrypt`, 16-byte random salt, 64-byte key, `scrypt$salt$hex` | Verified |
| Session token | HMAC-SHA256 over base64url JSON, 12 h TTL, `jti` revocation | Verified |
| Session transport | `httpOnly` cookie `tm_admin_session` **and** `Authorization: Bearer` | Verified |
| RBAC model | `root`, `admin`, `staff` (DB roles), `customer`, `supplier`, 14 modules × 5 actions | Verified |
| Hard-delete allowed roles | `root` only | Verified |
| Rate limiting | in-process sliding window, per IP + bucket | Verified |
| Provider secret encryption | AES-256-GCM, `v1:iv:tag:ciphertext` | Verified |
| Security headers | `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`; **no CSP, HSTS or frame-ancestors** | Verified |
| Automated security tests | none | Verified |

The security model is **standalone and fail-closed**: it does not depend on TM Hub, and its guards deny by default with no bypass or preview flag (`server/auth/guard.ts`), so there is no unauthenticated preview path.

---

## 2. Authentication

### 2.1 Sign-in

`POST /api/auth/login` (`app/api/auth/login/route.ts`):

1. Rate limit: **10 attempts / 5 min / IP**.
2. Zod parse (`identifier` or `email`, `password` ≤ 128).
3. **503** if MongoDB is unavailable — there is no offline login.
4. `ensureEnvBootstrapAccounts(conn)` may create the root/admin accounts from `SEED_ROOT_*` / `SEED_ADMIN_*` (never overwrites, never resets a password, ≥ 8-char passwords only) — `server/auth/bootstrap.ts`.
5. Lookup `{ $or: [{email}, {username}] }`; a miss still runs `dummyVerifyPassword` so timing does not reveal whether the account exists.
6. `verifyPassword` compares scrypt output with `timingSafeEqual`.
7. Inactive account → **403**; success → signs a token, sets the cookie, returns `{user, permissions, homeRoute, token, expiresAt}`.

`Verified`: the login response body **contains the raw token**, which is how the client can keep it in memory and send a Bearer header. The token is also in an `httpOnly` cookie, so both channels are live at once.

### 2.2 Token format and lifetime

`server/auth/session.ts`:

- `payload = {sub, email, username, name, role, roles, code, prv:'local', jti, iat, exp}`, base64url-encoded, signed `HMAC-SHA256`.
- No `alg` header and no `none` path: verification recomputes the HMAC and compares with `timingSafeEqual` after a length check.
- TTL 12 h. There is no refresh-token distinction — `/api/auth/refresh` accepts the same session token and **rotates** it (old `jti` is revoked).
- Signing key (changed 2026-12-06, **S-02 fixed**): `AUTH_SESSION_SECRET` of at least 32 characters → `sha256(secret)`. In production a missing or short secret **throws** (fail closed). Development falls back to `sha256('tm-admin-dev:<cwd>')`. There is no `MONGODB_URI` fallback and no per-process random key.
- Revocation: process memory `Map<jti, exp>` plus `revoked_sessions` (unique `jti`, TTL on `expiresAt`); `getAuthenticatedUserVerified` consults both. A database error during that lookup now counts as **revoked** (fail closed, 2026-12-06).
- Cookie flags: `httpOnly`, `path:'/'`, `secure` + `sameSite:'none'` + `partitioned` when the request looks like HTTPS, otherwise `sameSite:'lax'`.

### 2.3 Sign-out and rotation

- `POST /api/auth/logout`: 30/min, revokes the presented token (memory + DB), clears the cookie.
- `POST /api/auth/refresh`: 20 per 5 min, rejects cross-origin cookie mutations (**403**), reloads the account from MongoDB, revokes the old `jti`, signs a new token. An account that became inactive or was deleted gets **401** and its session is revoked with reason `account_disabled`.
- `GET /api/auth/me`: 120/min, returns `authenticated`, `user`, `permissions`, `homeRoute`, and a `@tuanmjnh/tm-auth` session projection.

---

## 3. Authorization (RBAC)

### 3.1 Model

`server/policies/permissions.ts`:

| Role | Effective permissions |
|---|---|
| `root` | full matrix (all modules × `view, create, edit, delete, export`) |
| `admin` | full matrix **minus `delete`** |
| `staff` | union of the `roles` documents named in `roleCodes`, `delete` stripped |
| `customer`, `supplier` | `{}` — no workspace permission |

`canUserPerform` short-circuits: `action === 'delete' && role !== 'root'` → `false`; `root` → `true`; `admin` → `true`; portal roles → `false`. Only `staff` reaches the DB matrix.

Role documents are cached in process for **15 s** (`RBAC_CACHE_TTL_MS`), invalidated by `invalidateRbacCache()`.

### 3.2 Enforcement sites

- 68 routes call `requireWorkspacePermission(req, module, action)`, which: rejects cross-origin cookie mutations with **403**, verifies the token **including persistent revocation** (**401**), then checks the matrix (**403**, with a delete-specific message).
- `requireRootUser` guards `system/seed` and `system/snapshot` and the destructive branch of `products/bulk`.
- `requirePermission` guards `accounts/*` and `system/maintenance|migrate`.
- `requireAdminOrServiceKey` guards the three `/api/v1/service/*` routes (`X-Service-Key` ≥ 16 chars, SHA-256 digest compared with `timingSafeEqual`) **or** a `root`/`admin` session.
- `/api/v1/portal/*` uses `requireAuthenticatedUser` and then resolves the business record from the **session account id** (`Customer.hubUserId`) or the **linked code** (`Account.linkedEntityCode` → `Customer.customerCode` / `Supplier.supplierCode`) — never from the account email (**S-14**, fixed 2026-12-06) and never from a client-supplied id. Documents are then matched on the resolved customer's own `phone`/`email` snapshot, which is an attribute of the identified customer, not a lookup key. Verified in `my-orders`, and the same shape in `my-purchase-orders` / `my-quotations`.

### 3.3 Routes without a workspace guard

| Route | Why | Label |
|---|---|---|
| `auth/{login,logout,refresh}` | public by design; rate-limited, refresh/logout reject cross-origin | Verified |
| `auth/me` | self-describing, returns `authenticated:false` when signed out | Verified |
| `health`, `ready` | liveness/readiness probes | Verified |
| `media/file/[...path]` | serves files under the media root through `resolveSafeLocalFile`; sets `nosniff`, `default-src 'none'; sandbox`, `cross-origin-resource-policy: same-origin` | Verified |
| `v1/openapi` | static document | Verified |
| `v1/public/*` (8 routes) | read-only catalog / lookup / inquiry submit, gated by `SystemConfig.publishToWebsite` and rate limits | Verified |
| `v1/webhooks/shipping/[carrierCode]` | HMAC-SHA256 signature over the raw body with the carrier's secret, `timingSafeEqual`, ±5 min replay window, payload digest de-duplication | Verified |
| `v1/service/*` | service key or admin session | Verified |

---

## 4. Rate limiting

`server/security/rateLimit.ts` — in-process `Map`, sliding window, key `bucket:ip`, IP from `x-forwarded-for` (first value) then `x-real-ip`, cleanup above 2 000 keys.

Observed budgets (Verified):

| Bucket | Limit |
|---|---|
| `auth:login` | 10 / 5 min |
| `auth:refresh` | 20 / 5 min |
| `auth:logout` | 30 / min |
| `auth:me` | 120 / min |
| `public:inquiries` | 8 / 5 min |
| `public:order-lookup` | 20 / min |
| `public:supplier-po-lookup` | 20 / min |
| `portal-my-orders`, `portal-my-purchase-orders`, `portal-my-quotations` | 40 / min **per user id** |
| provider/AI/seed/maintenance routes | each route passes its own bucket and budget to the same mechanism (not tabulated here) |

Limitation: state is per Node process. With several instances or a serverless deployment the effective limit multiplies by the instance count, and a restart clears every bucket. **S-03.**

---

## 5. Cross-origin and CSRF

`isCrossOriginCookieMutation` (`server/auth/guard.ts`): for `POST/PUT/PATCH/DELETE`, when the request has **no** `Authorization: Bearer`, and an `Origin` header is present, the origin host must equal `x-forwarded-host`/`host`; otherwise **403**.

- Bearer calls are exempt because they are not ambient-cookie requests.
- A request with **no** `Origin` header is allowed (curl, server-to-server). This is the standard trade-off; it means CSRF protection depends on browsers always sending `Origin` for cross-site form posts, which they do for `POST` but **not** for a cross-site `GET`.
- Consequence: any state-changing `GET` would be unprotected. No state-changing `GET` was found in the 99-route inventory. **Partially verified.**

---

## 6. Secrets

| Secret | At rest | Notes |
|---|---|---|
| Account passwords | scrypt (`scrypt$salt$hex`) | `passwordHash` is never selected in `refresh` (`.select('-passwordHash')`) |
| Provider API keys (AI/infra) | AES-256-GCM ciphertext in `provider_configs.encryptedSecrets`, `v1:iv:tag:data` | DTOs expose only `masked` (`abcd••••wxyz`) + `source: database\|env\|none`, never plaintext |
| Shipping carrier credentials | AES-256-GCM (`webhookSecretEncrypted`, `accessTokenEncrypted`) | `getCarrierWebhookSecret` decrypts server-side only |
| Session token signing key | `sha256(AUTH_SESSION_SECRET)`, ≥ 32 chars required in production | **S-02 fixed** 2026-12-06 |
| `TM_ADMIN_SERVICE_KEY` | env | ≥ 16 chars required, digest compared with `timingSafeEqual` |
| `TM_PROVIDER_SECRET_KEY` / `AUTH_SESSION_SECRET` / `MONGODB_URI` | env | all three are valid inputs to the same KDF |

`Verified`: no secret is returned to the browser. `.env.example` declares **65** keys; code references **29** distinct names (`grep -rho 'process\.env\.[A-Z0-9_]*' app server lib scripts`; 27 in `app`/`server`/`lib`, plus `MONGODB_DB` and `TEST_BASE_URL` in `scripts/`), of which about 20 are application configuration and the rest are platform detectors or test hooks. [`../ENVIRONMENT.md`](../ENVIRONMENT.md) lists them.

---

## 7. Findings

| ID | Severity | Finding | Evidence | Label |
|---|---|---|---|---|
| S-01 | **High** | No MFA, no passkeys, no login history, no account lockout. A stolen password plus 10 attempts/5 min is the only barrier | 4 auth routes; no TOTP/WebAuthn dependency | Verified |
| S-02 | **High** | The session signing key falls back to `MONGODB_URI` when `AUTH_SESSION_SECRET` is unset, so rotating the database credential silently invalidates every session, and the DB credential is used as an HMAC key | `server/auth/session.ts` `getSigningKey()` | **Fixed** 2026-12-06: production requires a ≥ 32-char secret and throws otherwise; `MONGODB_URI` is no longer an input |
| S-03 | **Medium** | Rate limits are per process and reset on restart; multi-instance or serverless deployment multiplies every budget | `server/security/rateLimit.ts` | Verified |
| S-04 | **Medium** | Client IP is taken from `x-forwarded-for` without a trusted-proxy allowlist; a direct client can choose its own bucket | `getClientIp` | Verified |
| S-05 | **Medium** | The login response returns the raw token in JSON **and** sets it as an `httpOnly` cookie: any XSS can read the token from the response body at sign-in time, defeating the httpOnly protection for that session | `app/api/auth/login/route.ts` | Verified |
| S-06 | **Medium** | Provider/session key derivation has no rotation path: ciphertext is versioned (`v1:`) but there is no re-encrypt tool, so changing `TM_PROVIDER_SECRET_KEY` makes stored provider secrets undecryptable (`decryptProviderSecret` returns `''`) | `server/providers/runtime.ts` | Verified |
| S-07 | **Medium** | `admin` is an unconditional allow in `canUserPerform` — an account whose `role` is `admin` gets every module/action without consulting `roles`. Nothing prevents a privilege change to `admin` from `accounts/*` | `server/policies/permissions.ts` | Verified |
| S-08 | **Medium** | Public order/supplier lookup authenticates with `orderCode` + **last 4 phone digits**: a 10 000-combination space at 20 req/min per IP is enumerable over time | `v1/public/orders/lookup`, `v1/public/supplier/orders` | Partially verified |
| S-09 | **Low-Medium** | The audit trail is incomplete: `AuditLog` rows are written by some mutations (orders, finance, shipping webhook, products) but not uniformly across the 68 guarded routes | `getAuditLogModel` usage grep | Partially verified |
| S-10 | **Low-Medium** | `AuditLog.actor` is a display-name string, not an account id, so entries cannot be reliably attributed or joined | `server/models/AuditLog.ts` | Verified |
| S-11 | **Low** | `getAuthenticatedUser()` (synchronous, **skips persistent revocation**) is still exported; a future caller would bypass the DB revocation check | `server/auth/session.ts`; no call site existed | **Fixed** 2026-12-06 — export removed |
| S-12 | **Low** | `staff` permission matrix comes from `roles`, but `resetUserPermissions`-style revocation is only cache-deep (15 s) — a demotion takes up to 15 s per process, longer across instances | `RBAC_CACHE_TTL_MS` | Verified |
| S-13 | **Low** | `next.config.ts` sets `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` but no `Content-Security-Policy`, no `Strict-Transport-Security` and no frame-ancestors/`X-Frame-Options`, so embedding and most XSS payload classes are unmitigated at the header layer | `next.config.ts` `headers()` | Verified |
| S-14 | **Medium** | Portal `my-orders` / `my-quotations` / `my-purchase-orders` matched the business record by the **session account's email** when `linkedEntityCode` was empty, so an account whose email equalled a customer's or supplier's email could read that party's orders, quotations or purchase orders | `app/api/v1/portal/my-{orders,quotations,purchase-orders}/route.ts` | **Fixed** 2026-12-06: resolution uses only the session account id (`hubUserId`) or `linkedEntityCode`; the account email is no longer a key. `Not tested` at runtime — no portal request was executed |

Cross-reference: **R-05** (notifications are workspace-wide) and **R-10** (PII unencrypted) in [DATABASE_AUDIT.md](./DATABASE_AUDIT.md) are also security-relevant.

---

## 8. What is already correct

Worth keeping when the identity layer is reworked:

- Fail-closed guard: every guard denies by default; the unused `isWorkspaceAuthEnforced()` helper was removed on 2026-12-06.
- Constant-time comparisons everywhere (signature, service key, password, carrier secrets).
- Timing-equalised login for unknown identifiers.
- Bearer tokens are never written to `localStorage` by design (`lib/apiClient.ts` keeps them in memory synced with `AuthProvider`).
- `delete` is hard-restricted to `root` in **both** the policy function and every guarded route's error message.
- Portal endpoints scope by the authenticated identity, never by a request parameter.
- Webhook verification includes signature, replay window and payload de-duplication.
- Provider secret DTOs are masked with a `source` flag; plaintext never leaves the server.

---

## 9. Backlog for A1/A2

1. ~~Require `AUTH_SESSION_SECRET` explicitly; refuse to boot when it is missing~~ — **S-02 done** 2026-12-06: the signing key throws in production when the secret is absent or shorter than 32 characters. Note the failure is request-time, not boot-time (no env schema is validated at startup).
2. Decide the token-transport story: `httpOnly` cookie only, or memory Bearer only; returning both weakens the cookie guarantee — **S-05**.
3. Move rate limiting to a shared store (Redis/D1/Upstash) with a documented trusted-proxy rule — **S-03**, **S-04**.
4. Add a key-rotation routine for provider secrets (re-encrypt with `v2:` while keeping `v1:` readable) — **S-06**.
5. Write `AuditLog` from a single middleware/helper on every guarded mutation, keyed by account id — **S-09**, **S-10**.
6. ~~Delete or document `getAuthenticatedUser()`~~ — **S-11 done** 2026-12-06: the dead exports and the `hubRoles` alias were removed.
7. Add MFA/passkey options only if the owner approves a scope change — **S-01**.
8. Add a CSP, HSTS and frame-ancestors policy to `next.config.ts` — **S-13**.

---

## 10. Limitations

- **Not tested**: no sign-in, no refresh, no logout, no 401/403 probe was executed; no cookie was inspected in a browser. Every statement above is read from source.
- **Unknown**: whether the deployed environment sets `AUTH_SESSION_SECRET` and `TM_PROVIDER_SECRET_KEY`; `.env` was not read.
- **Not tested**: whether the headers in `next.config.ts` are actually emitted (no HTTP response was observed).
- **Partially verified**: the enumeration risk in **S-08** is a code-read estimate; no traffic was generated.

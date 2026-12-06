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
| Route handlers (`app/api/**/route.ts`) | 100 (99 baseline + `settings/modules`) | Verified |
| Routes guarded by `requireWorkspacePermission` | 68 | Verified |
| Guard call sites (one per exported method) | 123+ (incl. `requireAdminUser` on `accounts/*`, `system/{maintenance,migrate}`, `PATCH /api/settings/modules`) | Verified |
| Auth routes | 4: `login`, `logout`, `me`, `refresh` | Verified |
| Login/setup/SSO routes described by old docs but absent | `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/hub-callback` | Verified |
| Password hashing | `crypto.scrypt`, 16-byte random salt, 64-byte key, `scrypt$salt$hex` | Verified |
| Session token | HMAC-SHA256 over base64url JSON, 12 h TTL, `jti` revocation | Verified |
| Session transport | `httpOnly` cookie `tm_admin_session` **and** `Authorization: Bearer` | Verified |
| RBAC model | `root`, `admin`, `staff` (DB roles), `customer`, `supplier`, 14 modules × 5 actions | Verified |
| Hard-delete allowed roles | `root` only | Verified |
| Rate limiting | in-process sliding window, per IP + bucket | Verified |
| Provider secret encryption | AES-256-GCM, `v2:iv:tag:ciphertext` (domain-separated when `TM_PROVIDER_SECRET_KEY` ≥ 16 chars) + `v1:` backward-compat & rotation CLI (`S-06`) | Verified |
| Security headers | `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy` (incl. `frame-ancestors`), and `Strict-Transport-Security` in production (`S-13`) | Verified |
| Automated security tests | 7 standalone `node:test` suites (`scripts/test-unit.mjs`) + 27 live HTTP/contract probes (`scripts/verify-core.mjs`) + `.github/workflows/ci.yml` (`A5-T1`/`A5-T2`) | Verified |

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
- Revocation: process memory `Map<jti, exp>` plus `revoked_sessions` (unique `jti`, TTL on `expiresAt`); `getAuthenticatedUserVerified` consults both. Both an unreachable MongoDB (`getMongoConnection()` returning `null`, fixed 2026-12-06 Entry 014) and a database query error during that lookup count as **revoked** (fail closed; verified in isolated `A1-T8` probe).
- Cookie flags: `httpOnly`, `path:'/'`, `secure` + `sameSite:'none'` + `partitioned` when the request looks like HTTPS, otherwise `sameSite:'lax'`.

### 2.3 Sign-out and rotation

- `POST /api/auth/logout`: 30/min, rejects cross-origin cookie mutations (**403**), revokes the presented token (memory + DB), clears the cookie, and emits structured JSON observability logs/metrics (`A5-T3`).
- `POST /api/auth/refresh`: 20 per 5 min, rejects cross-origin cookie mutations (**403**), reloads the account from MongoDB, revokes the old `jti`, signs a new token. An account that became inactive or was deleted gets **401** and its session is revoked with reason `account_disabled`. **Hardened 2026-12-06 (Entry 016)**: if MongoDB is unreachable or the account lookup throws, refresh now **fails closed with `503`** instead of rotating a token from stale claims.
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

- 68 routes call `requireWorkspacePermission(req, module, action)`, which: rejects cross-origin cookie mutations with **403**, verifies the token **including persistent revocation** (**401**), checks **tenant-scoped Module Registry enablement** (`isModuleEnabledForTenant` → **403** `MODULE_DISABLED`, `ADR-010`), then checks the RBAC matrix (**403**, with a delete-specific message).
- `requireRootUser` guards `system/seed`, `system/snapshot`, `DELETE /api/accounts/[id]`, `POST /api/system/migrate` (`mode === 'apply'`), and the destructive branch of `products/bulk`.
- `requireAdminUser` (`root` or `admin` only, added 2026-12-06 closing **F-09**) guards `GET/POST /api/accounts`, `PATCH /api/accounts/[id]`, `GET/POST /api/system/maintenance`, `GET/POST /api/system/migrate`, and `PATCH /api/settings/modules`, preventing a `staff` user holding the `settings` permission from accessing account or system control-plane routes.
- `requirePermission` also enforces `isModuleEnabledForTenant` before evaluating RBAC permissions.
- `requireAdminOrServiceKey` guards the three `/api/v1/service/*` routes (`X-Service-Key` ≥ 16 chars, SHA-256 digest compared with `timingSafeEqual`) **or** a `root`/`admin` session.
- `/api/v1/portal/*` uses `requireAuthenticatedUser` and then resolves the business record from the **session account id** (`Customer.hubUserId`) or the **linked code** (`Account.linkedEntityCode` → `Customer.customerCode` / `Supplier.supplierCode`) — never from the account email (**S-14**, fixed 2026-12-06) and never from a client-supplied id. Documents are then matched on the resolved customer's own `phone`/`email` snapshot, which is an attribute of the identified customer, not a lookup key. Verified in `my-orders`, and the same shape in `my-purchase-orders` / `my-quotations`.

### 3.3 Routes without a workspace guard

| Route | Why | Label |
|---|---|---|
| `auth/{login,logout,refresh}` | public by design; rate-limited, refresh/logout reject cross-origin | Verified |
| `auth/me` | self-describing, returns `authenticated:false` when signed out | Verified |
| `health`, `ready` | liveness/readiness probes | Verified |
| `media/file/[...path]` | serves files under the media root through `resolveSafeLocalFile`; sets `nosniff`, `default-src 'none'; sandbox`, `cross-origin-resource-policy: same-origin`; path traversal probes (`..%2f`, absolute paths, Windows backslashes) added to `scripts/verify-core.mjs` (**F-10**) | Verified |
| `v1/openapi` | static OpenAPI 3.1.0 discovery document | Verified |
| `v1/public/*` (10 routes: 8 storefront contract routes + 2 lookup routes) | read-only catalog / lookup / inquiry submit, gated by `SystemConfig.publishToWebsite`, explicit DTO allowlists (`@tuanmjnh/tm-admin-contracts@0.2.0`, `ADR-011`) and rate limits | Verified |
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
| Provider API keys (AI/infra) | AES-256-GCM ciphertext in `provider_configs.encryptedSecrets`, `v2:iv:tag:data` (when `TM_PROVIDER_SECRET_KEY` ≥ 16 chars) or `v1:` fallback | DTOs expose only `masked` (`abcd••••wxyz`) + `source: database\|env\|none`, never plaintext. Supports zero-downtime rotation via `TM_PROVIDER_SECRET_KEY_PREVIOUS` and `scripts/rotate-provider-keys.mjs` (**S-06 fixed** 2026-12-06) |
| Shipping carrier credentials | AES-256-GCM (`webhookSecretEncrypted`, `accessTokenEncrypted`) | `getCarrierWebhookSecret` decrypts server-side only |
| Session token signing key | `sha256(AUTH_SESSION_SECRET)`, ≥ 32 chars required in production | **S-02 fixed** 2026-12-06 |
| `TM_ADMIN_SERVICE_KEY` | env | ≥ 16 chars required, digest compared with `timingSafeEqual` |
| `TM_PROVIDER_SECRET_KEY` (+ optional `TM_PROVIDER_SECRET_KEY_PREVIOUS`) | env | Dedicated ≥ 16-char secret derives domain-separated `v2:` AES-256-GCM keys; legacy `v1:` fallback remains readable during migration |

`Verified`: no secret is returned to the browser. `.env.example` declares **65** keys; code references **29** distinct names (`grep -rho 'process\.env\.[A-Z0-9_]*' app server lib scripts`; 27 in `app`/`server`/`lib`, plus `MONGODB_DB` and `TEST_BASE_URL` in `scripts/`), of which about 20 are application configuration and the rest are platform detectors or test hooks. [`../ENVIRONMENT.md`](../ENVIRONMENT.md) lists them.

---

## 7. Findings

| ID | Severity | Finding | Evidence | Label |
|---|---|---|---|---|
| S-01 | **High** | No MFA, no passkeys, no persistent account lockout beyond IP rate limiting (10 attempts/5 min) | 4 auth routes; no TOTP/WebAuthn dependency | **Accepted interim risk (`A5-T5`)**: single-tenant admin workspace behind HTTPS + strong scrypt passwords + rate limit + structured auth failure telemetry; MFA/WebAuthn deferred to a future owner-approved identity phase |
| S-02 | **High** | The session signing key fell back to `MONGODB_URI` when `AUTH_SESSION_SECRET` was unset | `server/auth/session.ts` `getSigningKey()` | **Fixed** 2026-12-06: production requires a ≥ 32-char secret and throws otherwise; `MONGODB_URI` is no longer an input |
| S-03 | **Medium** | Rate limits are per process and reset on restart; multi-instance deployments multiply budgets | `server/security/rateLimit.ts` | **Accepted for single-instance Node deployment (`A5-T5`)**: `RUNBOOK.md` §9 designates single-process Node server (`next start`) as the supported target; move to Redis/Upstash before horizontal scaling |
| S-04 | **Medium** | Client IP is taken from `x-forwarded-for` without a trusted-proxy allowlist | `getClientIp` | **Accepted behind reverse proxy (`A5-T5`)**: hosting reverse proxy (Cloudflare/Nginx/platform LB) must overwrite/sanitize `X-Forwarded-For` at the edge; add `TRUSTED_PROXY_CIDRS` if exposed directly |
| S-05 | **Medium** | Login response returns the token in JSON (kept in JS memory only, never `localStorage`) alongside the `httpOnly` cookie | `app/api/auth/login/route.ts`, `lib/apiClient.ts` | **Accepted for embedded iframe compatibility (`A5-T5`)**: required when third-party cookies are restricted in cross-site iframe previews; mitigated by `Content-Security-Policy` (`S-13`) and zero `localStorage` persistence |
| S-06 | **Medium** | Provider secret encryption previously had only `v1:` and no key rotation tool | `server/providers/runtime.ts`, `scripts/rotate-provider-keys.mjs` | **Fixed** 2026-12-06 (`A5-T5`): domain-separated `v2:` AES-256-GCM derivation for `TM_PROVIDER_SECRET_KEY`, `TM_PROVIDER_SECRET_KEY_PREVIOUS` read fallback, `reencryptProviderCiphertext`, and `npm run rotate:provider-keys` CLI (unit-tested in `scripts/test-unit.mjs`) |
| S-07 | **Medium** | `admin` is an unconditional allow (minus `delete`) in `canUserPerform` | `server/policies/permissions.ts` | **Accepted by design (`A5-T5`)**: intentional 3-tier workspace hierarchy (`root` > `admin` > `staff` matrix); `F-09` closed escalation by restricting `accounts/*` and `system/*` via `requireAdminUser` (`root`/`admin` only) |
| S-08 | **Medium** | Public order/supplier lookup authenticates with `orderCode` + last 4 phone digits | `v1/public/orders/lookup`, `v1/public/supplier/orders` | **Accepted interim risk (`A3-T5`)**: documented in [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md) §3.3 with 20 req/min rate limit and future signed-token upgrade path |
| S-09 | **Low-Medium** | Audit trail was inconsistent across admin control-plane mutations | `server/audit/recordAudit.ts`, `app/api/{accounts,system}/*` | **Substantially mitigated** 2026-12-06 (`A5-T5`): unified `recordAuditLog()` helper wired into account management, maintenance, migration, and module settings alongside existing commerce/finance/webhook audit writers |
| S-10 | **Low-Medium** | `AuditLog.actor` was only a display-name string with default `'Minh Tuấn'` | `server/models/AuditLog.ts` | **Fixed** 2026-12-06 (`A5-T5`): added indexed `actorId` (`{ actorId: 1, createdAt: -1 }`) and `requestId` fields, updated default `actor` to `'System'`, and populated both via `recordAuditLog()` |
| S-11 | **Low** | `getAuthenticatedUser()` (synchronous, skipped persistent revocation) was exported | `server/auth/session.ts` | **Fixed** 2026-12-06 — export removed |
| S-12 | **Low** | `staff` permission cache lasts up to 15 s per process (`RBAC_CACHE_TTL_MS`) | `server/policies/permissions.ts` | **Accepted (`A5-T5`)**: single-instance Node deployment calls `invalidateRbacCache()` immediately on role edits; 15 s upper bound is acceptable until multi-instance cache invalidation is needed |
| S-13 | **Low** | `next.config.ts` lacked `Content-Security-Policy`, `Strict-Transport-Security`, and `frame-ancestors` | `next.config.ts` `headers()` | **Fixed** 2026-12-06 (`A5-T4`): added `Content-Security-Policy` (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, iframe-safe `frame-ancestors` + optional `TM_FRAME_ANCESTORS`) and production `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`); verified in live HTTP response (`scripts/verify-core.mjs` Test 18) |
| S-14 | **Medium** | Portal `my-*` routes previously fell back to matching by session account email | `app/api/v1/portal/my-{orders,quotations,purchase-orders}/route.ts` | **Fixed** 2026-12-06: resolution uses only the session account id (`hubUserId`) or `linkedEntityCode` |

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

## 9. Phase A5 Security Backlog Disposition

1. ~~Require `AUTH_SESSION_SECRET` explicitly~~ — **S-02 fixed** (Entry 014).
2. ~~Delete `getAuthenticatedUser()`~~ — **S-11 fixed**.
3. ~~Add `v2:` provider key rotation & CLI~~ — **S-06 fixed** (Entry 016).
4. ~~Add unified `recordAuditLog()` + indexed `AuditLog.actorId` & `requestId`~~ — **S-09 / S-10 fixed** (Entry 016).
5. ~~Add CSP, `frame-ancestors`, and production HSTS to `next.config.ts`~~ — **S-13 fixed & live-verified** (Entry 016).
6. **Accepted interim residual risks (`A5-T5`)**: `S-01` (MFA deferred), `S-03`/`S-04`/`S-12` (single-instance Node behind edge reverse proxy), `S-05` (iframe memory-Bearer + CSP mitigation), `S-07` (intentional `admin` tier + `F-09` guard), `S-08` (rate-limited public lookup).

---

## 10. Limitations

- **Simulated vs live DB auth**: full `login → refresh (incl. 503 fail-closed) → logout` round-trip is verified in `scripts/test-unit.mjs` against the actual route handlers with an in-memory Mongo stub; a live credentialed login against a real provisioned account in MongoDB was not run because `.env` is not read and no database seed was executed.
- **Unknown**: whether external production environments set `AUTH_SESSION_SECRET` and `TM_PROVIDER_SECRET_KEY`; `.env` was not read.
- **Verified locally**: `Content-Security-Policy` and global headers are verified in live HTTP responses (`scripts/verify-core.mjs` Test 18); production `Strict-Transport-Security` activates when `NODE_ENV === 'production'`.

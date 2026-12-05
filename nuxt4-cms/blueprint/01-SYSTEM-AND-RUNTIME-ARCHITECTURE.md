# 01 — System Processing & Runtime Architecture

> **Source Reference (`nuxt4-cms`)**: `server/middleware/0.mongodb.ts`, `server/middleware/1.auth.ts`, `server/plugins/0.config.ts`, `server/plugins/1.cacheBust.ts`, `server/services/{auth,user,session,route,config,history}.service.ts`, `server/modules/{totp,webauthn}/*`, `server/utils/*`.
>
> **Target Goal (`tm-admin`)**: Replace inline Next.js route-handler logic and client-side god-component orchestration with a deterministic, Node.js-runtime layered architecture that preserves every `nuxt4-cms` operational guarantee.

---

## 1. Execution Model & Strict Boundaries

1. **Node.js Server Runtime Only**:
   - Every API route (`app/api/**/route.ts`) MUST declare `export const runtime = 'nodejs'; export const dynamic = 'force-dynamic';`.
   - Static export (`output: 'export'`) is prohibited.
   - All `server/**` modules MUST import `'server-only'` at line 1 and pass `pnpm run check:boundary`.
2. **4-Layer Backend Architecture** (matching `nuxt4-cms`'s strict `api → services → models` flow):

```text
HTTP Request (NextRequest)
  │
  ▼
[1. Edge/Middleware Layer]       middleware.ts (canonical path redirects, security headers)
  │
  ▼
[2. API Transport Layer]         app/api/**/route.ts
  │                              - Generate/propagate X-Request-Id
  │                              - Rate limiting (sliding window IP/user)
  │                              - Auth + RBAC guard (requireWorkspacePermission / service key / portal)
  │                              - Parse + Zod v4 validation
  │                              - Call Service -> Serialize DTO -> Set Cache-Control & X-Request-Id
  ▼
[3. Domain Service Layer]        server/services/*.service.ts
  │                              - Pure TypeScript business rules (framework-agnostic; no NextRequest)
  │                              - Cross-module orchestration & MongoDB transactions
  │                              - Counter code generation, audit logging, notification dispatch
  ▼
[4. Data & Adapter Layer]        server/models/*.ts + server/modules/* + server/providers/*
                                 - Mongoose 9 schemas, atomic conditional updates, encrypted credentials
```

> **Current Gap in `tm-admin` to Fix**: Today `app/api/orders/route.ts`, `app/api/purchasing/[id]/receive/route.ts`, and `app/api/quotations/[id]/convert/route.ts` contain 200–360 lines of inline Mongoose queries, stock calculations, and finance writes. Extract all business rules into `server/services/*.service.ts` (mirroring `nuxt4-cms/server/services/`) so HTTP handlers stay thin (<80 lines) and workflows can be reused across Admin API, POS, Portal API, Webhooks, and Maintenance tasks.

---

## 2. Authentication, Multi-Mode Sign-In & Session Lifecycle

### 2.1. Authentication Modes (Priority & Coexistence)
`tm-admin` integrates three authentication modes in `server/auth/`:
1. **TM-Hub SSO (`server/auth/tmHub.ts`)**: When `TM_HUB_BASE_URL`, `TM_HUB_APP_ID`, and `TM_HUB_APP_SECRET` are configured, `/login` prioritizes **Continue with TM-Hub SSO** (`GET /api/auth/hub-callback`) and locks local first-run setup.
2. **Server Passcode Override (`ADMIN_PASSCODE`)**: Constant-time SHA-256 verification for emergency/local admin access.
3. **Standalone Account Auth (`Account` model + `scrypt`)**:
   - Passwords hashed with Node.js `crypto.scryptSync` + 16-byte random salt, verified via `crypto.timingSafeEqual`.
   - Legacy `nuxt4-cms` `$2a$`/`$2b$` `bcrypt` hashes verified transparently via `bcryptjs` fallback on login and immediately upgraded to `scrypt`.
   - First-run admin claim (`POST /api/auth/setup`) locks permanently once an `admin`/`root` account exists or `ADMIN_PASSCODE`/`TM_HUB_*`/`ENFORCE_WORKSPACE_AUTH=true` is set.
   - Portal self-registration (`POST /api/auth/register-portal`) strictly restricts `role` to `'customer' | 'supplier'` and verifies `linkedEntityCode` ownership.

### 2.2. Memory-Only Bearer Tokens + Device Session Tracking (`UserSession` Parity)
- **Source (`nuxt4-cms`)**: `server/models/UserSession.ts` + `server/services/session.service.ts` + `server/services/user.service.ts` (`sessionStatusCache`, `ua-parser-js` device parsing, TTL expiry `{ expires: 0 }`).
- **Target Optimization in `tm-admin`**:
  - Keep HMAC-SHA256 Bearer tokens strictly in React memory (`AuthProvider.tsx` + `lib/apiClient.ts`) with `RevokedSession` (`jti`) blacklist.
  - Persist active device sessions in `user_sessions` (`UserSession` model: `accountId`, `jti`, `deviceId`, `deviceType` `pc|mobile|tablet|web`, `userAgent`, `browser`, `os`, `ip`, `deviceName`, `lastActiveAt`, `expiresAt` TTL index, `isActive`, `revokedAt`).
  - Maintain a short-lived RAM cache (`sessionStatusCache`, 15–30s TTL) so revoking a specific device from **Profile → Active Sessions** takes effect immediately.
  - Endpoints to port from `nuxt4-cms/server/api/auth/profile/sessions/`:
    - `GET /api/auth/sessions` — list current user's active devices.
    - `PATCH /api/auth/sessions/[id]` — rename trusted device.
    - `DELETE /api/auth/sessions/[id]` or `DELETE /api/auth/sessions?scope=others` — revoke single or all other sessions.

### 2.3. MFA Parity: TOTP 2FA & WebAuthn Passkeys (`nuxt4-cms` → `tm-admin`)
`nuxt4-cms` provides production MFA modules in `server/modules/totp/` and `server/modules/webauthn/` that should be ported directly into `tm-admin/server/auth/`:
1. **TOTP Authenticator (`otplib` + `qrcode`)** — source: `nuxt4-cms/server/modules/totp/{encryption,totp,service}.ts` & `server/api/auth/totp/*`:
   - `POST /api/auth/totp/setup` → generates secret, encrypts secret with AES-256-GCM (`server/providers/runtime.ts`), returns QR data URI (`otpauth://...`).
   - `POST /api/auth/totp/verify` → verifies 6-digit code, enables `totpEnabled`, generates 8 single-use recovery codes (stored as SHA-256 hashes, compared via `timingSafeEqual`).
   - `POST /api/auth/totp/disable` → requires password + valid TOTP/recovery code.
   - `POST /api/auth/login` → if `account.totpEnabled`, returns `{ requires2fa: true, challengeToken }` (5-minute signed challenge); client completes via `POST /api/auth/totp/login`.
2. **WebAuthn / Passkeys (`@simplewebauthn/server`)** — source: `nuxt4-cms/server/modules/webauthn/{registry,service,utils}.ts` & `server/api/auth/passkey/*`:
   - Store FIDO2 credentials in `webauthn_credentials` (`WebAuthnCredential` model: `accountId`, `credentialId`, `publicKey`, `counter`, `transports`, `deviceName`, `aaguid`, `lastUsedAt`).
   - Store ephemeral registration/auth challenges with 5-min TTL (`ChallengeRegistry` or MongoDB TTL collection for multi-instance serverless safety).
   - Endpoints: `POST /api/auth/passkey/register/{start,finish}`, `POST /api/auth/passkey/login/{start,finish}`, `GET /api/auth/passkey/list`, `DELETE /api/auth/passkey/[id]`.

---

## 3. RBAC & Role-to-Surface Routing

1. **Account Role Surfaces**:
   - `root`: Full access to Admin Workspace (`/`) including permanent hard-delete (`delete`) and system maintenance/seed operations (matches `isRoot` in `nuxt4-cms/server/middleware/1.auth.ts`).
   - `admin`: Full operational CRUD across Admin Workspace (`/`) **except** permanent hard-delete (`delete`), strictly reserved for `root` (`server/policies/permissions.ts`).
   - `staff`: Scoped by `Role.permissions` matrix (`14 modules × 5 actions: view | create | edit | delete | export`) enforced server-side via `requireWorkspacePermission(req, module, action, requestId)`.
   - `customer`: Redirected strictly to `/portal`; zero access to `/api/*` admin routes; scoped to `/api/v1/portal/my-orders`, `/api/v1/portal/my-quotations`.
   - `supplier`: Redirected strictly to `/supplier`; scoped to `/api/v1/portal/my-purchase-orders`.
2. **Permission Cache Invalidation**:
   - `server/policies/permissions.ts` caches `roles` in `global.__tmRbacRoleCache` (`15s` TTL). Every mutation in `/api/roles/*` MUST call `invalidateRbacCache()` immediately.

---

## 4. Caching, Configuration & Cross-App Cache Busting

### 4.1. In-Memory Server Cache Layer (`server/cache/`)
Replicate `nuxt4-cms` `configService` (`server/services/config.service.ts`) and `routeService` (`server/services/route.service.ts`) RAM caching cleanly for Next.js:
- **`SystemConfig` Cache**: Cache singleton `system_configs` (`key: 'primary'`) in `globalThis.__tmConfigCache` (`30s` TTL), invalidated immediately on `PUT /api/settings`.
- **`Language` Cache**: Cache active `languages` list (`60s` TTL), invalidated on `/api/languages` mutations.
- **`Company` Cache**: Cache `companies` (`key: 'primary'`) for `/api/v1/public/bootstrap` (`60s` TTL), invalidated on `PUT /api/settings`.
- **Serverless Safety**: Always pair short RAM TTLs with explicit HTTP `Cache-Control` headers (`s-maxage=60, stale-while-revalidate=300` on `/api/v1/public/*`, `no-store` on all `/api/*` admin & auth routes).

### 4.2. External Website (`TM-Site`) Cache Purge Webhook
Port `nuxt4-cms/server/plugins/1.cacheBust.ts` into a non-blocking Next.js `after()` hook inside `server/services/cacheBust.service.ts`:
- Whenever a mutation modifies public data (`products`, `categories`, `posts`, `pages`, `menus`, `promotions`, `settings`, `languages`), increment `cacheVersion` (`nuxt4-cms/server/utils/cache.ts` parity) and dispatch a signed `POST` to `${TM_SITE_URL}/api/_internal/purge-cache` with affected tags (`['catalog', 'content', 'bootstrap', 'menus']`) inside Next.js `after()` so the admin response is never delayed.

---

## 5. Unified Error Handling, Rate Limiting & Observability

### 5.1. Standardized API Error Contract
Align `tm-admin` responses with `nuxt4-cms`'s `createError({ statusCode, statusMessage, message })` i18n convention:
```ts
export interface ApiErrorPayload {
  error: string;         // Human-readable English fallback for logs/debugging
  statusMessage: string; // i18n error key, e.g. 'error.insufficient_stock', 'error.order_not_found'
  requestId: string;     // Correlation ID matching X-Request-Id header
  details?: Record<string, string[]>; // Zod fieldErrors on 400/422
}
```
- Create `AppError` in `server/errors/appError.ts` + `handleApiError(err, requestId)` wrapper across all `app/api/**/route.ts` handlers.
- Client `apiFetch` translates `payload.statusMessage` via `t(statusMessage)` with fallback to `payload.error`.

### 5.2. Rate Limiting & Abuse Protection
- Keep `server/security/rateLimit.ts` sliding-window IP limiter on auth, inquiry, public lookup, and service routes.
- Port **Cloudflare Turnstile** verification helper (`server/security/turnstile.ts`, matching `nuxt4-cms/server/api/v1/public/commerce/checkout.post.ts`) for `/api/v1/public/inquiries`, `/api/auth/register-portal`, and public guest checkout when `TURNSTILE_SECRET_KEY` is configured.

### 5.3. Structured Logging, Health & Maintenance
- Structured JSON logs (`timestamp`, `level`, `event`, `requestId`, `userId`, `durationMs`, `status`) via `server/observability/logger.ts`.
- Keep `GET /api/health` (liveness) and `GET /api/ready` (live MongoDB ping).
- Keep `GET/POST /api/system/maintenance` (`dry_run_check`, `recalc_stock_status`, `ensure_base_docs`) strictly gated to `root`/`admin` with zero destructive production operations.

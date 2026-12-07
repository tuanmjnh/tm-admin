# Environment Configuration

> Scope: which environment variables `tm-admin` reads, which it only documents, and what happens when they are missing.
> Basis: `grep -rho 'process\.env\.[A-Z0-9_]*' app server lib` plus reading `.env.example` on 2026-12-06 (`tm-admin` @ `d7d04c0`). A live deployment was not inspected: hosted values are `Unknown`.
> Related: [`./audit/MASTER.md`](./audit/MASTER.md) §4 (documentation drift), [`./architecture/AUTH_AND_RBAC.md`](./architecture/AUTH_AND_RBAC.md), [`./deployment/tenant-deployment.md`](./deployment/tenant-deployment.md).

## 1. How configuration is loaded

`next start` / `next dev` load `.env.local`, `.env`, and platform-injected `process.env`. Nothing in the repository validates the environment at boot: each consumer reads `process.env` at call time. Consequently a missing variable produces a request-time error or a degraded feature, never a startup failure — with one deliberate exception, the session signing key (§4).

`.env.example` is the template. It declares **65** keys; the code references **29** distinct names across `app`, `server`, `lib` and `scripts` (27 of them in `app`/`server`/`lib`; `scripts/seed.mjs` adds `MONGODB_DB`, and `scripts/verify-core.mjs` adds `TEST_BASE_URL`). Of those, about 20 are application configuration and the rest are platform detectors or test hooks. The difference is intentional: `.env.example` also lists optional provider and integration credentials that users configure in the Admin UI instead.

## 2. Application configuration actually read by code

| Variable | Required? | Read by | Effect when missing |
|---|---|---|---|
| `MONGODB_URI` | **Required for any live data** | `server/db/mongodb.ts` | `/api/health` reports `database: "unconfigured"`, `/api/ready` returns 503, login returns 503, API reads return 503 |
| `MONGODB_DB_NAME` | Optional | `server/db/mongodb.ts` | Database name comes from the URI |
| `MONGODB_DB` | Optional (**not in `.env.example`**) | `scripts/seed.mjs` only (fallback for the seed CLI's database name) | The seed CLI falls back to `MONGODB_DB_NAME`; the app itself never reads it — drift, see §7 |
| `MONGODB_AUTH_SOURCE` | Optional | `server/db/mongodb.ts` | Driver default (`admin` for Atlas-style URIs) |
| `REDIS_URL` | Optional | `server/cache/redisClient.ts`, `server/security/rateLimit.ts`, `server/policies/permissions.ts`, `server/modules/registry.ts`, `server/events/realtimeBus.ts` | Falls back automatically to single-process in-memory sliding-window rate limits, L1 RBAC/Module cache, and local SSE pub/sub |
| `AUTH_SESSION_SECRET` | **Required in production, ≥ 32 chars** | `server/auth/session.ts` | Production: throws (fail closed). Development: derived dev key |
| `APP_URL` | Recommended | metadata / canonical links | Relative metadata; canonical URLs may be wrong |
| `TM_TENANT_CODE` | Optional (default `default`) | tenant branding resolver | `public/tenants/default/` assets |
| `CONTACT_EMAIL` | Optional | legal pages | Page renders without a contact address |
| `TM_PROVIDER_SECRET_KEY` | Recommended | `server/providers/runtime.ts` | Falls back to `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI`; rotating whichever was used makes stored provider secrets undecryptable |
| `TM_ADMIN_SERVICE_KEY` | Optional | `server/auth/guard.ts` | `/api/v1/service/*` accepts only `root`/`admin` sessions; must be ≥ 16 chars to be accepted |
| `TM_SITE_ALLOWED_ORIGINS` | Optional | public API CORS | No storefront origin is allowed |
| `CLOUDINARY_URL` | Optional | media provider env fallback | Cloudinary must be configured in the Admin UI or another storage is used |
| `SEED_ROOT_EMAIL` / `_USERNAME` / `_NAME` / `_PASSWORD` | Optional | `server/auth/bootstrap.ts`, `scripts/seed.mjs` | No root account is auto-provisioned; `_PASSWORD` must be ≥ 8 chars |
| `SEED_ADMIN_EMAIL` / `_USERNAME` / `_NAME` / `_PASSWORD` | Optional | same | No admin account is auto-provisioned; an admin spec colliding with root is ignored |
| `PORT` | Platform | `next start` | Next.js default 3000 |
| `NODE_ENV` | Platform | signing-key policy, MongoDB diagnostics | Treated as development locally; production behaviour requires `NODE_ENV=production` |

Platform/CI detectors (no configuration action needed): `VERCEL`, `NETLIFY`, `CF_PAGES`, `WORKERS_CI`, `AWS_LAMBDA_FUNCTION_NAME`. Test hook: `TEST_BASE_URL` (only `scripts/verify-core.mjs`).

Important: `SEED_ROOT_*` and `SEED_ADMIN_*` are not only for the offline seed CLI. `ensureEnvBootstrapAccounts()` runs on the first login and idempotently creates those accounts if they are missing, so leaving them set in production keeps the bootstrap available. It never overwrites an existing account or resets a password.

## 3. Variables declared in `.env.example` but not read by code

Sections 5–8 of `.env.example` list credentials for AI providers, object storage, email delivery, web push and Google. The code reads only `CLOUDINARY_URL` directly; every other provider credential is expected to be stored encrypted in MongoDB through Settings → Providers, or resolved by a package (`@tuanmjnh/tm-*`) at runtime.

Therefore, for the provider lists:

- Setting them in the environment is supported as a fallback, not required.
- Absence never breaks the build.
- Whether a given package actually consults a given variable was **not** verified in this pass; treat each as `Not tested` until the consuming package is read.

## 4. Session secret policy (changed 2026-12-06)

`getSigningKey()` in `server/auth/session.ts`:

1. `AUTH_SESSION_SECRET` ≥ 32 characters → `sha256(secret)` is the HMAC key.
2. Otherwise, `NODE_ENV=production` → **throws**. Every auth route and every guarded API fails closed rather than signing with a weak or rotating key.
3. Otherwise (development) → `sha256('tm-admin-dev:<cwd>')`.

Generate the secret with a password manager or `openssl rand -base64 48`. Rotating it invalidates all existing sessions; that is the intended effect. The previous `MONGODB_URI` fallback was removed (`S-02`).

`TM_PROVIDER_SECRET_KEY` protects AES-256-GCM provider secrets at rest (`v1:iv:tag:data`). Set it explicitly; do not rely on the fallback chain, and never rotate it without re-encrypting stored provider credentials.

## 5. Missing-variable behaviour summary

| Missing | Observable result |
|---|---|
| `MONGODB_URI` | Health: `database: "unconfigured"`; ready: 503; login: 503; data APIs: 503 |
| `AUTH_SESSION_SECRET` (production) | 500 on any auth or guarded route, with a server-side error naming the variable |
| `TM_PROVIDER_SECRET_KEY` | Provider secrets encrypted under a fallback key; rotating that fallback makes them unreadable |
| `TM_ADMIN_SERVICE_KEY` | Machine clients to `/api/v1/service/*` get 401; admin sessions still work |
| `TM_SITE_ALLOWED_ORIGINS` | Browser calls from the storefront origin are rejected by CORS |
| `SEED_*` | No bootstrap accounts; sign-in is impossible until an account exists in MongoDB |
| `REDIS_URL` | Single-process memory is used for rate limits, RBAC/Module caches, and SSE events |

## 6. Local development

```bash
cp .env.example .env.local
# then set at minimum:
#   MONGODB_URI=...
#   AUTH_SESSION_SECRET=<32+ random chars>
#   SEED_ROOT_EMAIL=...  SEED_ROOT_PASSWORD=...
pnpm dev
```

`.env.example` intentionally ships with empty values and no placeholder secrets. Do not commit `.env.local`.

## 7. Known drift

| Item | Detail |
|---|---|
| `MONGODB_DB` | Read by `scripts/seed.mjs`, absent from `.env.example`; the application does not read it |
| `.env.example` size | 65 declared keys vs ~20 application variables read; the rest are optional provider fallbacks |
| `../migration/05-env-deployment-inventory.md` | Still lists `TM_HUB_*`, `ADMIN_PASSCODE`, `ENFORCE_WORKSPACE_AUTH`, `NEXT_PUBLIC_*`; `grep` across `app server lib` finds none of them |
| No schema validation | Nothing rejects an unknown or misspelled key; a typo silently disables a feature |
| Hosted values | Not inspected; the deployment platform's secret store is the source of truth for a running instance |

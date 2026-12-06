# TM-Admin Operations Runbook

> Scope: how to install, start, probe, seed, rotate secrets and recover a running `tm-admin` instance.
> Basis: `package.json`, `next.config.ts`, `open-next.config.ts`, `netlify.toml`, `app/api/health/route.ts`, `app/api/ready/route.ts`, `server/db/mongodb.ts`, `server/auth/session.ts`, `scripts/seed.mjs --help`, `scripts/verify-core.mjs`, read on 2026-12-06 at `tm-admin` `9f1ca8e`.
> Related: [`../ENVIRONMENT.md`](../ENVIRONMENT.md) (every variable and its failure mode), [`tenant-deployment.md`](./tenant-deployment.md) (runtime shape and required variables), [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md), [`../TESTING.md`](../TESTING.md).
> No step below was executed end-to-end against a live host in this pass. Every command is copied from the repository, but the outcomes are `Not tested` unless a section says otherwise.

## 1. What is verified, and what is not

| Claim | Label |
|---|---|
| Node engine `>=20.9.0`; Netlify config uses Node 22; `pnpm-lock.yaml` is the committed lockfile | `Verified` (files) |
| `next start` serves a Node.js runtime app; API routes declare `runtime = 'nodejs'` | `Verified` (source) |
| `/api/health` returns 200 with `database: connected \| unconfigured`; `/api/ready` returns 200 or 503 from `db.admin().ping()` | `Verified` (source) |
| `pnpm run build` produces a working build with TypeScript + ESLint enabled, and a started instance passes the 27-case live smoke/contract suite | `Verified` (Entries 015–016) |
| Standalone offline unit & security test suite (`pnpm test` / `scripts/test-unit.mjs`) | `Verified` (Entry 016) |
| Netlify deployment | `Not tested` (config present; no deploy exercised) |
| OpenNext / Cloudflare Workers deployment | **`Not supported`** (`A5-T7` — see §9) |
| Migration ledger (`schema_migrations`) & counter reconciliation (`reconcile_counters`) | `Verified` in source (`R-02`/`R-04`); live backup/restore remains platform-managed |

## 2. Prerequisites

- Node.js `>= 20.9.0`, `pnpm` (the lockfile is `pnpm-lock.yaml`; `bun.lock` also exists but pnpm is the project default).
- A MongoDB deployment reachable from the app host. `mongodb+srv://` (Atlas) and single-host `mongodb://` are both supported.
- The environment variables in §3. `.env.example` is the template; it ships with empty values.

Install:

```bash
pnpm install
```

`.npmrc` sets `shamefully-hoist`, `strict-peer-dependencies=false`, `auto-install-peers=true` and `legacy-peer-deps=true`. `next@15.5.29` and `eslint-config-next@15.5.29` are aligned (`F-02` closed in Entry 015).

## 3. Required configuration

Minimum for a working instance (`Verified` behaviour from source):

| Variable | Required | Consequence when missing |
|---|---|---|
| `MONGODB_URI` | Yes for any data | `/api/health` → `database: "unconfigured"`, `/api/ready` → 503, login → 503, data APIs → 503 |
| `AUTH_SESSION_SECRET` | **Yes in production**, ≥ 32 chars | Production throws on every auth and guarded route (fail closed). Development derives `sha256('tm-admin-dev:<cwd>')` |
| `MONGODB_DB_NAME` | Optional | Database name comes from the URI |
| `APP_URL` | Recommended | Canonical/metadata URLs may be wrong |
| `TM_PROVIDER_SECRET_KEY` | Recommended (≥ 16 chars) | Enables domain-separated `v2:` AES-256-GCM encryption for provider secrets. Without it, encryption falls back to `v1:` derived from `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI` |
| `TM_PROVIDER_SECRET_KEY_PREVIOUS` | Only during key rotation | Allows decrypting previously encrypted `v2:`/`v1:` provider secrets while re-encrypting rows to the active `TM_PROVIDER_SECRET_KEY` (`S-06`, see §6) |
| `TM_ADMIN_SERVICE_KEY` | Only for `/api/v1/service/*` machine clients | Those routes accept only `root`/`admin` sessions; keys shorter than 16 chars are rejected |
| `TM_SITE_ALLOWED_ORIGINS` | Only for browser storefront calls | No storefront origin is allowed by CORS |
| `TM_FRAME_ANCESTORS` | Optional | Space-separated extra origins appended to the `Content-Security-Policy` `frame-ancestors` directive |

Set `NODE_ENV=production` on a real deployment; the session-key policy and MongoDB diagnostics both branch on it. Generate the secret with `openssl rand -base64 48`. Never prefix a secret with `NEXT_PUBLIC_`.

## 4. First deployment (Node server)

```bash
pnpm install
pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary   # gate, see ../TESTING.md
pnpm run build
pnpm run start                                                      # next start, PORT or 3000
```

`next.config.ts` sets `typescript.ignoreBuildErrors = false` and runs ESLint during `next build` (`F-02` closed). Also run `pnpm run check:all` (`tsc`, `eslint .`, `check:boundary`, and `scripts/test-unit.mjs`) before shipping.

### 4.1 Creating the first account

There is no sign-up page. An account must exist before anyone can sign in, and two paths create one:

1. **Seeding CLI** (writes to the database):

   ```bash
   pnpm run seed:dry                 # --mode=dry_run: prints the plan, writes nothing
   pnpm run seed:core                # core system data + root and admin accounts
   pnpm run seed                     # standard office_tech dataset + both accounts
   ```

   Credentials come from `SEED_ROOT_EMAIL` / `SEED_ROOT_USERNAME` / `SEED_ROOT_PASSWORD` and `SEED_ADMIN_*`, or from `--root-email=…` style flags. Passwords must be ≥ 8 chars. `root` has Seed Studio and permanent delete; `admin` does not (`Verified` from `scripts/seed.mjs --help`).

2. **Bootstrap on first login**: `ensureEnvBootstrapAccounts()` reads `SEED_ROOT_*` / `SEED_ADMIN_*` and idempotently creates missing accounts. It never overwrites an existing account or resets a password, so leaving the variables set keeps the bootstrap available — treat them as production credentials.

Neither path was executed in this pass (`Not tested`).

### 4.2 Start-up order

1. Configure environment (§3).
2. `pnpm run build`.
3. `pnpm run start`.
4. `GET /api/health` until `database` is `connected`.
5. `GET /api/ready` until 200.
6. Sign in at `/login` with the seeded root account.

## 5. Health, readiness and log signals

| Endpoint | Semantics | Use as |
|---|---|---|
| `GET /api/health` | Always 200 while the process serves. `ok: true`, `service: "tm-admin"`, `database: "connected" \| "unconfigured"`, `databaseStatus: "connected" \| "unreachable" \| "unconfigured"`, `databaseConfigured`, `requestId`, `timestamp`. `databaseReason` only when `NODE_ENV !== 'production'` | **Liveness** |
| `GET /api/ready` | 200 only when `conn.db.admin().ping()` succeeds; otherwise 503 with `ready: false`, `database: unavailable \| error` | **Readiness** |

Both set `Cache-Control: no-store` and `X-Request-Id`; neither exposes the URI or credentials. Point the deployment platform's liveness probe at `GET /api/health` and readiness probe at `GET /api/ready` (`A5-T3`).

Structured JSON observability (`server/observability/logger.ts`, `A5-T3`):
- Authentication routes (`POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`) emit single-line JSON logs with `ts`, `level`, `service: "tm-admin"`, `requestId`, `event` (`auth.login.succeeded`, `auth.login.invalid_credentials`, `auth.login.inactive`, `auth.login.rate_limited`, `auth.refresh.succeeded`, `auth.refresh.account_lookup_failed`, `auth.logout.succeeded`), and in-process counters (`recordAuthMetric`).
- Passwords, tokens, secrets, cookies, `AUTH_SESSION_SECRET`, `TM_PROVIDER_SECRET_KEY*`, and `mongodb(+srv)://` URIs are automatically redacted before serialization.

MongoDB log lines are redacted (`mongodb(+srv)://…` → `[REDACTED_URI]`) and classified as `unconfigured` / `loopback_unreachable` / `auth_failed` / `timeout_or_network` / `invalid_uri` / `unknown` — use `databaseReason` on a non-production instance to pick the playbook in §7.

A loopback URI (`mongodb://127.0.0.1`, `localhost`, `::1`) is TCP-probed with a 400 ms timeout before connecting, with a 60 s cooldown after a failure; remote hosts use a 15 s cooldown. Expect a brief 503 after a database restart even though the process is healthy.

## 6. Secret rotation

| Secret | Action | Impact |
|---|---|---|
| `AUTH_SESSION_SECRET` | Replace, redeploy/restart | All sessions are invalidated immediately; every user signs in again. This is the intended effect and the documented way to force a global logout |
| `TM_PROVIDER_SECRET_KEY` | Two-step online rotation (`S-06`): 1) Move the old key into `TM_PROVIDER_SECRET_KEY_PREVIOUS` and set the new ≥ 16-char key in `TM_PROVIDER_SECRET_KEY`; 2) Deploy/restart so reads continue decrypting existing `v1:`/`v2:` ciphertexts while writes emit `v2:`; 3) Run `pnpm run rotate:provider-keys -- --dry-run` and then `pnpm run rotate:provider-keys -- --apply` to re-encrypt `provider_configs.encryptedSecrets` in place; 4) Remove `TM_PROVIDER_SECRET_KEY_PREVIOUS` and restart | Zero downtime when following the two-step procedure; without `TM_PROVIDER_SECRET_KEY_PREVIOUS`, stored secrets cannot be decrypted and must be re-entered in Settings → Providers |
| `TM_ADMIN_SERVICE_KEY` | Replace, then update machine clients | `/api/v1/service/*` requests with the old key get 401 |
| `MONGODB_URI` / `MONGODB_DB_NAME` | Replace, restart | The app reads them per request; a changed URI clears the loopback probe state |

Rotate by updating the platform secret store and restarting; there is no in-app rotation UI. The `v1 → v2` encryption/rotation primitives are unit-tested in `scripts/test-unit.mjs`; live database rotation with `scripts/rotate-provider-keys.mjs --apply` has not been executed against production data (`Not tested` live).

## 7. Incident playbooks

| Symptom | Likely cause | First checks | Action |
|---|---|---|---|
| `/api/health` 200 but `/api/ready` 503 | Database unreachable, credentials rejected, IP not allow-listed | `databaseStatus`, `databaseReason` (non-production), MongoDB log line | Fix URI/allow-list/auth; readiness recovers on the next request after the cooldown |
| Every page 200, every API 503 | `MONGODB_URI` missing | `database: "unconfigured"` | Set the variable and restart |
| Login and every guarded API return 500 | `AUTH_SESSION_SECRET` missing or shorter than 32 chars in production | Server log naming the variable | Set a ≥ 32-char secret and restart |
| All users logged out unexpectedly | Secret rotated or `cwd`-derived dev key changed (dev only) | Deployment/secret history | Expected after rotation; otherwise restore the previous secret |
| `/api/v1/service/*` returns 401 for a machine client | Missing/rotated `TM_ADMIN_SERVICE_KEY`, or key < 16 chars | Compare configured key | Re-issue and update the client |
| Provider calls fail with decryption errors | `TM_PROVIDER_SECRET_KEY` rotated or its fallback changed | Whether the fallback chain value changed | Restore the previous key or re-enter credentials |
| Storefront browser calls blocked by CORS | `TM_SITE_ALLOWED_ORIGINS` missing or wrong | Response headers on the failing call | Add the exact origin, redeploy |
| Login returns 429 | Rate limit: 10 attempts / 5 min per client | Request pattern | Wait for the window; investigate the source |

Auth rate limits (`Verified` in source): login 10/5 min, refresh 20/5 min, logout 30/1 min, `/api/auth/me` 120/1 min.

## 8. Rollback

- **Code**: redeploy the previous build artifact and restart. There is no version endpoint and no blue/green setup in the repository.
- **Database**: no automated rollback exists. `scripts/seed.mjs --purge-seeded` deletes only documents tagged `_seedTag='tm-admin-seed'` on non-core collections; it is not a general restore and must not be used to "undo" production data.
- **Migrations & ledger (`R-02`)**: `GET /api/system/migrate` (admin-guarded) returns recent applied entries from the `schema_migrations` ledger (`SchemaMigration`, model #34). `POST /api/system/migrate` with `mode === 'apply'` (root-guarded) records a SHA-256 checksummed ledger entry in `schema_migrations` and writes an `AuditLog` entry with `actorId` and `requestId`. Still rehearse on a database copy before running against production.
- **Counter reconciliation (`R-04`)**: `POST /api/system/maintenance` (admin-guarded) supports `action: "reconcile_counters"` with `{ dryRun: true | false }` to inspect or repair `Role.memberCount` (from active `accounts`) and `Customer.totalSpent` (from non-cancelled `orders`), recording an `AuditLog` entry when applied.
- **Snapshots**: `/api/system/snapshot` (GET/POST, root-guarded, `Verified` by source) can capture data, but the restore path was not exercised (`Not tested`).

Backups are the hosting platform's responsibility (for Atlas, its own snapshot schedule). Nothing in this repository schedules or verifies a backup (`Unknown`).

## 9. Deployment targets

| Target | Evidence | Status |
|---|---|---|
| Node server (`next start`) | `package.json` `start`, Node runtime API routes, verified `next build` + 27-case live suite | **Recommended & verified locally** |
| Netlify | `netlify.toml` (`@netlify/plugin-nextjs`, Node 22, `npm run build`) | Config present; `Not tested` |
| Cloudflare Workers via OpenNext | `open-next.config.ts` (`@opennextjs/cloudflare` / `wrangler`) | **`Not supported` (`A5-T7`)**. Every API route declares `runtime = 'nodejs'` and depends on native Node `crypto.scrypt`, TCP MongoDB/Mongoose connection pools, and local filesystem media paths. No `wrangler` config is committed and no Workers deployment has been verified — deploy `tm-admin` on a Node.js server instead |

For every target: keep the app on the Node runtime, keep `MONGODB_URI` and `AUTH_SESSION_SECRET` in the platform secret store, and point the platform health check at `/api/health` (liveness) and `/api/ready` (readiness).

## 10. Not covered here

- HTTPS/TLS, DNS, WAF and custom domains (platform concerns).
- Zero-downtime rollout, autoscaling and connection-pool sizing beyond the built-in limits (`maxPoolSize` 10, or 3 when a serverless detector is set; `serverSelectionTimeoutMS` 10 s; `socketTimeoutMS` 20 s).
- Data retention, PII handling and audit-log shipping.
- Restoring a database; no procedure exists in the repository.

# Testing and Verification

> Scope: what can be checked today in `tm-admin`, how to run it, what it proves, and what it does not.
> Basis: `package.json`, `scripts/check-client-boundary.mjs`, `scripts/verify-core.mjs`, repository file listing, read on 2026-12-06 at `tm-admin` `9f1ca8e`.
> Related: [`deployment/RUNBOOK.md`](./deployment/RUNBOOK.md), [`audit/MASTER.md`](./audit/MASTER.md) §8, [`ENVIRONMENT.md`](./ENVIRONMENT.md).

## 1. Current state

| Layer | Exists | Status |
|---|---|---|
| Static gate: `tsc --noEmit`, `eslint .`, client/server boundary | Yes | **Verified** — exit 0 on 2026-12-06 (111 files scanned, 0 boundary violations) |
| Live smoke test: `scripts/verify-core.mjs` (25 `node:test` cases) | Yes | **Not tested** — requires a running server; it has never been reported green in this repository |
| Unit tests for models, policies, validators | No | Missing (`F-05`) |
| Integration tests against a real MongoDB | No | Missing |
| End-to-end/UI tests (Playwright, etc.) | No | Missing |
| CI workflow | No `.github/` in `tm-admin` | Missing |

So the only guarantees today are: the code type-checks, lint is clean, no client module imports server-only code, and the smoke script's assertions describe intended behaviour. Nothing has been executed against a live instance in A1.

## 2. The mandatory gate

```bash
pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary
```

Or the equivalent single script:

```bash
pnpm run check:all        # tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs
```

| Step | What it actually checks |
|---|---|
| `tsc --noEmit` | The whole project at `strict`, no emit. `next.config.ts` also sets `typescript.ignoreBuildErrors = false`, so `pnpm run build` repeats this check |
| `eslint .` | `eslint.config.mjs` (flat config). **Not** part of the build: `next.config.ts` sets `eslint.ignoreDuringBuilds = true`, so only this command enforces lint |
| `check:boundary` | Scans `components/`, `lib/` and every non-API file under `app/` (skipping `node_modules` and `.next`) for: `mongoose` imports, `@/server/*` imports, `node:crypto`, and direct reads of `process.env.MONGODB_URI`, `TM_HUB_APP_SECRET`, `ADMIN_PASSCODE`, `TM_ADMIN_SERVICE_KEY` |

Notes:

- The boundary check is a regex scanner, not a module resolver: a re-export chain or a dynamic `import()` of server code is not detected. It is a cheap guard, not a proof.
- `tsc --noEmit` can still create `tsconfig.tsbuildinfo` because the project is `incremental`. Run `git status --short` afterwards and discard that file if it appears — it is not part of a change.
- The gate does not start the app, touch MongoDB, or validate any runtime behaviour.

## 3. Live smoke test

`pnpm test` runs `node --test scripts/verify-core.mjs`. It is HTTP-only (plus one `fetch`-free unit test and one CLI/file test), so it needs a **running instance**:

```bash
pnpm run build
pnpm run start                     # or: pnpm run dev:local  (port 5003)
TEST_BASE_URL=http://127.0.0.1:3000 pnpm test
```

`TEST_BASE_URL` defaults to `http://localhost:3000`. MongoDB is optional but changes expectations (§3.2). The script never authenticates successfully, so it needs no seed data and no credentials.

### 3.1 What the 25 cases assert

| Group | Cases | Proves |
|---|---|---|
| Crypto primitive | 1 | `scrypt` + `timingSafeEqual` accept the right password and reject the wrong one (pure function, no server) |
| Health and readiness | 2 | `/api/health` 200 with `ok`/`service`/`database` and no URI leak; `/api/ready` matches the health verdict; both emit `X-Request-Id` |
| Auth surface | 3 | `/api/auth/me` returns `authenticated: false`, `authMode: "standalone"`, `no-store`, `X-Request-Id`; `/api/auth/login` GET → 405; `/api/auth/setup`, `register-portal`, `totp`, `hub-callback`, `/register` → 404; login with an empty body → 400, logout → 200, refresh → 401 |
| RBAC fail-closed | 4 | 9 protected routes (accounts, system, service) → 401; every admin GET (28 paths) → 401; every admin mutation (25 calls) → 401; every admin path with a forged `Bearer` token → 401 — each with `no-store` and `X-Request-Id` |
| Service key | 1 | Invalid `X-Service-Key` on `/api/v1/service/summary` → 401 |
| Public and portal APIs | 6 | Missing/invalid query parameters → 400 (no `CastError` 500s); supplier lookup → 404/403 with a live DB or 503 without; anonymous portal self-service → 401; shipping webhook rejects a malformed carrier → 400 and an unsigned request → 401/404/503; `/api/v1/public/{bootstrap,products,posts,pages}` honour `limit`/`slug` bounds and fail closed when the DB is offline; `/api/v1/public/push-config` exposes readiness without a private VAPID key; `GET /api/languages` stays public while its POST/PATCH require auth |
| Pages, branding and PWA | 3 | `/`, `/login`, `/portal`, `/supplier` → 200; `manifest.webmanifest` and the five tenant icons → 200 with installable sizes; `/api/v1/public/branding` returns safe `/…` asset paths |
| OpenAPI | 1 | `/api/v1/openapi` is 3.1.0 and documents the current routes while the retired auth endpoints stay absent |
| Headers and sanitizer | 2 | Global security headers (`nosniff`, `strict-origin-when-cross-origin`, `Permissions-Policy`, no `X-Frame-Options`); the HTML sanitizer drops `script`, event handlers, `javascript:` and protocol-relative links |
| Business arithmetic | 1 | Integer VND totals avoid float drift and clamp at ≥ 0 |
| CLI and config | 1 | `.env.example` declares empty `SEED_*` values; `node scripts/seed.mjs --help` documents them (file and subprocess only, no server) |

### 3.2 Expected results with and without MongoDB

| Case | DB connected | DB unconfigured |
|---|---|---|
| `/api/health` | 200, `database: "connected"` | 200, `database: "unconfigured"` |
| `/api/ready` | 200 | 503 |
| `/api/v1/public/{bootstrap,products,posts,pages}` | 200 or 404 | 503 |
| Supplier order lookup | 404 or 403 | 503 |
| All 401/400/404/405/markup cases | Unchanged | Unchanged |

If the server is not running, every case that calls `fetch` fails — the run is not a partial pass. `pnpm test` cannot be used as a build-time check.

## 4. What is *not* covered

| Gap | Consequence |
|---|---|
| No successful login → session cookie/Bearer → guarded request → refresh → logout round trip | The happy path of the auth contract is unverified at runtime |
| No RBAC allow path (correct role → 200) | Only denials are proven; a permission map that denies everything would still pass |
| No rate-limit test (10/5 min login, 20/5 min refresh, 30/1 min logout, 120/1 min `me`) | Limits are read from source only |
| No CRUD test | 99 route handlers have no behavioural coverage beyond 401/400 |
| No UI test of the 9 pages or 27 views | `MODULE_SPECS.md` describes them from source, not from a running screen |
| No seed idempotency or purge test | `seed:dry` / `seed:purge` behaviour is untested |
| No OpenNext/Cloudflare or Netlify check | Both deployment paths are `Not tested` |
| No dependency or licence audit | `pnpm audit` was not run |

## 5. Manual checks before shipping a change

Run in this order; each one is cheap and catches a different class of error.

1. `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary` — must be exit 0.
2. `pnpm run build` — catches build-time-only failures and the `next.config.ts` route/metadata wiring.
3. `pnpm run start` (or `dev:local`), then `TEST_BASE_URL=… pnpm test` — confirms the HTTP surface still behaves.
4. `GET /api/health` → `database: "connected"`; `GET /api/ready` → 200.
5. Sign in at `/login` with a seeded root account; open the tabs you touched; confirm one write survives a reload.
6. If the change touched auth, read [`architecture/AUTH_AND_RBAC.md`](./architecture/AUTH_AND_RBAC.md) §7 and confirm the changed row is still accurate.

Steps 2–5 were **not** performed in A1 (no build, no server, no database). A change is only "verified" when the checks relevant to it actually ran; otherwise report it as unverified.

## 6. Next step (A5)

To turn this into a safe baseline:

1. Add a unit-test runner (Vitest or `node:test`) for pure logic: permissions resolution, money arithmetic, sanitizer, validators.
2. Add an integration suite against a disposable MongoDB (`mongodb-memory-server` or a CI service container) covering login → guarded call → refresh → logout and one allow + one deny per capability family.
3. Split `verify-core.mjs` into "server-free" and "live" scripts so CI can run the first without a deployment.
4. Add `.github/workflows/ci.yml` running the gate, the server-free tests and a build on every push.
5. Keep the 401 matrix as a regression test — it is the strongest existing guard against an auth bypass.

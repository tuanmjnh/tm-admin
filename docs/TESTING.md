# Testing and Verification

> Scope: what can be checked today in `tm-admin`, how to run it, what it proves, and what it does not.
> Basis: `package.json`, `scripts/check-client-boundary.mjs`, `scripts/test-unit.mjs`, `scripts/verify-core.mjs`, `.github/workflows/ci.yml`, updated 2026-12-06 (Phase A5, Entry 016).
> Related: [`deployment/RUNBOOK.md`](./deployment/RUNBOOK.md), [`audit/MASTER.md`](./audit/MASTER.md) §8, [`ENVIRONMENT.md`](./ENVIRONMENT.md).

## 1. Current state

| Layer | Exists | Status |
|---|---|---|
| Static gate: `tsc --noEmit`, `eslint .`, client/server boundary | Yes | **Verified** — exit 0 (113 client files scanned, 0 boundary violations; ESLint also enforced during `next build`) |
| Standalone offline unit & security test suite: `pnpm test` (`scripts/test-unit.mjs`) | Yes (`A5-T1` / `F-05`) | **Verified** — 7 `node:test` suites covering auth lifecycle, fail-closed revocation, RBAC (`F-09`), tenant Module Registry (`D4 = B`), provider key rotation (`S-06`), commerce invariants, and A3 shared contracts; requires **no running server and no database** |
| Live HTTP smoke & contract suite: `pnpm run test:live` (`scripts/verify-core.mjs`) | Yes | **Verified** — 27 `node:test` cases against a running server (including CSP header check, `@tuanmjnh/tm-admin-contracts@0.2.0` live Zod validation, and `F-10` path traversal probes) |
| CI workflow | Yes (`.github/workflows/ci.yml`, `A5-T2`) | **Verified in source** — runs `tsc --noEmit`, `eslint .`, `check:boundary`, and `pnpm test` on `push` and `pull_request` |
| Credentialed integration tests against a disposable MongoDB | No | Missing (simulated auth lifecycle is tested offline in `scripts/test-unit.mjs`; live DB write tests require a disposable MongoDB instance) |
| End-to-end browser UI tests (Playwright, etc.) | No | Missing |

## 2. The mandatory gate

```bash
pnpm run check:all
```

This runs all four offline checks in sequence:

```bash
pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary && pnpm test
```

| Step | What it checks |
|---|---|
| `tsc --noEmit` | Full project strict TypeScript check (`next.config.ts` also sets `typescript.ignoreBuildErrors = false`) |
| `eslint .` | `eslint.config.mjs` (`eslint-config-next@15.5.29` via `FlatCompat`, aligned with `next@15.5.29`). Also runs automatically during `next build` (`F-02` closed) |
| `check:boundary` | Scans `components/`, `lib/` and every non-API file under `app/` for `mongoose`, `@/server/*`, `node:crypto`, and direct server-secret env reads |
| `pnpm test` (`scripts/test-unit.mjs`) | Server-free `node:test` unit & security suite (see §3) |

Notes:
- `tsc --noEmit` can update `tsconfig.tsbuildinfo` because the project is `incremental`; revert it if unchanged before committing.
- `check:boundary` is a static regex scanner (cheap guard, not a full module-graph resolver).

## 3. Standalone unit & security tests (`scripts/test-unit.mjs`)

Run without starting a server or touching MongoDB:

```bash
pnpm test          # or: pnpm run test:unit
```

What the 7 offline suites prove:
1. **Password hashing (`server/auth/password.ts`)**: `scrypt` + `timingSafeEqual` verify valid passwords and reject wrong or malformed hashes.
2. **Session tokens & fail-closed revocation (`server/auth/session.ts`)**: HMAC-SHA256 signing, verification, tamper rejection, in-memory + persistent revocation, production fail-closed when `AUTH_SESSION_SECRET` is missing or `< 32` chars, and fail-closed rejection when MongoDB is unreachable.
3. **Full Auth route lifecycle (`login`, `refresh`, `logout` + `observability/logger.ts`)**: invalid credentials (`401`), valid login (`200` + `HttpOnly` cookie + `X-Request-Id`), fail-closed `503` on transient MongoDB lookup failure during `refresh` (no stale-claim token rotation), successful `refresh` rotation that revokes the old `jti`, `logout` revocation, and structured auth observability counters.
4. **RBAC (`F-09`), CSRF guard, & tenant-scoped Module Registry (`D4 = B`, `ADR-010`)**: `requireAdminUser` blocks `staff` with `settings` permission (`403`) while allowing `root`/`admin`, cross-origin cookie mutation returns `403`, per-tenant module isolation (`default` vs `tenant-b`), locked core modules (`dashboard`/`settings`), and `403 MODULE_DISABLED` enforcement.
5. **Provider secret encryption & key rotation (`S-06`, `server/providers/runtime.ts`)**: domain-separated `v2:` AES-256-GCM encryption, backward-compatible decryption of `v1:` and previous `v2:` via `TM_PROVIDER_SECRET_KEY_PREVIOUS`, and `reencryptProviderCiphertext` upgrade from `v1:` → `v2:`.
6. **Commerce invariants**: non-negative stock deduction (`stock >= qty`), integer VND arithmetic without floating-point drift, and order idempotency key de-duplication.
7. **Phase A3 shared packages (`@tuanmjnh/tm-admin-contracts@0.2.0` & `@tuanmjnh/tm-core@0.6.0`)**: `assertNoPrivatePublicFields` blocks `costPrice`/`passwordHash`, `sanitizePublicHref` neutralizes `javascript:` and protocol-relative URLs, and `clampPagination` / `normalizeRedirectFromPath` / `resolveLocalized` normalize inputs safely.

## 4. Live HTTP smoke & contract suite (`scripts/verify-core.mjs`)

Requires a running `tm-admin` instance:

```bash
pnpm run build
pnpm run start
TEST_BASE_URL=http://127.0.0.1:3000 pnpm run test:live
```

`TEST_BASE_URL` defaults to `http://localhost:3000`. The script never mutates database state or reads credentials, and asserts **27 live HTTP & contract cases**:
- Crypto primitive, `/api/health` + `/api/ready`, auth surface (`/api/auth/*` + retired routes `404`), full 401 RBAC fail-closed matrix (50+ admin paths + forged Bearer), service key rejection (`401`), public & portal bounds/fail-closed checks, pages/branding/PWA icons, OpenAPI 3.1.0 discovery, global security headers (**including `Content-Security-Policy` with `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors`** and no `X-Frame-Options`), HTML sanitizer, integer VND math, CLI/env check, **Test 26** live `@tuanmjnh/tm-admin-contracts@0.2.0` Zod validation + `assertNoPrivatePublicFields` across all 7 GET storefront routes, and **Test 27** `F-10` local media path traversal probes.

## 5. CI Workflow (`.github/workflows/ci.yml`)

Runs automatically on `push` and `pull_request` (Node 22 + pnpm 9):
1. `pnpm exec tsc --noEmit`
2. `pnpm run lint`
3. `pnpm run check:boundary`
4. `pnpm test` (`scripts/test-unit.mjs`)

Any failure exits non-zero and blocks merge (`A5-T2`).

## 6. Remaining coverage gaps

| Gap | Notes |
|---|---|
| Live credentialed DB round-trip (`A1-T7`) | Full `login → refresh → logout` lifecycle is proven in `scripts/test-unit.mjs` against real route handlers with an in-memory Mongo stub; a live credentialed probe against a real provisioned account remains manual unless a disposable MongoDB is provisioned |
| Live CRUD & UI E2E tests (Playwright) | Deferred until a disposable test database and E2E environment are provisioned |
| Netlify deployment check | Config present (`netlify.toml`), not deployed in this workspace |


# Upgrade Roadmap

> The active plan for `tm-admin`, derived from the phase map in [`MASTER.md`](./MASTER.md) §8 and the findings in [`TM_ADMIN_STATE_AUDIT.md`](./TM_ADMIN_STATE_AUDIT.md), [`API_SECURITY_AUDIT.md`](./API_SECURITY_AUDIT.md) and [`DATABASE_AUDIT.md`](./DATABASE_AUDIT.md).
> Basis: `tm-admin` `58dd58b`, read 2026-12-06. Nothing here was executed against a running app, a database or an API; every acceptance criterion is written so that a future run can prove it.
> Companion documents: [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) (what must not change), [`AI_IMPLEMENTATION_RULES.md`](./AI_IMPLEMENTATION_RULES.md) (how to change it), [`../TESTING.md`](../TESTING.md) (how to prove it), [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) (how to operate it).

## 1. How to read this roadmap

| Field | Meaning |
|---|---|
| Task id | `A<n>-T<m>` — stable, referred to from commits and findings |
| Status | `Done`, `In progress`, `Blocked`, `Not started` |
| Blocked by | An owner decision (`D1`…`D5`) or another task |
| Acceptance | A command, a file, or an observable behaviour that proves the task is finished |
| Evidence | What exists today, labelled `Verified` / `Partially verified` / `Inferred` / `Not tested` |

Rules of the road:

1. **A phase ends when its exit criteria are met, not when its tasks are ticked.** Tasks can be done and the phase still open (that is the current state of A1: documents done, runtime evidence missing).
2. **No task starts while its `Blocked by` decision is open.** A decision that requires a schema, auth or dependency change cannot be taken by an agent; see [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md).
3. **No phase claims completion without the gate and, where it touches behaviour, runtime evidence.** `tm-admin` has no automated test suite (`F-05`) and no CI, so "works" means a recorded command with its exit code, in [`AUDIT_EXECUTION_LOG.md`](./AUDIT_EXECUTION_LOG.md).
4. **Out-of-scope findings go to §8, not into a drive-by fix.** That includes every `F-`, `S-` and `R-` finding not listed in the current phase.
5. **The gate is `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary`**, run in `tm-admin`, each command exit `0`, boundary report `0` violations.

## 2. Phase map

| Phase | Outcome | Status (2026-12-06) | Entry condition | Exit criteria |
|---|---|---|---|---|
| A0 | Baseline audit and direction | **Done as an audit** | — | Audits written, direction chosen |
| A0+ | Gate green in the working repository | **Done** (`tsc`/`lint`/`boundary` exit 0; no CI) | — | Gate green locally |
| A1 | Identity and authorization contract | **In progress (credentialed login round-trip open)** — 4 documents written, `F-01`/`F-02`/`F-03`/`F-04`/`S-02`/`S-14` fixed, `Account.linkedEntityCode` indexed (`A1-T10`), `D1`/`D2` recorded, `A1-T8` fail-closed paths verified; credentialed `A1-T7` login round-trip waits on a test credential | — (`D1`/`D2` decided 2026-12-06) | §3 exit criteria |
| A2 | ADRs, roadmap, agent rules, module registry | **Done (implementation & docs complete; verified in Entry 015)** — `D4 = B`, ADR-010, `MODULE_REGISTRY.md`, tenant-scoped `ModuleSetting` (#33) + API + guard + UI, `F-08` (`tm-admin`), `F-09` (`requireAdminUser`), `F-10` traversal probes | `D4 = B` (decided) | §4 exit criteria |
| A3 | Public DTO contract for TM-Site | **Done (implementation & docs complete; verified in Entry 015)** — `D3`/`D5` scoped for external `tm-site`, `@tuanmjnh/tm-admin-contracts@^0.2.0` & `@tuanmjnh/tm-core@^0.6.0` wired across 8 public + 3 service routes, `service/summary` drift fixed, `TM_SITE_API_CONTRACT.md`, ADR-011, `S-08` decision & `ProviderConfig` comparison | `D3`/`D5` scoped | §5 exit criteria |
| A4 | TM-Site BFF and commerce journeys | **Out of scope for `tm-admin`** — `tm-site` is a separate repository consuming `tm-admin` over `@tuanmjnh/tm-admin-contracts` | A3 | Owned by external `tm-site` project |
| A5 | Hardening: tests, CI, observability | **Done (implementation & docs complete; verified in Entry 016)** — `A5-T1`–`A5-T7`: standalone unit/security suite (`scripts/test-unit.mjs`), `.github/workflows/ci.yml`, structured auth logs & metrics + refresh fail-closed `503`, CSP + production HSTS (`S-13`), `v2:` provider key rotation (`S-06`), `AuditLog.actorId`/`requestId` (`S-09`/`S-10`), `schema_migrations` (`R-02`) + `reconcile_counters` (`R-04`), written `A5-T5` disposition, and OpenNext marked `Not supported` (`A5-T7`) | A1–A3 | §7 exit criteria |

Critical path inside `tm-admin`: **A2**, **A3**, and **A5** are completed (2026-12-06); **A1** has only the optional live credentialed DB login test (`A1-T7`) open (offline full auth round-trip proven in `scripts/test-unit.mjs`); **A4** lives in the external `tm-site` repository.

## 3. A1 — Identity and authorization contract

**Goal**: the customer, supplier and permission identity model is decided, documented, and proven once against a live database.

### 3.1 Remaining tasks

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A1-T5 | Record `D1` and `D2` in [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) using the template at the end of that file | — | **Done 2026-12-06** — `D1 = A` and `D2 = B` recorded with choice, rationale, evidence and consequences; ADR-006 amended and the `D1`/`D2` rows removed from its amendment table |
| A1-T6 | Fix `F-02`: `next` and `eslint-config-next` on the same major, so `eslint.ignoreDuringBuilds` can be removed | — (owner approved 2026-12-06) | **Done 2026-12-06** — `eslint-config-next@15.5.29` aligned with `next@15.5.29`, `eslint.config.mjs` updated with `FlatCompat` (`next/core-web-vitals`), `eslint.ignoreDuringBuilds` removed from `next.config.ts` |
| A1-T7 | Minimal runtime evidence for auth | a running server and MongoDB with a test account credential (no `.env` read or DB seed without permission) | **Partially verified 2026-12-06** (Entry 014) — `GET /api/health` `200` (`connected`), `GET /api/ready` `200`, invalid `POST /api/auth/login` `401`, anonymous `GET /api/auth/me` `200`, anonymous `POST /api/auth/refresh` `401`, `POST /api/auth/logout` `200` (`HttpOnly; SameSite=lax`), and 25/25 `verify-core.mjs` smoke checks passed. Credentialed `POST /api/auth/login` `200` → `me` → `refresh` → `logout` → token-rejected round-trip remains `Not tested` until a test credential is supplied |
| A1-T8 | Prove the fail-closed paths introduced in `b9c3f7c` | — | **Done 2026-12-06** (Entry 014) — closed the `if (!conn) return false` fail-open gap in `server/auth/session.ts` (`isJtiRevokedPersistent` now returns `true` when `getMongoConnection()` returns `null`). Verified in isolated `NODE_ENV=production` execution: missing/`< 32`-char `AUTH_SESSION_SECRET` throws; unreachable MongoDB causes `isJtiRevokedPersistent === true` and `verifySessionTokenVerified === null` (`401`) |
| A1-T9 | Close `S-14`: portal `my-*` routes match by `email` when `linkedEntityCode` is empty | — | **Done 2026-12-06** — the account email is no longer a lookup key in `my-orders`, `my-quotations` or `my-purchase-orders`; `S-14` marked fixed in [`API_SECURITY_AUDIT.md`](./API_SECURITY_AUDIT.md). `Not tested` at runtime |
| A1-T10 | Give `Account.linkedEntityCode` an index | — | **Done 2026-12-06** — non-unique `index: true` declared in `server/models/Account.ts` and recorded in [`DATABASE_AUDIT.md`](./DATABASE_AUDIT.md). No `explain()` was run: whether the portal queries use the index is `Not tested`, and index creation on the live database is `Inferred` from `autoIndex` not being disabled |

### 3.2 Exit criteria

- `D1`, `D2` recorded; `S-14` closed (2026-12-06); `accounts.linkedEntityCode` indexed (2026-12-06, no `explain` run).
- `F-02` fixed, or explicitly deferred by the owner with the deferral recorded.
- At least one live authentication round trip and the two fail-closed paths recorded in [`AUDIT_EXECUTION_LOG.md`](./AUDIT_EXECUTION_LOG.md).
- Gate exit 0.
- `MASTER.md` §8 shows A1 `Done`.

### 3.3 What is already true (`Verified`)

`DATABASE_AUDIT.md` (32 models, all indexes, `R-01`…`R-10`), `API_SECURITY_AUDIT.md` (4 auth routes, RBAC matrix, `S-01`…`S-13`), [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md), [`../ENVIRONMENT.md`](../ENVIRONMENT.md), [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md), [`../TESTING.md`](../TESTING.md), [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md), and the fixes for `F-01`, `F-03`, `F-04`, `S-02`, `S-11`.

## 4. A2 — ADRs, roadmap, agent rules, module registry

**Goal**: an agent can start a feature without re-deriving the architecture, and the module registry has a decided scope before any schema exists.

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A2-T1 | Write the ADR set | — | **Done** — [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md), 9 ADRs |
| A2-T2 | Write this roadmap | — | **Done** — phase tasks with acceptance criteria, no task without a proof |
| A2-T3 | Write [`AI_IMPLEMENTATION_RULES.md`](./AI_IMPLEMENTATION_RULES.md) | — | **Done** — read order, forbidden actions, gate, evidence rules, UI/API/data/portal rules |
| A2-T4 | Decide `D4`: module enablement per deployment or per tenant | — | **Done 2026-12-06** — `D4 = B` (tenant-scoped from day one) recorded in `OWNER_DECISIONS.md` |
| A2-T5 | Write ADR-010 for the module registry | — | **Done 2026-12-06** — ADR-010 written in `ARCHITECTURE_DECISIONS.md`; `D4` removed from amendment table |
| A2-T6 | Design the registry: storage, read path, cache key, admin UI entry | — | **Done 2026-12-06** — [`../architecture/MODULE_REGISTRY.md`](../architecture/MODULE_REGISTRY.md) published |
| A2-T7 | Implement the registry behind an approved phase | — | **Done 2026-12-06** — additive `ModuleSetting` (#33), `server/modules/registry.ts` (15 s cache + locked core modules), `server/auth/guard.ts` `403 MODULE_DISABLED` enforcement, `/api/settings/modules`, `ModuleRegistryPanel` + Settings tab + Sidebar/⌘K sync |
| A2-T8 | `F-08`: rename `package.json#name` from `ai-studio-applet` | — | **Done 2026-12-06** — `package.json#name` updated to `"tm-admin"` |
| A2-T9 | `F-09`: give `/api/accounts*` and `/api/system/{maintenance,migrate}` an explicit admin-only guard instead of the `settings` module | — | **Done 2026-12-06** — `requireAdminUser` (`root`/`admin` only) applied to `/api/accounts`, `PATCH /api/accounts/[id]` (`DELETE` stays `requireRootUser`), `/api/system/maintenance`, `/api/system/migrate`, and `PATCH /api/settings/modules`; two-role behavior verified in Entry 015 |
| A2-T10 | `F-10`: verify path traversal in `media/file/[...path]` → `resolveSafeLocalFile` | — | **Done 2026-12-06** — encoded traversal (`..%2f`), absolute path, and Windows backslash probes added to `scripts/verify-core.mjs` and verified in Entry 015 |

**Exit criteria**: A2-T1…A2-T10 complete, linked from `MASTER.md` §3, and verified in Entry 015.

## 5. A3 — Public DTO contract for TM-Site

**Goal**: a written, versioned contract for what TM-Site may read and write, enforced on the producer side via `@tuanmjnh/tm-admin-contracts@^0.2.0` and `@tuanmjnh/tm-core@^0.6.0`.

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A3-T1 | Record `D3` (how TM-Site authenticates customers) and `D5` (commerce authority) | — | **Done 2026-12-06** — `D3` and `D5` recorded in `OWNER_DECISIONS.md` (`tm-site` is a separate repository consuming `tm-admin` over HTTP + shared npm packages) |
| A3-T2 | Inventory the existing public surface: 10 handlers under `app/api/v1/public/*` (including `orders/lookup` and `supplier/orders`) + `openapi` + 3 `service` handlers | — | **Done 2026-12-06** — full inventory documented in [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md) §§2–4 and OpenAPI synced |
| A3-T3 | Write `docs/api/TM_SITE_API_CONTRACT.md` and wire shared npm contracts on producer routes | — | **Done 2026-12-06** — `TM_SITE_API_CONTRACT.md` written; 8 storefront public routes + 3 service routes typed/normalized with `@tuanmjnh/tm-admin-contracts@0.2.0` & `@tuanmjnh/tm-core@0.6.0` (`service/summary` `authMode` drift fixed); live schema & `assertNoPrivatePublicFields` tests added to `scripts/verify-core.mjs` |
| A3-T4 | Turn the DTO allowlist pattern into a rule (ADR) | — | **Done 2026-12-06** — ADR-011 written in `ARCHITECTURE_DECISIONS.md` |
| A3-T5 | Decide the public lookup hardening (`S-08`: order code + last 4 phone digits) | — | **Done 2026-12-06** — hardening options and interim residual risk posture documented in `TM_SITE_API_CONTRACT.md` §3.3 |
| A3-T6 | Compare `ProviderConfig` (AES-256-GCM) with the Nuxt `Connect` + `CONFIG_ENCRYPTION_KEY` design | — | **Done 2026-12-06** — read-only comparison note recorded in `TM_SITE_API_CONTRACT.md` §5 |

**Exit criteria**: A3-T1…A3-T6 complete, indexed from `MASTER.md` §3 and `docs/README.md`, and verified in Entry 015.

## 6. A4 — TM-Site BFF and commerce journeys

**Goal**: TM-Site can complete browse → cart → checkout → order status against TM-Admin without writing business state itself.

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A4-T1 | Specify the journeys (browse, cart, checkout, order lookup, account) against the A3 contract | A3 | One document: inputs, calls, failure states, what is authoritative where |
| A4-T2 | Build the BFF in TM-Site, calling TM-Admin over the contract | A4-T1 | No direct database access from TM-Site; every write goes through a TM-Admin endpoint |
| A4-T3 | Checkout revalidation: price and stock re-checked server-side at order creation | A4-T1 | A recorded test where a stale cart price is rejected or repriced, and stock is decremented once |
| A4-T4 | Order idempotency | A4-T1 | A duplicated submit creates one order (idempotency key or equivalent), proven by a recorded test |
| A4-T5 | Session propagation between the two applications | `D3` | Token audience/scope documented; revocation in TM-Admin invalidates the Site session |

**Exit criteria**: journeys documented; BFF deployed to a staging target; T3 and T4 proven by recorded requests; gate exit 0 in both repositories.

## 7. A5 — Hardening

**Goal**: the guarantees are enforced by machines, not by discipline.

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A5-T1 | `F-05`: automated tests for auth (login/refresh/logout/revocation), inventory movements, order idempotency | — | **Done 2026-12-06** (Entry 016) — `scripts/test-unit.mjs` wired to `pnpm test` (`node:test`, zero running server / zero DB writes; 7 suites covering auth lifecycle, refresh fail-closed `503`, RBAC `F-09`, Module Registry `D4 = B`, `v2:` key rotation `S-06`, commerce stock/idempotency invariants, and A3 shared packages); live 27-case suite moved to `pnpm run test:live` |
| A5-T2 | CI running the real gate | A5-T1 | **Done 2026-12-06** (Entry 016) — `.github/workflows/ci.yml` runs `tsc --noEmit`, `eslint .`, `check:boundary`, and `pnpm test` on `push` and `pull_request` |
| A5-T3 | Observability: structured request logs with a correlation id, auth failures counted, readiness used by the platform | — | **Done 2026-12-06** (Entry 016) — `server/observability/logger.ts` emits redacted single-line JSON logs with `requestId` + in-process auth counters (`recordAuthMetric`) across `login`/`refresh`/`logout`; `RUNBOOK.md` §5 documents `/api/ready` readiness probing |
| A5-T4 | Fix `S-13`: add CSP, HSTS (production), frame-ancestors | — | **Done 2026-12-06** (Entry 016) — `next.config.ts` emits `Content-Security-Policy` (`default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, iframe-safe `frame-ancestors`) and production `Strict-Transport-Security`; verified live in `scripts/verify-core.mjs` Test 18 |
| A5-T5 | Fix or accept `S-01`, `S-03`, `S-04`, `S-05`, `S-06`, `S-07`, `S-09`, `S-10`, `S-12` | — | **Done 2026-12-06** (Entry 016) — `S-06` (`v2:` key rotation + `scripts/rotate-provider-keys.mjs`), `S-09`/`S-10` (`AuditLog.actorId`/`requestId` + `recordAuditLog`), and `S-13` fixed; `S-01`, `S-03`, `S-04`, `S-05`, `S-07`, `S-08`, `S-12` accepted in writing with residual risk in `API_SECURITY_AUDIT.md` §§7 & 9 |
| A5-T6 | Address `R-02` (no migration ledger) and `R-04` (unreconciled counters) | — | **Done 2026-12-06** (Entry 016) — added `SchemaMigration` (`schema_migrations`, model #34) wired into `GET/POST /api/system/migrate`, plus `action: 'reconcile_counters'` (with `dryRun`) in `POST /api/system/maintenance` |
| A5-T7 | Verify the OpenNext/Workers path, or delete the claim | — | **Done 2026-12-06** (Entry 016) — `RUNBOOK.md` §9 explicitly marks Cloudflare Workers / OpenNext **`Not supported`**; Node.js server (`next start`) is the sole supported production target |

**Exit criteria**: A5-T1…A5-T7 complete, gate + standalone unit tests + 27-case live suite verified in Entry 016.

## 8. Backlog — findings not owned by a phase task

| Finding | Severity | Where | Why it waits |
|---|---|---|---|
| `S-01` no MFA/lockout | High | `API_SECURITY_AUDIT.md` | **Done 2026-12-18 (Entry 050)** — TOTP MFA + recovery codes, escalating lockout, tenant MFA enforcement policy & dual-control approval queue |
| `S-03` in-process rate limits | Medium | `API_SECURITY_AUDIT.md` | Accepted for single-instance Node deployment (`A5-T5`) |
| `S-04` untrusted `x-forwarded-for` | Medium | `API_SECURITY_AUDIT.md` | Accepted behind edge reverse proxy (`A5-T5`) |
| `S-05` token returned in the login body | Medium | `API_SECURITY_AUDIT.md` | Accepted for iframe preview compatibility + mitigated by CSP (`A5-T5`) |
| `S-07` `admin` is an unconditional allow | Medium | `API_SECURITY_AUDIT.md` | Accepted by design (`A5-T5`); `F-09` restricts `accounts/*` & `system/*` |
| `S-12` 15 s RBAC cache window | Low | `API_SECURITY_AUDIT.md` | Accepted for single-instance Node deployment (`A5-T5`) |
| `R-01` global publish switch | Medium | `DATABASE_AUDIT.md` | Needs a content-publishing design (future phase) |
| `R-05` notifications have no recipient | Medium | backlog | Not blocking any phase; product decision |
| `R-06` mixed money units | Medium | backlog | Touches every finance path; needs its own phase |
| `R-07` legacy collections read outside models | Medium | backlog | Migration work, blocked by `R-02` |
| `R-08` inconsistent soft delete | Medium | backlog | Needs one policy per collection, then a migration |
| `R-10` unencrypted PII | Medium | backlog | Security/product decision, not an agent's call |

## 9. Decision gates

| Decision | Blocks | Status |
|---|---|---|
| `D0` | everything | **Decided**: `B`, Next-first |
| `D1` | A1-T9, A1-T10, any POS/import work | **Decided**: `A`, a customer record needs no login |
| `D2` | A1-T9, A1-T10, supplier scoping | **Decided**: `B`, many accounts per `linkedEntityCode`, no `SupplierContact` |
| `D3` | External `tm-site` (`contracts@0.3.0+`) | **Scoped external** (`tm-site` is a separate project) |
| `D4` | A2-T4…A2-T7 (registry) | **Decided**: `B`, tenant-scoped from day one |
| `D5` | A3-T1, external `tm-site` | **Decided**: `tm-admin` authoritative; `tm-site` consumes HTTP v1 + `@tuanmjnh/tm-admin-contracts` |
| `D6` | nothing | **Decided**: `A`, read-only reference |
| `D7` | nothing (historical) | **Decided**: `A` |

## 10. Verification protocol

1. Run the gate from `tm-admin`: `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary`. `tsc` writes `tsconfig.tsbuildinfo`; restore it if it is tracked and unchanged.
2. For behaviour, start the app against a database you are allowed to touch, then run the 25-case smoke test in [`../TESTING.md`](../TESTING.md) §3 with `TEST_BASE_URL` set (`pnpm test`).
3. Append a new entry to [`AUDIT_EXECUTION_LOG.md`](./AUDIT_EXECUTION_LOG.md): command, exit code, and what was deliberately not run.
4. Label every claim: `Verified` (a command or a file proves it), `Partially verified` (source only), `Inferred` (reasoning over evidence), `Unknown`, `Not tested`.
5. Never convert `Partially verified` into `Verified` because a build passed. A compile proves types, not behaviour.

## 11. Status log

| Date | Commit | Change |
|---|---|---|
| 2026-12-06 | `8763c60` | 9 ADRs written; A2 started; registry and `D4` still open |
| 2026-12-06 | `d094433` | Roadmap and agent rules written; A2 documentation complete apart from the registry |
| 2026-12-06 | `c95cf68` | `D1 = A` and `D2 = B` decided and recorded; A1-T5 done; A1-T9/A1-T10 unblocked |
| 2026-12-06 | `ee16223` | A1-T9 done: portal routes no longer resolve a business record by account email (`S-14` fixed) |
| 2026-12-06 | `58dd58b` | A1-T10 done: `accounts.linkedEntityCode` indexed (non-unique); index use and creation not verified on a live database |
| 2026-12-06 | `615ffc3` | `AGENTS.md`, `README.md`, `docs/README.md`, `MASTER.md`, `AI_IMPLEMENTATION_RULES.md`, `UPGRADE_ROADMAP.md`, `AUTH_AND_RBAC.md` and `docs/reference/README.md` synced to `58dd58b` |
| 2026-12-06 | Entry 014 | Fixed `isJtiRevokedPersistent` `if (!conn) return true` fail-closed gap; verified `A1-T8` fail-closed paths and partial `A1-T7` live probes (25/25 `verify-core.mjs`); removed duplicate root `nuxt4-cms/` copy |
| 2026-12-06 | Entry 015 | Completed `F-02` (`eslint-config-next@15.5.29` + re-enabled build ESLint), `F-08` (`package.json#name = tm-admin`), `F-09` (`requireAdminUser`), `F-10` (media traversal probes), Phase A2 tenant-scoped Module Registry (`D4 = B`, ADR-010, `MODULE_REGISTRY.md`, `ModuleSetting` #33, UI & API), and Phase A3 contracts (`@tuanmjnh/tm-admin-contracts@0.2.0` + `@tuanmjnh/tm-core@0.6.0`, `service/summary` drift fix, `TM_SITE_API_CONTRACT.md`, ADR-011) |
| 2026-12-06 | Entry 016 | Completed Phase A5 (`A5-T1`–`A5-T7`): hardened `POST /api/auth/refresh` fail-closed `503` on DB lookup error + structured auth logs/metrics (`A5-T3`), added CSP + production HSTS (`S-13`), upgraded `AuditLog` (`actorId`/`requestId`, `recordAuditLog`, `S-09`/`S-10`), added `v2:` provider key rotation + CLI (`S-06`), added `SchemaMigration` #34 (`R-02`) + `reconcile_counters` (`R-04`), wired standalone `scripts/test-unit.mjs` (`F-05`) + `.github/workflows/ci.yml` (`A5-T2`), documented `A5-T5` disposition & marked OpenNext `Not supported` (`A5-T7`) |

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

| Phase | Outcome | Status at `58dd58b` | Entry condition | Exit criteria |
|---|---|---|---|---|
| A0 | Baseline audit and direction | **Done as an audit** | — | Audits written, direction chosen |
| A0+ | Gate green in the working repository | **Done** (`tsc`/`lint`/`boundary` exit 0; no CI) | — | Gate green locally |
| A1 | Identity and authorization contract | **In progress** — 4 documents written, `F-01`/`F-03`/`F-04`/`S-02`/`S-14` fixed, `Account.linkedEntityCode` indexed (`A1-T10`), `D1`/`D2` recorded; `F-02` and runtime evidence (`A1-T7`/`A1-T8`) still open | — (`D1`/`D2` decided 2026-12-06) | §3 exit criteria |
| A2 | ADRs, roadmap, agent rules, module registry | **In progress** — 9 ADRs, roadmap (this file), agent rules; registry blocked | `D4` for the registry only | §4 exit criteria |
| A3 | Public DTO contract for TM-Site | **Not started** | `D3`, `D5`, A1 | §5 exit criteria |
| A4 | TM-Site BFF and commerce journeys | **Not started** | A3 | §6 exit criteria |
| A5 | Hardening: tests, CI, observability | **Not started** | A1–A4 | §7 exit criteria |

Critical path: **A1 → A3 → A4 → A5**, with **`D4` → A2 registry** in parallel and **`D3`/`D5` → A3** gating the contract. `D0 = B`, `D1 = A`, `D2 = B`, `D6 = A` and `D7 = A` are decided and gate nothing.

## 3. A1 — Identity and authorization contract

**Goal**: the customer, supplier and permission identity model is decided, documented, and proven once against a live database.

### 3.1 Remaining tasks

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A1-T5 | Record `D1` and `D2` in [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) using the template at the end of that file | — | **Done 2026-12-06** — `D1 = A` and `D2 = B` recorded with choice, rationale, evidence and consequences; ADR-006 amended and the `D1`/`D2` rows removed from its amendment table |
| A1-T6 | Fix `F-02`: `next` and `eslint-config-next` on the same major, so `eslint.ignoreDuringBuilds` can be removed | owner permission for a dependency change | `package.json` shows matching majors; `next.config.ts` no longer ignores ESLint; `pnpm run lint` exit 0 and `pnpm build` reports lint |
| A1-T7 | Minimal runtime evidence for auth | a running server and MongoDB (local, no seed required if a bootstrap account exists) | Recorded requests with status codes: `GET /api/health` `200`; `POST /api/auth/login` valid `200` + cookie flags (`HttpOnly`, `SameSite`, `Secure` outside localhost); invalid credentials `401`; `GET /api/auth/me` with and without the token; `POST /api/auth/refresh`; `POST /api/auth/logout` then the same token rejected |
| A1-T8 | Prove the fail-closed paths introduced in `b9c3f7c` | A1-T7 | Production build without `AUTH_SESSION_SECRET` fails to sign (recorded error, not a fallback); a revocation lookup against an unreachable MongoDB yields `401`, not acceptance |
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
| A2-T4 | Decide `D4`: module enablement per deployment or per tenant | owner | A recorded decision in `OWNER_DECISIONS.md` |
| A2-T5 | Write ADR-010 for the module registry | A2-T4 | An ADR with context, decision, consequences, evidence; the amendment table loses the `D4` row |
| A2-T6 | Design the registry: storage, read path, cache key, admin UI entry | A2-T4, A2-T5 | A document under `docs/architecture/` with the schema, the guard signature, and how a disabled module behaves on the server (not only in the sidebar) |
| A2-T7 | Implement the registry behind an approved phase | A2-T6, and an explicit go-ahead (it is a schema change) | Migration-free additive model, server-side enforcement shown, gate exit 0 |
| A2-T8 | `F-08`: rename `package.json#name` from `ai-studio-applet` | owner permission | `name` matches the product; lockfile consistent; gate exit 0 |
| A2-T9 | `F-09`: give `/api/accounts*` and `/api/system/{maintenance,migrate}` an explicit admin-only guard instead of the `settings` module | a two-role test on a running app | Test recorded for `admin` and for a `staff` account holding `settings`: expected `200`/`403` for each route; guard changed only after that |
| A2-T10 | `F-10`: verify path traversal in `media/file/[...path]` → `resolveSafeLocalFile` | a running server | Recorded requests with encoded traversal (`..%2f`, absolute paths, Windows separators) all rejected; result recorded in `API_SECURITY_AUDIT.md` |

**Exit criteria**: A2-T1…A2-T3 exist and are linked from `MASTER.md` §3; `D4` recorded and ADR-010 written; `F-08`, `F-09`, `F-10` each closed or explicitly deferred; gate exit 0.

`F-09` and `F-10` are Info-level but they are authorization and file-access behaviour: they cannot be closed by reading code alone.

## 5. A3 — Public DTO contract for TM-Site

**Goal**: a written, versioned contract for what TM-Site may read and write, before any BFF code exists.

| Id | Task | Blocked by | Acceptance |
|---|---|---|---|
| A3-T1 | Record `D3` (how TM-Site authenticates customers) and `D5` (commerce authority) | owner | Both recorded with consequences accepted |
| A3-T2 | Inventory the existing public surface: 10 handlers under `app/api/v1/public/*` (including `orders/lookup` and `supplier/orders`) + `openapi` + 3 `service` handlers | — | A table of path, method, auth, DTO fields, and rate limit, matching the code |
| A3-T3 | Write `docs/api/TM_SITE_API_CONTRACT.md` | A3-T1, A3-T2 | Every field is either allowed or explicitly excluded; no cost, margin, supplier identity or internal note in any public DTO |
| A3-T4 | Turn the DTO allowlist pattern into a rule (ADR) | A3-T3 | An ADR stating that public responses are built by explicit field selection, never by returning a model document |
| A3-T5 | Decide the public lookup hardening (`S-08`: order code + last 4 phone digits) | A3-T1 | Either a stronger factor (signed link, OTP) specified, or the residual risk accepted in writing |
| A3-T6 | Compare `ProviderConfig` (AES-256-GCM) with the Nuxt `Connect` + `CONFIG_ENCRYPTION_KEY` design | — (read-only) | A short comparison note; no code change until a decision is recorded |

**Exit criteria**: `D3`/`D5` recorded; the contract exists and is indexed; the DTO rule is an ADR; `S-08` decided; gate exit 0.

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
| A5-T1 | `F-05`: automated tests for auth (login/refresh/logout/revocation), inventory movements, order idempotency | A1-T7 | A test runner wired into `pnpm test` that does not require a manually started server for the unit part; failures fail the command |
| A5-T2 | CI running the real gate | A5-T1 | A workflow running `tsc --noEmit`, `eslint .`, `check:boundary` and the tests; a red run blocks merge |
| A5-T3 | Observability: structured request logs with a correlation id, auth failures counted, readiness used by the platform | — | Log lines shown for a login success and a login failure; `/api/ready` used by the deployment health check |
| A5-T4 | Fix `S-13`: add CSP, HSTS (production), frame-ancestors | — | Headers observed in a real response |
| A5-T5 | Fix or accept `S-01`, `S-03`, `S-04`, `S-05`, `S-06`, `S-07`, `S-09`, `S-10`, `S-12` | — | Each has a recorded fix or a written acceptance with the residual risk |
| A5-T6 | Address `R-02` (no migration ledger) and `R-04` (unreconciled counters) | — | Either a ledger and a recompute routine, or a written acceptance |
| A5-T7 | Verify the OpenNext/Workers path, or delete the claim | — | `pages:build` + `preview` recorded with exit codes, or `RUNBOOK.md` §9 marked `Not supported` |

**Exit criteria**: CI green on the gate and the tests; every `S-` and `R-` finding either fixed or accepted in writing; the deployment target in `RUNBOOK.md` matches what was actually exercised.

## 8. Backlog — findings not owned by a phase task

| Finding | Severity | Where | Why it waits |
|---|---|---|---|
| `S-01` no MFA/lockout | High | `API_SECURITY_AUDIT.md` | A5-T5; needs a product decision on second factors |
| `S-03` in-process rate limits | Medium | A5-T5 | Depends on the deployment topology (single process vs multi-instance) |
| `S-04` untrusted `x-forwarded-for` | Medium | A5-T5 | Needs the proxy topology from the deploy target |
| `S-05` token returned in the login body | Medium | A5-T5 | Removing it changes the client contract; decide with the UI owner |
| `S-06` no provider-key rotation tool or strict key isolation | Medium | A5-T5 | `deriveEncryptionKey()` still falls back to `AUTH_SESSION_SECRET`/`TM_ADMIN_SERVICE_KEY`/`MONGODB_URI` and has no `v2:` re-encrypt tool; fix requires a re-encrypt script plus a runbook step |
| `S-07` `admin` is an unconditional allow | Medium | A5-T5 | Changing it changes the permission model — an owner decision, not a fix |
| `S-09`, `S-10` incomplete/unattributed audit trail | Low-Medium | A5-T5 | Requires agreeing which mutations are auditable |
| `S-12` 15 s RBAC cache window | Low | A5-T5 | Acceptable until multi-instance deployment |
| `R-01` global publish switch | Medium | `DATABASE_AUDIT.md` | Needs a content-publishing design (A3/A4 territory) |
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
| `D3` | A3-T1, A4-T5 | Open |
| `D4` | A2-T4…A2-T7 (registry) | Open |
| `D5` | A3-T1, A4 checkout | Open |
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

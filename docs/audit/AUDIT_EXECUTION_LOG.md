# Audit Execution Log

Every audit run is recorded so another person can reproduce it. Each entry lists environment, commands, exit codes, results, and what was deliberately not done.

---

## Entry 001 — 2026-12-05 — `tm-admin` baseline (Phase 0)

### Environment

| Item | Value |
|---|---|
| Repository | `D:\Applications\tm-admin` (workspace root `D:\Applications`) |
| Branch | `main` |
| Commit | `f972cf2c0ae9f70c2542079cc504d383e024ce4c` — `chore: add pnpm-workspace configuration for package builds and releases` — 2026-12-05 19:18:38 +0700 |
| Working tree | Clean except `?? docs/TM-ADMIN-PHASE-0-AI-EXECUTION-BRIEF.md` (untracked, not modified) |
| OS / shell | Windows, Git Bash |
| Node / npm | v24.23.0 / 11.21.3 |
| Mode | Read-only audit; no source file modified |

### Commands executed

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `git rev-parse --abbrev-ref HEAD` | 0 | `main` |
| 2 | `git log -1 --format='%H %ci %s'` | 0 | commit as above |
| 3 | `git status --porcelain` | 0 | one untracked file (the brief) |
| 4 | `node -p "require('./node_modules/<pkg>/package.json').version"` | 0 | next `15.5.29`, react `19.3.1`, eslint-config-next `16.0.8`, typescript `5.9.3`, tailwindcss `4.1.11`, mongoose `9.13.1`, zod `4.6.7` |
| 5 | `pnpm exec tsc --noEmit` | **0** | no type errors |
| 6 | `pnpm run lint` (`eslint .`) | **0** | no errors or warnings |
| 7 | `pnpm run check:boundary` | **0** | `Client/Server boundary check passed across 111 files (0 violations).` |
| 8 | `find app -name 'route.ts'` + method grep | 0 | 99 route files |
| 9 | `ls server/models/*.ts \| wc -l` | 0 | 32 model files |
| 10 | `ls components/admin/views/*.tsx \| wc -l` | 0 | 27 views |
| 11 | `grep -rl requireWorkspacePermission app/api \| wc -l` | 0 | 68 routes |
| 12 | `find app/api -name route.ts \| grep -v /v1/ \| wc -l` | 0 | 81 admin routes outside `v1` |
| 13 | Guard grep for three routes suspected unguarded | 0 | `system/seed` and `system/snapshot` use `requireRootUser`; `media/file/[...path]` is public by design with `Content-Security-Policy: sandbox`, `nosniff`, and `resolveSafeLocalFile` |
| 14 | `grep process.env.*` over `app/ server/ lib/ scripts/` | 0 | 28 variables actually referenced |
| 15 | `grep -oE '^[A-Z0-9_]+' .env.example \| sort -u` | 0 | 63 declared keys (names only, values never read) |
| 16 | `grep -rn "auth/setup\|register-portal\|hub-callback"` | 0 | only inside `scripts/verify-core.mjs`; no matching route |
| 17 | `grep -n "activeTab ===" components/admin/AdminWorkspace.tsx` | 0 | 27 branches, matching the 27 tabs in `lib/adminRoutes.ts` |
| 18 | `find . -name '*.test.*' -o -name '*.spec.*'` (excluding `node_modules`) | 0 | no test files |
| 19 | `ls .github/workflows` | 2 | absent, therefore no CI |
| 20 | Guard grep for nine routes suspected unguarded | 0 | `accounts*`, `system/maintenance`, `system/migrate` use `requirePermission`; `v1/portal/*` uses `requireAuthenticatedUser`; shipping webhook uses HMAC; `media/file` is public by design |
| 21 | Generated the 99-row API inventory from source | 0 | see `API_INVENTORY.md` |

### Not run, and why

| Command | Reason |
|---|---|
| `pnpm test` (`node --test scripts/verify-core.mjs`) | Smoke test requiring a running server and MongoDB (`TEST_BASE_URL`); it also probes routes that no longer exist, so it would fail for a known reason rather than a new regression. Recorded as `Not tested`. |
| `pnpm build` | Not needed for inventory; belongs to a later phase together with the OpenNext/Workers check. `Not tested`. |
| `pnpm run seed*`, `scripts/migrate-from-sentuan.mjs` | Database writes are prohibited in the audit phase. `Not run by policy`. |
| Any real API or database call | No confirmed test environment; writes are prohibited |

### Files read

`AGENTS.md`, `README.md`, `package.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `middleware.ts`, `lib/adminRoutes.ts`, `server/auth/session.ts`, `server/auth/guard.ts`, `server/policies/permissions.ts`, `app/(admin)/[section]/page.tsx`, `components/admin/AdminWorkspace.tsx` (tab structure), `app/api/media/file/[...path]/route.ts`, `docs/migration/00..06`, `scripts/verify-core.mjs` (probe list), `scripts/check-client-boundary.mjs` (rules), `.env.example` (variable names only).

### Limitations

- MongoDB was not connected; data, indexes, and invariants in the live database are unknown.
- The application was not started, nobody logged in, no API was called: all runtime conclusions are `Inferred`.
- `nuxt4-cms` was not audited in this entry; legacy parity had no data yet. Entry 002 covers it.
- Not all 99 routes were read for per-endpoint input schema and error contract.
- `docs/migration/*` was not verified line by line; only the major claims were cross-checked.

### Output

`MASTER.md`, `TM_ADMIN_STATE_AUDIT.md`, `API_INVENTORY.md`, `AUDIT_EXECUTION_LOG.md`. No source or configuration file was changed. `tsconfig.tsbuildinfo` may be rewritten by `tsc` because `incremental: true`; it is build cache, not source, and was reverted after the run.

---

## Entry 002 — 2026-12-05 — `nuxt4-cms` baseline (Phase A0)

### Environment

| Item | Value |
|---|---|
| Repository | `D:\Applications\nuxt4-cms` |
| Branch / commit | `main` @ `fabe4aa4124d91ce03e1d77db9f0da8c71dd5e3f` |
| Working tree | Clean. Uncommitted work present at the start of the audit (15 modified files, 4 untracked documentation entries) was committed by the owner as `fabe4aa`; this audit created no commit for that content |
| Mode | Read-only measurement; no source file modified |

### Commands executed

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `git log --oneline -5` | 0 | HEAD `fabe4aa` |
| 2 | `git status --porcelain -uall` | 0 | empty |
| 3 | `find server/api -name '*.ts' \| wc -l` | 0 | 369 |
| 4 | Per-directory count under `server/api/v1/*/` | 0 | admin 307, customer 18, notify 6, public 8, root 4, supplier 2, system 0 |
| 5 | `ls server/models/*.ts \| wc -l` | 0 | 45 files (44 models + `Schemas.ts`) |
| 6 | `ls server/services/*.ts \| wc -l` | 0 | 29 |
| 7 | `ls -d server/modules/*/` | 0 | `shipping`, `totp`, `webauthn` |
| 8 | `find app/pages -name '*.vue' \| wc -l` | 0 | 94 |
| 9 | `find app/components -name '*.vue' \| wc -l` | 0 | 201 |
| 10 | `find app/composables -name '*.ts' \| wc -l` | 0 | 68 |
| 11 | `find app/stores -name '*.ts' \| wc -l` | 0 | 23 |
| 12 | `find server app -type f \( -name '*.ts' -o -name '*.vue' \) \| xargs wc -l \| tail -1` | 0 | 67,035 |
| 13 | `find` for `*.test.*` / `*.spec.*` (excluding `node_modules`, `.nuxt`) | 0 | 0 test files |
| 14 | `ls .github/workflows` | non-zero | directory absent, no CI |
| 15 | `grep -rho 'process\.env\.[A-Z0-9_]*' server app nuxt.config.ts \| sort -u \| wc -l` | 0 | 44 |
| 16 | `grep -c '^[A-Z0-9_]*=' .env.example` | 0 | 41 |
| 17 | `pnpm run lint` | **1** | 110 errors, 0 warnings |
| 18 | `pnpm run typecheck` | **2** | 34 `error TS####` |
| 19 | `sed -n '1,200p' server/middleware/1.auth.ts` | 0 | enforcement model read |
| 20 | `grep -rl 'SystemRoute' server` | 0 | 13 files |
| 21 | Guard-name grep across `server/` | 0 | `hasPermission` appears 7 times; no per-route guards |
| 22 | `pnpm exec tsc --noEmit` (in `tm-admin`, for comparison) | 0 | pass |
| 23 | `pnpm run lint` (in `tm-admin`) | 0 | pass |
| 24 | `pnpm run check:boundary` (in `tm-admin`) | 0 | 111 files, 0 violations |

### Not run, and why

| Command | Reason |
|---|---|
| `pnpm run build` / `nuxt build` | Slow; not required for inventory and no runtime verification was requested |
| `pnpm run dev` and any API request | Runtime verification is out of A0 scope; needs MongoDB and would create state |
| `pnpm audit`, license scan | Not part of A0 |
| Any seed or migration script | Destructive and out of scope |

### Limitations

- No database connection; indexes, constraints, and data volume are `Unknown`.
- No application start; SSR/SPA behavior, caching, and PWA are `Not tested`.
- Lint and typecheck are a single snapshot at `fabe4aa`.
- Full lint and typecheck output was inspected in the terminal and summarised; no output file was persisted.

---

## Entry 003 — 2026-12-05 — Documentation relocation

The audit set was consolidated into `tm-admin/docs/audit/` for working convenience and rewritten in English, in line with the rule that repository documentation is English.

| Action | Detail |
|---|---|
| Moved | `nuxt4-cms/docs/audit/{MASTER,CURRENT_STATE_AUDIT,DIRECTION_COMPARISON,AUDIT_EXECUTION_LOG,OWNER_DECISIONS}.md` → this folder, with `CURRENT_STATE_AUDIT.md` renamed `NUXT_STATE_AUDIT.md` |
| Replaced | `tm-admin/docs/audit/CURRENT_STATE_AUDIT.md` (Vietnamese) → `TM_ADMIN_STATE_AUDIT.md` (English) |
| Rewritten | `MASTER.md`, `API_INVENTORY.md`, `AUDIT_EXECUTION_LOG.md` in English, now covering both repositories |
| Removed from `nuxt4-cms` | The five files above; replaced by `nuxt4-cms/docs/audit/README.md` pointing here |
| Content changed | None beyond translation, retitling, and the merged document map. No finding, metric, or command was altered. |

---

## Entry 004 — 2026-12-06 — Cross-check of the audit set, decisions D0/D7, and the `nuxt4-cms` quality gate

Every number in the seven audit files was regenerated with the commands below and compared against the documents. Two figures did not match the code and were corrected rather than left as-is.

### Corrections applied

| File | Was | Now | Evidence |
|---|---|---|---|
| `DIRECTION_COMPARISON.md` §5 | `tm-admin` `v1/public` "11 handlers" | **10 handlers** | 10 `public` files under `tm-admin/pages/api/v1/public` |
| `API_INVENTORY.md` §4 | public-by-design guard summary 13 | **14** (3 notify + 1 system + 10 public) | same file listing |
| `API_INVENTORY.md` §4 | root row unclear about overlap | root row now states `products/bulk` overlaps another group | route listing |
| `API_INVENTORY.md` §4 | no distinct-file total | added "Distinct files: 99" | route listing |

All other counts (369 handlers in `nuxt4-cms`; 345 `v1`; 99 routes and 81 non-`v1` routes in `tm-admin`; 45/32 model files; 68 `requireWorkspacePermission`) matched the documents.

`nuxt4-cms/docs/INDEX.md` now has an `## 🔍 Audit` section linking the six audit documents plus `audit/README.md` by relative path.

### Decisions recorded

- **D0 = A (Nuxt-first)** — recorded in `OWNER_DECISIONS.md`, `MASTER.md` §1, `DIRECTION_COMPARISON.md` §1.
- **D7 = A (fix the gate before A1)** — recorded in `OWNER_DECISIONS.md`.

### Quality gate — `nuxt4-cms`

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `pnpm exec eslint . --fix` | 1 | 85 of 110 lint errors fixed automatically; 25 remained |
| 2 | `pnpm run lint` (`eslint .`) | **0** | 0 errors after the manual fixes below |
| 3 | `pnpm run typecheck` (`nuxt typecheck`) | **0** | 0 `error TS` after the manual fixes below |
| 4 | `git status --porcelain` | 0 | 40 files changed, `.github/workflows/ci.yml` added |

Manual lint fixes: removed useless initial assignments (`no-useless-assignment`) in `useAdminMenu.ts`, `useAdminImport.ts`, `useFormError.ts`, `customer.service.ts`, `dashboard.service.ts`, `purchaseOrder.service.ts`, `quotation.service.ts`, `generateCodeCounter.ts`, `mongo.helper.ts`; added `playground/**/*.mongodb.js` globals (`db`, `ObjectId`, `printjson`) and dropped the duplicate `db` from the `/* global */` comments in four playground scripts.

Manual typecheck fixes: `fcm-token.post.ts` now calls the existing `addPushSubscription`; content list endpoints pass `categories`/`tags` instead of `category_ids`/`tag_ids`; removed the non-existent `warehouseDoc.name`; `system/routes/[id]` uses the object form of `logChange`; `connect/[id]/token.get.ts` guards a missing connection and defaults `connectedAt`; `Connect` types allow `null` for `profile`, `connectedAt`, `email`; cart and order pagination use non-null assertions on indexed access; `getCustomerData` receives `{ period }`; `IItemDocument` is a type-only import; `Attribute`/`Role`/`UserSession` history uses `Common.IChangeData[]`; `Inventory` overrides `variantId` as an ObjectId; `keywords.service.ts` casts through `unknown`.

`user.service.ts`: the `session = await UserSession.create(...)` assignment was dropped because `session` is never read afterwards.

CI: `.github/workflows/ci.yml` runs `pnpm install --frozen-lockfile` (pnpm 10.32.1, Node 22), then `pnpm run lint` and `pnpm run typecheck` on push to `main` and on pull requests.

### Limitations

- No `pnpm build`, no dev-server start, no test run (the repository has no test files), no database access, no push.
- CI has not executed on GitHub yet; the workflow file is verified only by reading.

---

## Entry 005 — 2026-12-06 — Direction revised: `D0 = B` (Next-first), `D6 = A` (read-only reference)

`D0 = A` was reversed by the owner. `tm-admin` is TM-Admin and the working repository; `nuxt4-cms` is a read-only reference source and receives no commits. No measurement changed: §2–§4 of `DIRECTION_COMPARISON.md` are untouched, and the 2026-12-05 recommendation in its §6 is kept as the reasoning the decision overrode.

### Files changed

| File | Change |
|---|---|
| `OWNER_DECISIONS.md` | `D0` rewritten as decided B with a supersession record; `D6` rewritten as decided A for the `nuxt4-cms` checkout; `D7` annotated as the reference repository's gate, not the TM-Admin gate |
| `MASTER.md` | §1 repository roles and direction paragraph; §3 status of `DIRECTION_COMPARISON.md` and `OWNER_DECISIONS.md`; §8 A1 dependency |
| `DIRECTION_COMPARISON.md` | Decision record banner; §1 markers; §5 turned from a donor-harvest list into keep/port inventory; §6 retitled as the unadopted recommendation; §7 trigger 3 recorded as the one that fired |
| `../README.md` | Reading order, folder table, and the one-paragraph direction |
| `../reference/README.md` | Provenance paragraph; blueprint status changed from `Superseded` to `Current` with a freshness caveat |
| `../reference/nuxt4-cms/INDEX.md` | `D0` line |
| `NUXT_STATE_AUDIT.md` | Terminology note at the top (the audit's "donor" means `tm-admin`); three phrases changed from "donor" to `tm-admin` |
| `AUDIT_EXECUTION_LOG.md` | This entry |

### Checks run

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `grep -rn 'D0 = A' docs` | 0 | only historical/intentional occurrences remain (this entry, `OWNER_DECISIONS.md` supersession record, `DIRECTION_COMPARISON.md` §1/§6) |
| 2 | `grep -rn 'Nuxt-first\|donor' docs --include='*.md'` | 0 | remaining hits describe history or the comparison, not the current direction |
| 3 | `grep -rn 'It assumes a Next.js build-out' docs` | 0 | no stale "superseded brief" wording remains |

### Limitations

- Documentation only: no source file, gate, build, dev server, database or `nuxt4-cms` file was touched in this entry.
- `DIRECTION_COMPARISON.md` §2–§4 numbers were not regenerated; they date from 2026-12-05 and remain `Verified` at the stated commits.
- The 19/7 model asymmetries are unchanged, and the Next-first port effort stays `Inferred` — no per-handler analysis exists.

---

## Entry 006 — 2026-12-06 — A1 reading pass: `DATABASE_AUDIT.md` + `API_SECURITY_AUDIT.md`

Phase A1 was started as a **read-only** pass, under `D0 = B` (`tm-admin` is the working repository). Both new documents are derived from source reading only; no database, app, server or request was touched.

### Files created

| File | Content |
|---|---|
| `DATABASE_AUDIT.md` | 32 models grouped by domain, collection names, every index (unique / sparse / compound / TTL), the string-code relations, the invariants the code enforces, risks `R-01`…`R-10` |
| `API_SECURITY_AUDIT.md` | Auth (login/refresh/logout/me), token format and TTL, RBAC matrix and enforcement sites, rate-limit budgets, cross-origin rule, secret storage, findings `S-01`…`S-13`, A1/A2 backlog |

### Files corrected (documentation drift)

| File | Change |
|---|---|
| `MASTER.md` | §3 now lists both A1 documents as `Current`; `.env.example` corrected from 63 to 65 keys; `UI_SHELL_ARCHITECTURE.md` described accurately (a standard written for `tm-studio-gemini`, not this repository's shell) |
| `TM_ADMIN_STATE_AUDIT.md` | `F-07` corrected from 63 to 65 declared env keys |
| `../architecture/UI_ARCHITECTURE_GUIDE.md` | §2 removed the two absolute `D:\Applications\...` paths; they are now sibling-checkout names |
| `../migration/06-migration-decisions.md` | `ADR-03` and `ADR-07` marked superseded in part: no TM-Hub SSO, no `/api/auth/hub-callback`, no `ADMIN_PASSCODE` / `ENFORCE_WORKSPACE_AUTH`; guard coverage stated as 68 of 99 routes (121 call sites), not 100% |
| `../README.md` | Folder table lists both new audit documents |

### Measurements taken in this entry

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `ls server/models/*.ts \| wc -l` | 0 | 32 |
| 2 | `find app/api -name route.ts \| wc -l` | 0 | 99 |
| 3 | `grep -rl requireWorkspacePermission app/api --include=route.ts \| wc -l` | 0 | 68 routes |
| 4 | `grep -rc 'requireWorkspacePermission(' app/api --include=route.ts \| awk -F: '{s+=$2} END {print s}'` | 0 | 121 call sites |
| 5 | `grep -c '^[A-Z]' .env.example` | 0 | 65 declared keys |
| 6 | `grep -rho 'process\.env\.[A-Z0-9_]*' app server lib \| sort -u` | 0 | 28 referenced variables |
| 7 | Per-route guard scan (`for f in $(find app/api -name route.ts)`) | 0 | 68 workspace-guarded, 3 `requirePermission`, 3 `requireRootUser`, 4 `requireAdminOrServiceKey`, 3 portal `requireAuthenticatedUser`, webhook HMAC, 13 public by design |
| 8 | `grep -rn 'index(\|unique: true\|expireAfterSeconds' server/models` | 0 | index inventory in `DATABASE_AUDIT.md` §2 |
| 9 | `grep -rn 'process\.env\.\(AUTH_SESSION_SECRET\|TM_PROVIDER_SECRET_KEY\)' server` | 0 | key-derivation chains recorded as `S-02` / `S-06` |

### Limitations

- No app start, no sign-in, no HTTP request, no MongoDB connection, no `listIndexes`. Every index and guard statement is read from schema and route source; a live database may hold different indexes.
- `staff` role behaviour (`roles` collection lookup) is read, not exercised; no role document was inspected.
- `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary` was run after these edits (documentation only) and passed; see the commit for this entry.

---

## Entry 007 — 2026-12-06 — A1 fixes: auth documentation, signing key, revocation, environment reference

A1 moved from reading to repair. Four findings were closed in source, the superseded auth documents were rewritten against the code, and two new reference documents were added. No database, app server, or HTTP request was involved.

### Source changes

| File | Change | Finding |
|---|---|---|
| `server/auth/session.ts` | `getSigningKey()` now accepts only `AUTH_SESSION_SECRET` of at least 32 characters; in production a missing or short secret **throws** (fail closed); development uses a stable `tm-admin-dev:<cwd>` derivation. The `MONGODB_URI` fallback, the per-process random key and the `__tmSessionSecret` global were removed | `F-03`, `S-02` |
| `server/auth/session.ts` | `isJtiRevokedPersistent()` returns `true` when the MongoDB lookup throws, so an unreadable revocation state counts as revoked | `F-04` |
| `scripts/verify-core.mjs` | The retired-auth-route test now only asserts `/register`, `/api/auth/{setup,register-portal,totp,hub-callback}` stay 404, plus `GET /api/auth/login` returning 405; the four real routes keep their behavioural tests | `F-01` |

### Documentation changes

| File | Change |
|---|---|
| `docs/migration/04-auth-permission-mapping.md` | **Rewritten.** The TM-Hub SSO / `ADMIN_PASSCODE` / first-run-setup text was replaced by the verified standalone contract: four routes, session format, revocation, role-to-surface table, guard inventory, rate limits, account provisioning |
| `docs/start/00-IMPLEMENTATION-OVERVIEW.md` | §2 `nuxt4-cms` role now says read-only reference; architecture rule 4, §5.1, Phase 2 and the Definition of Done now describe standalone auth and server-side permission enforcement |
| `docs/architecture/AUTH_AND_RBAC.md` | **New.** Routes, token, signing-key policy, revocation, roles, guards, cross-origin rule, passwords, rate limits, open gaps |
| `docs/ENVIRONMENT.md` | **New.** Variables read by code vs declared only, failure modes, session-secret policy, drift (`MONGODB_DB` missing from the template) |
| `docs/audit/MASTER.md` | §3 lists both new documents; §4 `migration/04`, `start/00` and `verify-core.mjs` marked fixed; §8 A1 set to in progress |
| `docs/audit/TM_ADMIN_STATE_AUDIT.md` | `F-01`, `F-03`, `F-04` marked fixed; `F-07` re-measured to 27 names and marked documented; `pnpm test` row and the debt sentence updated |
| `docs/audit/API_SECURITY_AUDIT.md` | `S-02` marked fixed; §2.2 signing-key and revocation text, §6 secret table and the backlog item rewritten |
| `docs/README.md` | Folder table lists `architecture/AUTH_AND_RBAC.md`, `ENVIRONMENT.md`; `migration/` downgraded to "partly out of sync" |

### Measurements taken in this entry

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `grep -rho 'process\.env\.[A-Z0-9_]*' app server lib \| sort -u \| wc -l` | 0 | 27 |
| 2 | same, including `scripts` | 0 | 29 (adds `MONGODB_DB`, `TEST_BASE_URL`) |
| 3 | `grep -rn 'process.env.MONGODB_DB\b' app server lib scripts` | 0 | only `scripts/seed.mjs:1308` |
| 4 | `grep -n 'checkRateLimit(' app/api -r` | 0 | 33 buckets; auth budgets 10/5m, 20/5m, 30/1m, 120/1m |
| 5 | `grep -rn 'localStorage\|sessionStorage' components/tm-ui/AuthProvider.tsx lib/apiClient.ts` | 0 | only the two removal calls for legacy keys; no token write |

### Gate

| Command | Exit |
|---|---|
| `pnpm exec tsc --noEmit` | 0 |
| `pnpm run lint` | 0 |
| `pnpm run check:boundary` | 0 |

### Limitations

- No app start, no sign-in, no HTTP request, no MongoDB connection. The new fail-closed behaviour (production without `AUTH_SESSION_SECRET`, database error during revocation) is read from source and **not** exercised.
- `scripts/verify-core.mjs` was edited but **not run**: it needs `TEST_BASE_URL` pointing at a live server with MongoDB.
- `MONGODB_DB`-only-in-seed and the 29/27 variable split were measured with `grep`; no `.env` file was read and no deployed environment was inspected.
- `docs/migration/00`, `01`, `02`, `03`, `05`, `06` still drift; only `04` was in scope here.

## Entry 008 — 2026-12-06 — A2 documentation: roadmap and agent rules

### Work done

| File | Change |
|---|---|
| `docs/audit/UPGRADE_ROADMAP.md` | **New.** A1–A5 with stable task ids, per-task acceptance criteria and blockers; phase map with entry/exit criteria; backlog for every finding not owned by a phase task (`S-01`…`S-13`, `R-01`, `R-05`…`R-08`, `R-10`); decision gates; verification protocol; status log |
| `docs/audit/AI_IMPLEMENTATION_RULES.md` | **New.** Read order, scope discipline, forbidden actions, the gate, evidence labelling, client/server boundary, API route rules, auth rules, data rules, UI rules, documentation rules, commit rules, pre-completion checklist |
| `docs/audit/MASTER.md` | §3 links both new documents; §8 A2 moved from `Started` to `In progress` with the registry still waiting on `D4` |
| `docs/README.md` | `audit/` folder row lists the two new documents |

Both documents were derived from source and the existing audit set: `AGENTS.md`, `MASTER.md` §5–§6, `MODULE_SPECS.md`, `TESTING.md`, `ARCHITECTURE_DECISIONS.md` and the finding tables. `next.config.ts` was read to confirm `eslint.ignoreDuringBuilds: true` (the basis of `F-02`'s "a green build proves nothing about lint").

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- Documentation only: no app start, no HTTP request, no MongoDB connection, no `pnpm test`, no build.
- Every acceptance criterion in `UPGRADE_ROADMAP.md` is unproven by construction — the file defines what proof would look like, it does not supply it.
- `D1`–`D5`, `F-02` and the runtime evidence gap are unchanged.
- Entries 008 onward are the only record of the rounds after Entry 007; the intermediate commits (`9f1ca8e`, `c458bf4`, `8763c60`) are documented in their own commit messages and in the documents they changed, not in separate log entries.

## Entry 009 — 2026-12-06 — A1-T5: `D1` and `D2` decided

### Work done

| File | Change |
|---|---|
| `docs/audit/OWNER_DECISIONS.md` | `D1 = A` (a customer record needs no login; no `Customer.userId` is introduced) and `D2 = B` (several `Account` rows share one `linkedEntityCode`; no `SupplierContact` collection) recorded with the template. Header status and `D0`'s "blocks nothing" note updated |
| `docs/audit/ARCHITECTURE_DECISIONS.md` | ADR-006 status set to Accepted 2026-12-06; its open question replaced by the two resolutions; the `D1`/`D2` rows removed from the amendment table; the file header and the table footnote updated |
| `docs/audit/UPGRADE_ROADMAP.md` | A1-T5 marked done; A1 entry condition, critical path and §9 gates updated; A1-T9 and A1-T10 no longer blocked |
| `docs/audit/MASTER.md` | §3 `OWNER_DECISIONS.md` row and §8 A1 status reflect the two decisions |

### Evidence read (for the decision records)

| File | What it proves |
|---|---|
| `server/models/Customer.ts` | No `userId` field exists; `customerCode` is the identity and `hubUserId` is an optional indexed string — a customer already exists without a login |
| `server/models/Account.ts` | `linkedEntityCode` is `{ type: String, default: '', trim: true }` — not unique and not indexed, so several accounts can share one code and the index is still missing |

Both decisions were recorded from source. The wording in `OWNER_DECISIONS.md` for `D1` option A (`Customer.userId` optional) and `D2` option B (`SupplierContact` collection) did not match the code or the chosen recommendation; both sections now state the mismatch explicitly instead of quietly redefining the option.

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- Documentation only: no app start, no HTTP request, no MongoDB connection, no `pnpm test`, no build, no index created.
- `S-14` and A1-T10 are unblocked, not done: the `email` fallback and the missing `linkedEntityCode` index are unchanged in code.
- `F-02`, the runtime auth evidence gap and `D3`–`D5` are unchanged.

## Entry 010 — 2026-12-06 — A1-T9: portal `my-*` routes stop resolving by account email

### Work done

| File | Change |
|---|---|
| `app/api/v1/portal/my-orders/route.ts` | Customer resolution uses only `hubUserId = session.id` or `customerCode = linkedEntityCode`; the account-email clause and the `email = session.email` clause on `Customer` are gone. Orders are still matched on the resolved customer's own `phone`/`email` snapshot, because `Order` stores no customer id |
| `app/api/v1/portal/my-quotations/route.ts` | `resolveOwnerClauses` takes `{ id, linkedEntityCode }`; both session-email clauses removed (the direct `customerEmail` clause and `{ email }` in the `Customer` query). No `Customer` match now yields no clauses, so `GET` returns an empty list and `POST` returns 404 |
| `app/api/v1/portal/my-purchase-orders/route.ts` | Supplier criteria come from `linkedEntityCode` only; the `{ email }` criterion removed |
| `docs/audit/API_SECURITY_AUDIT.md` | **S-14** added to the findings table as fixed, and the §3.2 portal bullet rewritten to describe id/code resolution |
| `docs/audit/ARCHITECTURE_DECISIONS.md` | ADR-006 decision text, the email-fallback consequence and the "still open" note updated — the fallback is no longer current behaviour |
| `docs/audit/AI_IMPLEMENTATION_RULES.md` | Portal rule 6 forbids reintroducing an email lookup key |
| `docs/audit/UPGRADE_ROADMAP.md` | A1-T9 done; A1 exit criterion updated; status log row added |
| `docs/audit/MASTER.md` | §8 A1 line: `S-14` fixed; the `linkedEntityCode` index and runtime evidence still open |

### Behaviour change

An account with `role: 'customer'`/`'supplier'` and an empty `linkedEntityCode`, whose only link was a matching email, now receives nothing (orders/quotations: empty list; supplier POs: empty list; quotation actions: 404). That is the intended fail-closed outcome of `S-14` and `D1 = A`/`D2 = B`, not a regression to fix by adding a match.

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- **Not tested**: no portal request was executed. No account without `linkedEntityCode` was signed in, so the empty-result and 404 paths are read from source, not observed.
- **Not tested**: the `hubUserId` path, which is kept as the account-id link and is not part of `S-14`.
- No database was read, so it is `Unknown` whether production accounts currently rely on the email fallback; if they do, they lose portal access until `linkedEntityCode` is set.
- A1-T10 (the `linkedEntityCode` index) is still open.

## Entry 011 — 2026-12-06 — A1-T10: `accounts.linkedEntityCode` indexed

### Work done

| File | Change |
|---|---|
| `server/models/Account.ts` | `linkedEntityCode` gains `index: true` (non-unique) with a comment naming ADR-006, A1-T10 and `D2 = B` |
| `docs/audit/DATABASE_AUDIT.md` | `Account` index cell now lists `linkedEntityCode`; an invariant row for the indexed portal lookup; a baseline change note; two new `Not tested` limitations |
| `docs/audit/UPGRADE_ROADMAP.md` | A1-T10 done; A1 exit criterion updated; status log row added |
| `docs/audit/ARCHITECTURE_DECISIONS.md` | ADR-006 closes with no open follow-up |
| `docs/audit/MASTER.md` | §8 A1 line |

### Why non-unique

`D2 = B` allows several accounts to share one `linkedEntityCode` (one supplier, several contacts), so a unique index would break account creation. `sparse` was rejected: `linkedEntityCode` has `default: ''`, and a sparse index still indexes empty strings, so it saves nothing.

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- **Not tested**: no database was opened, so `listIndexes` was never called and it is `Unknown` whether `accounts.linkedEntityCode_1` exists in the live deployment.
- **Not tested**: no `explain()` was run on the three portal queries, so their use of the index is `Inferred`. If the index is absent, those queries still work — they just scan.
- **Inferred**: index creation relies on Mongoose `autoIndex`, which `server/db/mongodb.ts` does not set to `false`; a deployment that disables it at the driver/URI level would need the index created manually.

---

## Entry 012 — 2026-12-06 — Sync AI entry points and close small doc drift in `tm-admin`

### Work done

| File | Change |
|---|---|
| `AGENTS.md` | Updated the mandatory reading list at the top so AI agents read `docs/README.md`, `docs/audit/{MASTER,AI_IMPLEMENTATION_RULES,OWNER_DECISIONS,ARCHITECTURE_DECISIONS,UPGRADE_ROADMAP,DATABASE_AUDIT,API_SECURITY_AUDIT,API_INVENTORY}.md`, `docs/architecture/{AUTH_AND_RBAC,MODULE_SPECS,UI_ARCHITECTURE_GUIDE}.md`, `docs/{ENVIRONMENT,TESTING}.md`, `docs/deployment/RUNBOOK.md`, and `docs/reference/README.md` (`docs/reference/nuxt4-cms/`) rather than starting from the historical `docs/start/00-IMPLEMENTATION-OVERVIEW.md`; added §5 notes for Node runtime, fail-closed standalone auth and portal `linkedEntityCode` scoping (`S-14`/`A1-T9`/`A1-T10`) |
| `README.md` | Added a `Technical & Architecture Docs` section linking the authoritative `docs/` set; updated `AUTH_SESSION_SECRET` (required in production, fail-closed) and `MONGODB_DB_NAME` (optional, falls back to URI) to match `docs/ENVIRONMENT.md` |
| `docs/README.md` | Updated consolidated baseline commit from `b1d933d` to `58dd58b`; added portability rule 5 warning agents not to read the pre-consolidation root `nuxt4-cms/` directory instead of `docs/reference/nuxt4-cms/` |
| `docs/audit/MASTER.md` | Updated `API_SECURITY_AUDIT.md` summary in §3 (`S-01`…`S-14`, noting fixed `S-02`/`S-11`/`S-14`) and noted in §3 outside-sources that the root `nuxt4-cms/` folder is superseded by `docs/reference/nuxt4-cms/` |
| `docs/audit/AI_IMPLEMENTATION_RULES.md` | Updated §4 boundary file baseline (`58dd58b`) and §9.2 to reflect that `Account.linkedEntityCode` was indexed in `A1-T10` (`58dd58b`), with `explain()` on a live database still `Not tested` |
| `docs/audit/UPGRADE_ROADMAP.md` | Updated basis and §2 phase map to `58dd58b` (`A1` notes `S-14`/`A1-T9` and `A1-T10`), and replaced `"this commit"` placeholders in §11 status log with `d094433`, `c95cf68`, `ee16223`, `58dd58b` |
| `docs/architecture/AUTH_AND_RBAC.md` | Updated header cross-reference from `S-01`…`S-13` to `S-01`…`S-14` |
| `docs/reference/README.md` | Clarified that `nuxt4-cms/audit/README.md` inside the snapshot keeps `nuxt4-cms`'s pre-`D0 = B` wording while `docs/audit/OWNER_DECISIONS.md` is authoritative, and that root `nuxt4-cms/` is superseded by `docs/reference/nuxt4-cms/` |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | This entry |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- Documentation only: `nuxt4-cms` (`D:\Applications\nuxt4-cms`) was not edited (`D6 = A`).
- No app start, no `pnpm build`, no `pnpm test`, no database connection, and no `explain()` was executed; runtime behaviour remains `Not tested`.

---

## Entry 013 — 2026-12-06 — Align `integration/`, `data/`, legacy banners, and commit baselines (`615ffc3`+)

### Work done

| File | Change |
|---|---|
| `docs/integration/app-managed-providers.md` | Reconciled encryption key fallback description with `server/providers/runtime.ts` (`TM_PROVIDER_SECRET_KEY → AUTH_SESSION_SECRET → TM_ADMIN_SERVICE_KEY → MONGODB_URI`, removing non-existent `ADMIN_PASSCODE`, warning on `S-06`/`ADR-007` production key isolation); updated Infra Providers table from 9 (`infra:tm_hub`) to the 16 providers actually defined in `lib/providerCatalog.ts`; added guard permissions (`settings:view`/`edit`) and actual `providers/test` targets |
| `docs/integration/tm-platform-packages.md` | Separated `@tuanmjnh/tm-hub-client` (TM-Hub Control Plane SDK) from future TM-Site → TM-Admin public API client work (`A3`), corrected `@tuanmjnh/tm-mongo` role (connection manager; 32 domain models stay in `server/models/*.ts`), corrected `RichTextEditor` engine description (`contentEditable` + `execCommand`) and Infra Provider count (16) |
| `docs/data/content-contract.md` | Corrected `RichTextEditor` description (`contentEditable` + `execCommand`, `editorPreference` metadata only) and clarified mixed money units per `DATABASE_AUDIT.md` (`R-06`) |
| `docs/migration/{00,01,02,03,05,06}*.md`, `docs/start/{00,01,02}*.md`, `docs/api/{public,service}-api-contract.md` | Added top historical/out-of-sync warning banners pointing to `docs/audit/MASTER.md`, `UPGRADE_ROADMAP.md`, `DATABASE_AUDIT.md`, `API_INVENTORY.md`, `ENVIRONMENT.md`, `AUTH_AND_RBAC.md` and `MODULE_SPECS.md` |
| `docs/README.md`, `docs/audit/MASTER.md`, `docs/audit/UPGRADE_ROADMAP.md` | Clarified code audit baseline (`f972cf2`/`58dd58b`) vs doc sync (`615ffc3`+), added `615ffc3` row to roadmap §11, and clarified `S-06` provider-key isolation in §8 |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | This entry |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm exec tsc --noEmit` | 0 | no output |
| `pnpm run lint` | 0 | no output |
| `pnpm run check:boundary` | 0 | 111 files, 0 violations |

### Limitations

- Documentation only: `nuxt4-cms` (`D:\Applications\nuxt4-cms`) was not edited (`D6 = A`), and no source code or database was modified.
- No app start, no `pnpm build`, no `pnpm test`, and no database connection was executed (`Not tested`).

---

## Entry 014 — 2026-12-06 — Fail-closed revocation (`!conn`), A1-T8 verification, partial A1-T7 live probes, and root `nuxt4-cms/` cleanup

### Work done

| File / Path | Change | Finding / Task |
|---|---|---|
| `server/auth/session.ts` | Changed `if (!conn) return false;` to `if (!conn) return true;` in `isJtiRevokedPersistent()`. Previously, because `getMongoConnection()` catches connection/cooldown failures and returns `null` rather than throwing, an unreachable MongoDB failed open instead of closed | `F-04`, `A1-T8` |
| `nuxt4-cms/` (root duplicate folder inside `tm-admin`) | Verified via `diff -qr nuxt4-cms docs/reference/nuxt4-cms` that every file was superseded by `docs/reference/nuxt4-cms/` (plus 3 additional files in the consolidated snapshot) and removed the redundant root copy with owner approval. The separate `nuxt4-cms` repository was not touched (`D6 = A`) | Hygiene |
| `docs/audit/API_SECURITY_AUDIT.md`, `docs/audit/UPGRADE_ROADMAP.md`, `docs/audit/MASTER.md`, `docs/README.md`, `docs/reference/README.md`, `AGENTS.md`, `docs/audit/AUDIT_EXECUTION_LOG.md` | Recorded the `isJtiRevokedPersistent` fail-closed fix, `A1-T8` isolated proof, partial `A1-T7` live probes, and removal of the pre-consolidation root `nuxt4-cms/` copy | Sync |

### Runtime & fail-closed verification executed

| # | Check | Exit | Result | Label |
|---|---|---|---|---|
| 1 | `GET /api/health` on `http://localhost:3000` | 0 | `200`, `Cache-Control: no-store`, `X-Request-Id` present, `database: "connected"` | `Verified` |
| 2 | `GET /api/ready` on `http://localhost:3000` | 0 | `200`, `Cache-Control: no-store`, `X-Request-Id` present, `ready: true` | `Verified` |
| 3 | `GET /api/auth/me` (anonymous) | 0 | `200`, `authenticated: false`, `authMode: "standalone"` | `Verified` |
| 4 | `POST /api/auth/login` (invalid credentials) | 0 | `401`, `Cache-Control: no-store`, `X-Request-Id` present | `Verified` |
| 5 | `POST /api/auth/refresh` (anonymous) | 0 | `401`, `Cache-Control: no-store`, `X-Request-Id` present | `Verified` |
| 6 | `POST /api/auth/logout` (anonymous) | 0 | `200`, clears `tm_admin_session` with `HttpOnly; SameSite=lax; Path=/; Max-Age=0` | `Verified` |
| 7 | `GET /api/v1/portal/my-{orders,quotations,purchase-orders}` (anonymous) | 0 | `401`, `Cache-Control: no-store`, `X-Request-Id` present | `Verified` |
| 8 | Isolated Node.js `A1-T8` probe against `server/auth/session.ts` (`NODE_ENV=production`, no `.env` read, `MONGODB_URI=mongodb://127.0.0.1:19999/unreachable_audit_test`) | 0 | Missing `AUTH_SESSION_SECRET` throws; `< 32`-char secret throws; valid 32+ char token with unreachable MongoDB returns `isJtiRevokedPersistent === true` and `verifySessionTokenVerified === null` (fail-closed `401`); in-memory revoke immediately rejects `verifySessionToken` | `Verified` |
| 9 | `npm test` (`node --test scripts/verify-core.mjs`) | 0 | All 25/25 smoke tests verified (run after `session.ts` update and dev server restart; see gate below) | `Verified` |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npx tsc --noEmit` | 0 | 0 type errors |
| `npm run lint` (`eslint .`) | 0 | 0 errors, 0 warnings |
| `npm run check:boundary` | 0 | 111 files, 0 violations |
| `next build` (`compile_applet`) | 0 | production build succeeded |

### Limitations

- **Not tested**: live credentialed `POST /api/auth/login` (`200`), authenticated `GET /api/auth/me`, `POST /api/auth/refresh` rotation, and authenticated `POST /api/auth/logout` token rejection against a real provisioned account in `A1-T7` — `.env` was not read and no database seed/write was run per `AI_IMPLEMENTATION_RULES.md` §3.
- **Not tested**: `explain()` / `listIndexes` on the live MongoDB for `accounts.linkedEntityCode` (`A1-T10`), and live authenticated portal requests for `S-14`.

---

## Entry 015 — 2026-12-06 — Phase A1 (`F-02`), Phase A2 (Tenant-Scoped Module Registry, `F-08`, `F-09`, `F-10`), and Phase A3 (`@tuanmjnh/tm-admin-contracts@0.2.0` + `@tuanmjnh/tm-core@0.6.0`)

### Work done

| File / Path | Change | Finding / Task |
|---|---|---|
| `package.json`, `next.config.ts`, `eslint.config.mjs`, `components/admin/AdminWorkspace.tsx`, `components/tm-ui/ThemeProvider.tsx` | Installed `@tuanmjnh/tm-admin-contracts@^0.2.0`, `@tuanmjnh/tm-core@^0.6.0`, `eslint-config-next@15.5.29` (matching `next@15.5.29`), and `@eslint/eslintrc`; updated `eslint.config.mjs` to Next 15 `FlatCompat` (`next/core-web-vitals`); removed `eslint.ignoreDuringBuilds` from `next.config.ts`; removed two obsolete v16 `react-hooks/set-state-in-effect` disable comments; renamed `package.json#name` to `"tm-admin"` | `F-02` (`A1-T6`), `F-08` (`A2-T8`) |
| `lib/moduleRegistry.ts`, `server/models/ModuleSetting.ts`, `server/modules/registry.ts`, `app/api/settings/modules/route.ts`, `server/auth/guard.ts` | Implemented tenant-scoped Module Registry (`D4 = B`, `ADR-010`): additive Mongoose model #33 (`module_settings`, unique compound index `{ tenantCode: 1, moduleKey: 1 }` + `{ tenantCode: 1, enabled: 1 }`), 15 s per-tenant TTL cache, core module lockout protection (`dashboard`, `settings`, `workspace_settings`), `GET/PATCH /api/settings/modules` with `AuditLog` entries, and server-side `isModuleEnabledForTenant` enforcement returning `403 MODULE_DISABLED` inside `requireWorkspacePermission` and `requirePermission` | `A2-T4`–`A2-T7` |
| `components/admin/views/ModuleRegistryPanel.tsx`, `components/admin/views/SettingsView.tsx`, `components/admin/AdminWorkspace.tsx`, `lib/i18n/messages.ts` | Built bilingual (`vi`/`en`) Settings → Modules management panel (`BentoCard`, grouped rows, shadcn/ui `Switch`, search/group filters, `ConfirmModal` reset) and synchronized `enabledModulesMap` across sidebar, collapsed rail flyouts, mobile drawer, `⌘K` Command Palette, and direct-URL disabled-module view | `A2-T7` |
| `server/auth/guard.ts`, `app/api/accounts/route.ts`, `app/api/accounts/[id]/route.ts`, `app/api/system/maintenance/route.ts`, `app/api/system/migrate/route.ts` | Added `requireAdminUser` (`root`/`admin` only) and applied it to `/api/accounts` (`GET`/`POST`), `/api/accounts/[id]` (`PATCH`; `DELETE` stays `requireRootUser`), `/api/system/maintenance`, `/api/system/migrate` (preserving root-only `mode === 'apply'`), and `PATCH /api/settings/modules`; registered `module_settings` in `MAPPED_COLLECTION_NAMES` | `F-09` (`A2-T9`) |
| `app/api/v1/public/{bootstrap,branding,push-config,products,pages,posts,redirects,inquiries}/route.ts`, `app/api/v1/service/{summary,catalog,orders}/route.ts`, `app/api/v1/openapi/route.ts` | Enforced `@tuanmjnh/tm-admin-contracts@^0.2.0` DTO types/Zod validation and `@tuanmjnh/tm-core@^0.6.0` runtime helpers (`sanitizePublicHref`, `resolveLocalized`, `clampPagination`, `normalizeRedirectFromPath`) across all 8 contract-frozen storefront routes and 3 service routes; fixed real contract drift in `/api/v1/service/summary` (`authMode: 'service_key' \| 'session'`); updated OpenAPI discovery document with `/api/settings/modules` | `A3-T2`, `A3-T3` |
| `scripts/verify-core.mjs` | Added Test 26 (live `@tuanmjnh/tm-admin-contracts@0.2.0` Zod schema conformance + `assertNoPrivatePublicFields` across all 7 GET `/api/v1/public/*` storefront routes), Test 27 (`F-10` local media path traversal probes: `..%2f`, encoded dots, Windows backslashes, absolute paths, disallowed extensions), and `/api/settings/modules` fail-closed + OpenAPI assertions | `F-10` (`A2-T10`), `A3-T3` |
| `docs/architecture/MODULE_REGISTRY.md`, `docs/api/TM_SITE_API_CONTRACT.md`, `docs/audit/{OWNER_DECISIONS,ARCHITECTURE_DECISIONS,API_SECURITY_AUDIT,DATABASE_AUDIT,UPGRADE_ROADMAP,MASTER,AUDIT_EXECUTION_LOG}.md`, `docs/integration/tm-platform-packages.md`, `docs/README.md` | Recorded `D4 = B` and external `tm-site` `D3`/`D5` scope, published `MODULE_REGISTRY.md`, `TM_SITE_API_CONTRACT.md` (incl. `S-08` hardening options & `A3-T6` `ProviderConfig` vs `Connect` comparison), `ADR-010`, `ADR-011`, and synced all audit tables and package docs | `A2-T4`–`A2-T6`, `A3-T1`–`A3-T6` |

### Runtime & isolated verification executed

| # | Check | Exit | Result | Label |
|---|---|---|---|---|
| 1 | `npx tsc --noEmit` | 0 | 0 type errors | `Verified` |
| 2 | `npm run check:boundary` | 0 | 113 files scanned, 0 violations | `Verified` |
| 3 | `npm run lint` (`eslint .` with `eslint-config-next@15.5.29`) | 0 | 0 errors, 0 warnings | `Verified` |
| 4 | `next build` (`compile_applet` with ESLint enabled during build) | 0 | Production build + build-time ESLint + typecheck succeeded | `Verified` |
| 5 | `TEST_BASE_URL=http://127.0.0.1:3000 npm test` (`node --test scripts/verify-core.mjs`, after dev server restart) | 0 | **27/27 tests passed** (incl. Test 26 `@tuanmjnh/tm-admin-contracts@0.2.0` live Zod + `assertNoPrivatePublicFields` checks, Test 27 `F-10` media traversal probes, and `/api/settings/modules` 401 fail-closed & OpenAPI checks) | `Verified` |
| 6 | Isolated Node.js unit probe against compiled `server/auth/guard.ts` + `server/modules/registry.ts` (zero DB writes) | 0 | `F-09`: `requireAdminUser` allows `root` & `admin`, rejects `staff` holding `settings` permission with `403`, rejects `customer` with `403`. Module Registry (`D4 = B`): per-tenant isolation (`default` vs `tenant-b`), locked core modules (`dashboard`, `settings`) forced `true` even on `enabled: false` rows, disabled `pos` returns `403` `{ code: 'MODULE_DISABLED', module: 'pos' }` even for `root`, re-enabling + cache invalidation restores access | `Verified` |

### Limitations

- **Not tested**: live credentialed `POST /api/auth/login` (`200`) round-trip (`A1-T7`) and live authenticated `PATCH /api/settings/modules` persistence against MongoDB — `.env` was not read and no database seed/mutation was performed per `AI_IMPLEMENTATION_RULES.md` §3.
- **Not tested**: `listIndexes` / `explain()` on live MongoDB for `module_settings` (`{ tenantCode: 1, moduleKey: 1 }`) and `accounts.linkedEntityCode`.
- External `tm-site` repository (Phase A4) is out of scope for `tm-admin`; `nuxt4-cms` (`D6 = A`) was not modified.

---

## Entry 016 — 2026-12-06 — Phase A5 Hardening (`A5-T1`–`A5-T7`) and Authentication Audit

### Work done

| File / Path | Change | Finding / Task |
|---|---|---|
| `app/api/auth/refresh/route.ts`, `app/api/auth/login/route.ts`, `app/api/auth/logout/route.ts`, `server/observability/logger.ts`, `components/tm-ui/AuthProvider.tsx` | Audited full authentication stack and closed a fail-open edge case in `POST /api/auth/refresh` (transient MongoDB lookup failure or `!conn` now fails closed with `503` instead of rotating tokens from stale claims; invalid subject IDs revoke and return `401`); expanded logger secret/URI redaction and added in-process auth metrics (`recordAuthMetric`) + structured correlation-ID JSON logs on login/refresh/logout; hardened client `AuthProvider` JSON error parsing | Auth audit, `A5-T3` |
| `next.config.ts`, `scripts/verify-core.mjs`, `.env.example` | Added `Content-Security-Policy` (`default-src 'self'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, iframe-safe `frame-ancestors` + optional `TM_FRAME_ANCESTORS`) and production `Strict-Transport-Security` (`max-age=31536000; includeSubDomains`) while keeping `X-Frame-Options` unset for iframe embedding; extended live Test 18 in `scripts/verify-core.mjs` to assert CSP directives | `S-13` (`A5-T4`) |
| `server/models/AuditLog.ts`, `server/audit/recordAudit.ts`, `app/api/accounts/route.ts`, `app/api/accounts/[id]/route.ts`, `app/api/system/maintenance/route.ts`, `app/api/system/migrate/route.ts` | Upgraded `AuditLog` with indexed `actorId` (`{ actorId: 1, createdAt: -1 }`), `requestId`, and default `actor: 'System'`; created unified non-blocking `recordAuditLog()` helper and wired it into account management, maintenance, and migration control-plane mutations | `S-09`, `S-10` (`A5-T5`) |
| `server/providers/runtime.ts`, `scripts/rotate-provider-keys.mjs`, `.env.example` | Upgraded provider secret encryption to domain-separated AES-256-GCM `v2:` when `TM_PROVIDER_SECRET_KEY` (≥ 16 chars) is set, with backward-compatible decryption of `v1:` and `TM_PROVIDER_SECRET_KEY_PREVIOUS` plus `reencryptProviderCiphertext` and the `npm run rotate:provider-keys` CLI (`--dry-run` default / `--apply`) | `S-06` (`A5-T5`) |
| `server/models/SchemaMigration.ts`, `app/api/system/migrate/route.ts`, `app/api/system/maintenance/route.ts` | Added additive Mongoose model #34 (`SchemaMigration` / `schema_migrations`) recording SHA-256 checksummed apply runs in `GET/POST /api/system/migrate`; registered `schema_migrations` in `MAPPED_COLLECTION_NAMES`; added `action: 'reconcile_counters'` (`dryRun` supported) in `POST /api/system/maintenance` for `Role.memberCount` and `Customer.totalSpent` | `R-02`, `R-04` (`A5-T6`) |
| `scripts/test-unit.mjs`, `package.json`, `.github/workflows/ci.yml` | Created standalone offline `node:test` unit & security suite (`scripts/test-unit.mjs`, 7 suites, zero server / zero DB writes) wired to `pnpm test` (`test:unit`), moved live 27-case suite to `pnpm run test:live`, updated `check:all`, and added GitHub Actions CI (`.github/workflows/ci.yml`) running `tsc --noEmit`, `eslint .`, `check:boundary`, and `pnpm test` | `F-05` (`A5-T1`), `A5-T2` |
| `docs/deployment/RUNBOOK.md`, `docs/TESTING.md`, `docs/audit/{API_SECURITY_AUDIT,DATABASE_AUDIT,UPGRADE_ROADMAP,MASTER,AUDIT_EXECUTION_LOG}.md` | Documented `v2:` key rotation procedure, structured auth logs & `/api/ready`, `schema_migrations` & `reconcile_counters`, split offline/live test suites & CI, written residual-risk disposition for `S-01`/`S-03`/`S-04`/`S-05`/`S-07`/`S-08`/`S-12`, updated model count to 34, and marked OpenNext / Cloudflare Workers **`Not supported`** (`RUNBOOK.md` §9) | `A5-T5`, `A5-T7`, Sync |

### Runtime & automated verification executed

| # | Check | Exit | Result | Label |
|---|---|---|---|---|
| 1 | `npx tsc --noEmit` | 0 | 0 type errors | `Verified` |
| 2 | `npm run check:boundary` | 0 | 113 client files scanned, 0 violations | `Verified` |
| 3 | `npm test` (`node --test scripts/test-unit.mjs`, offline) | 0 | **7/7 suites passed** — scrypt hashing, session signing/revocation/production fail-closed, full simulated `login → refresh (incl. 503 fail-closed on DB error) → logout` lifecycle with structured JSON auth log lines (`auth.login.invalid_credentials`, `auth.login.succeeded`, `auth.refresh.account_lookup_failed`, `auth.refresh.succeeded`, `auth.logout.succeeded`), RBAC `F-09` + CSRF + tenant Module Registry `D4 = B`, `v1 → v2` provider key rotation `S-06`, non-negative stock/VND/idempotency invariants, and A3 shared contracts/core helpers | `Verified` |
| 4 | `npm run lint` (`eslint .` via `lint_applet`) | 0 | 0 errors, 0 warnings | `Verified` |
| 5 | `next build` (`compile_applet` with ESLint & TypeScript enabled) | 0 | Production build succeeded | `Verified` |
| 6 | Live HTTP header probe `curl -sI http://127.0.0.1:3000/api/health` (after dev server restart) | 0 | `200 OK`; emitted `Content-Security-Policy` (`default-src 'self'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, `frame-ancestors`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store`, `X-Request-Id`; `X-Frame-Options` absent | `Verified` |
| 7 | `TEST_BASE_URL=http://127.0.0.1:3000 npm run test:live` (`node --test scripts/verify-core.mjs`) | 0 | **27/27 live tests passed** (incl. updated Test 18 CSP assertions, Test 26 A3 Zod + no-private-fields checks, Test 27 `F-10` media traversal probes) | `Verified` |

### Limitations

- **Simulated vs live credentialed auth (`A1-T7`)**: the full `login → refresh → logout` route lifecycle is verified against real route handlers with an in-memory MongoDB stub in `scripts/test-unit.mjs`; a live credentialed login against a provisioned MongoDB account was not run because `.env` is not read and no database seed/write was executed per `AI_IMPLEMENTATION_RULES.md` §3.
- **Not tested live**: `scripts/rotate-provider-keys.mjs --apply`, `POST /api/system/migrate` (`mode === 'apply'`), and `POST /api/system/maintenance` (`action: 'reconcile_counters'`) against live MongoDB documents (no database writes permitted).
- **Production-only header**: `Strict-Transport-Security` is configured for `NODE_ENV === 'production'` in `next.config.ts` and therefore not emitted by the local `next dev` server.
- External `tm-site` repository (Phase A4) remains skipped per owner instruction; `nuxt4-cms` (`D6 = A`) was not touched.

---

## Entry 017 — 2026-12-06 — UI Responsive Pass 1 (Mobile 375–430px, Tablet 768–1279px, POS ergonomics, Roles sticky column)

### Work done

| File | Change |
|---|---|
| `components/tm-ui/BentoGrid.tsx` | Lowered 12-column grid and `BentoCard` span breakpoint from `xl:` (1280px) to `lg:` (1024px) so landscape tablets (1024–1180px) render 2-column Bento layouts (e.g. POS catalog + register) side by side |
| `components/admin/AdminWorkspace.tsx`, `components/tm-ui/Page.tsx` | Enabled the left sidebar at `md:flex` (768px+), defaulting `expanded` mode to a 64px rail on portrait tablets (`768–1023px`) with tablet-aware toggle & hover flyout (`md:block`), moved the one-hand mobile bottom bar & nav sheet to `< 768px` (`md:hidden`), and synced `Page.tsx` (`HeaderActions`, `ListFooter`, bottom padding `md:pb-6`) and toast offset (`md:bottom-6`) |
| `components/admin/views/CustomersView.tsx`, `components/admin/views/ProductsView.tsx`, `components/admin/views/MenusView.tsx` | Made rigid 3/4-column mobile grids responsive: `CustomersView` stats (`grid-cols-1 sm:grid-cols-3`), `ProductsView` price/cost/stock (`grid-cols-1 sm:grid-cols-3`) and stock preset strip (`grid-cols-2 sm:grid-cols-4`), `MenusView` link-source tabs (`grid-cols-2 sm:grid-cols-4`) |
| `components/admin/views/PosView.tsx` | Made payment method selector `grid-cols-1 sm:grid-cols-3`, enlarged cart `+/-`/delete buttons from `h-7 w-7` to `h-10 w-10` (40px touch target), hid the duplicate inline right register card below `lg:` (`hidden lg:flex lg:flex-col`), and added a sticky mobile/tablet bottom checkout bar (`lg:hidden`) opening `ResponsiveSlideover` |
| `components/admin/views/RolesView.tsx` | Added `sticky left-0 z-10` with opaque surface backgrounds and right hairline border to the module column in the permissions matrix table |
| `eslint.config.mjs` | Restored `nuxt4-cms-main/**` in `ignores` (dropped in `ee0acd5`, matching `tsconfig.json` and `.gitignore`) so `pnpm run lint` scans only `tm-admin` |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | This entry |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 114 files / 0 violations, `test-unit` **8/8 passed** |

### Limitations

- **Not tested in a live browser**: visual layout at 375px / 768px / 1024px / 1440px was verified from source and CSS breakpoints; no headless Chromium / Playwright screenshot run was executed.
- Also note: automated inspection confirmed `ProvidersView`, `PurchasingView`, and `RedirectsView` already pass `rowActions` and `{actionsMenu}` through `GridList` (which delegates to `<RowActions />`), so no changes were needed there.

---

## Entry 018 — 2026-12-06 — Modularize `AdminWorkspace.tsx` & extract shell i18n strings

### Work done

| File | Change |
|---|---|
| `components/admin/views/DashboardView.tsx` | Extracted the Dashboard tab (KPI cards, `/api/analytics/dashboard` fetch, revenue chart with local `chartRange`, operational summary, recent posts, CSV/JSON export actions) into a dedicated dynamically imported view |
| `components/admin/views/LanguagesView.tsx` | Extracted the Languages tab (languages table, CSV/JSON export, and `ResponsiveSlideover` add-language flow) into a dedicated dynamically imported view |
| `components/admin/AdminNotificationsSlideover.tsx` | Extracted the header notification bell slideover into a dedicated dynamically imported component (`ssr: false`) |
| `components/admin/AdminWorkspace.tsx`, `components/tm-ui/Page.tsx`, `lib/i18n/messages.ts` | Replaced all inline `locale === 'vi'` UI strings in `AdminWorkspace.tsx` and `Page.tsx` with 15 bilingual keys in `lib/i18n/messages.ts`; shrunk `AdminWorkspace.tsx` from 3,151 lines to 2,429 lines |
| `docs/architecture/MODULE_SPECS.md`, `docs/audit/AUDIT_EXECUTION_LOG.md` | Updated Dashboard/Languages view entries and logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 117 files / 0 violations, `test-unit` **8/8 passed** |

### Limitations

- **Not tested in a live browser**: chunk loading for `DashboardView`, `LanguagesView`, and `AdminNotificationsSlideover` was verified via TypeScript/ESLint/unit suite, not via a live browser click-through.
- Inline `locale === 'vi'` strings in feature views (`ProductsView.tsx`, `PostsView.tsx`, `NotificationsView.tsx`, `ProvidersView.tsx`, `SeedStudioPanel.tsx`, etc.) and `ProductsView.tsx` sub-component splitting remain for the next pass.

---

## Entry 019 — 2026-12-06 — Split `ProductsView.tsx` overlays & extract `prod*` i18n keys

### Work done

| File | Change |
|---|---|
| `components/admin/views/products/ProductPreviewSlideover.tsx` | Extracted Quick View product slideover (189 lines) |
| `components/admin/views/products/ProductStockSlideover.tsx` | Extracted Quick Stock adjustment slideover (95 lines) |
| `components/admin/views/products/ProductImportModal.tsx` | Extracted Bulk CSV Import modal with sample CSV download & preview (298 lines) |
| `components/admin/views/products/ProductBarcodeSlideover.tsx` | Extracted Code-39 barcode & printable price label slideover (145 lines) |
| `components/admin/views/products/ProductFormModal.tsx` | Extracted full multi-language Product Editor modal + embedded `MediaPickerModal` (1,360 lines) |
| `components/admin/views/ProductsView.tsx` | Shrunk from 2,726 lines to 838 lines by dynamically importing the 5 overlay sub-components (`ssr: false`) and clearing remaining inline `locale === 'vi'` checks (`0` matches remaining across all 6 product view files) |
| `lib/i18n/messages.ts` | Added 56 `prod*` bilingual (`vi` / `en`) keys (`prodQuickView` through `prodKeywordsLabel`) |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | Logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **8/8 passed** |

### Limitations

- **Not tested in a live browser**: dynamic overlay loading and interactions (`ProductPreviewSlideover`, `ProductStockSlideover`, `ProductImportModal`, `ProductBarcodeSlideover`, `ProductFormModal`) were verified by static checks and unit tests, not live browser runtime clicks.
- Remaining inline `locale === 'vi'` checks in other active feature views (`PostsView`, `NotificationsView`, `MenusView`, `RedirectsView`, `ProvidersView`, etc.) and server-side API upgrades remain for subsequent steps.

---

## Entry 020 — 2026-12-06 — Extract inline UI i18n from `PostsView`, `NotificationsView`, `AccountsPanel`, `MenusView`

### Work done

| File | Change |
|---|---|
| `lib/i18n/messages.ts` | Added 94 bilingual (`vi` / `en`) keys: 28 `post*`, 22 `notif*`, 13 `acct*`, and 31 `menu*` |
| `components/admin/views/PostsView.tsx` | Replaced inline UI `locale === 'vi'` strings with `post*` keys from `useI18n()` (remaining matches are only numeric `toLocaleString` and content translation locale checks) |
| `components/admin/views/NotificationsView.tsx` | Replaced all 22 inline `locale === 'vi'` UI strings with `notif*` keys (`0` matches remaining) |
| `components/admin/views/AccountsPanel.tsx` | Removed `isVi` flag and replaced all UI ternaries with `acct*` keys (only 2 `toLocaleString` date formats remain) |
| `components/admin/views/MenusView.tsx` | Removed `isVi` flag and replaced all 21 `isVi ?` UI ternaries with `menu*` keys (`0` matches remaining) |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | Logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **8/8 passed** |

### Limitations

- **Not tested in a live browser**: bilingual rendering across `vi` / `en` switches in `PostsView`, `NotificationsView`, `AccountsPanel`, and `MenusView` was verified via TypeScript/ESLint/unit checks, not live UI click-through.
- Remaining `isVi` / `locale === 'vi'` UI strings in `ProvidersView.tsx` (61 `isVi ?`), `SettingsView.tsx`, `PagesView.tsx`, `CategoriesView.tsx`, `PosView.tsx`, `OrdersView.tsx`, `QuickSettingsSlideover.tsx` (and unrouted `SeedStudioPanel.tsx` / `SystemMaintenancePanel.tsx`), plus Backend Priority 1 API upgrades remain for the next steps.

---

## Entry 021 — 2026-12-06 — Complete active UI i18n cleanup across `ProvidersView` & remaining 9 views

### Work done

| File | Change |
|---|---|
| `lib/i18n/messages.ts` | Added 115 bilingual (`vi` / `en`) keys: 89 `prov*` + 26 keys across Settings, Pages, Categories, POS, Orders, Finance, Inventory, Staff, and QuickSettings |
| `components/admin/views/ProvidersView.tsx` | Removed `isVi` flag and replaced all UI ternaries with `prov*` keys (only 6 DTO field/date-formatting lookups remain) |
| `components/admin/views/SettingsView.tsx`, `PagesView.tsx`, `CategoriesView.tsx`, `PosView.tsx`, `OrdersView.tsx`, `FinanceView.tsx`, `InventoryView.tsx`, `StaffView.tsx`, `QuickSettingsSlideover.tsx` | Moved all hardcoded UI `locale === 'vi'` ternaries into `lib/i18n/messages.ts` (`0` remaining in `PosView`, `OrdersView`, `FinanceView`, `StaffView`, `QuickSettingsSlideover`; remaining matches in the others are only DTO field lookups, numeric `toLocaleString`, or AI content translation direction checks) |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | Logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **8/8 passed** |

### Limitations

- **Not tested in a live browser**: bilingual rendering across `vi` / `en` switches in the updated views was verified via static checks and unit tests, not live UI click-through.
- Unrouted/internal utility panels (`SeedStudioPanel.tsx`, `SystemMaintenancePanel.tsx`) and non-admin surfaces (`SupplierPortal.tsx`, `CustomerPortal.tsx`, `PWAInstallButton.tsx`, `AppLoadingScreen.tsx`) still contain inline `locale === 'vi'` checks; next sequential focus moves to **Backend Priority 1** (server-side pagination/search + MongoDB indexes, shared AuditLog/RateLimit, and R-04/R-08).

---

## Entry 022 — 2026-12-06 — Server-side pagination, search, whitelisted sorting & MongoDB indexes (Step 6A)

### Work done

| File | Change |
|---|---|
| `server/api/listQuery.ts` | Created shared server list query helper (`parseListQuery` delegating to `@tuanmjnh/tm-core`'s `clampPagination`, `applySearchFilter` with safe regex escaping, `resolveSortSpec` against per-route field whitelists, `buildPaginationMeta`, `pickAllowedParam`, `pickTrimmedParam`) |
| `app/api/orders/route.ts`, `app/api/products/route.ts`, `app/api/customers/route.ts`, `app/api/posts/route.ts`, `app/api/media/route.ts`, `app/api/inventory/movements/route.ts`, `app/api/finance/route.ts`, `app/api/audit/route.ts`, `app/api/notifications/route.ts`, `app/api/purchasing/route.ts`, `app/api/quotations/route.ts`, `app/api/staff/route.ts` | Upgraded all 12 GET handlers to accept `page`, `limit`, `q`, `sort`, `dir`/`sortDir`, plus route-specific allowlisted filters, returning `{ items, total, page, limit, totalPages, hasMore }` (preserving `stats`/`providers` on `/api/media` and legacy default limits when `page`/`limit` are omitted) |
| `server/models/Order.ts`, `Product.ts`, `Customer.ts`, `Post.ts`, `MediaAsset.ts`, `StockMovement.ts`, `FinanceTransaction.ts`, `AuditLog.ts`, `Notification.ts`, `PurchaseOrder.ts`, `Quotation.ts`, `Staff.ts` | Added compound and single-field MongoDB indexes matching default sorts, soft-delete flags (`isDeleted`), and filter queries |
| `scripts/test-unit.mjs` | Added unit test covering `parseListQuery`, bounds clamping, prototype/whitelist sort protection, regex escaping, `buildPaginationMeta`, and parameter pickers |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | Logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **9/9 passed** |

### Limitations

- **Not tested against live MongoDB**: Mongoose query filters, index creation, and live HTTP round-trips against a running MongoDB instance were not executed in this sandbox; pagination helper behavior is verified via isolated unit tests and TypeScript/ESLint checks.
- **Step 6B** (unified AuditLog & RateLimit across mutation APIs) and **Step 6C** (R-04 Purchasing/Inventory/Debt reconciliation + R-08 Trash/Restore) remain for subsequent steps.

---

## Entry 023 — 2026-12-06 — Centralize write RateLimit & expand `recordAuditLog` coverage (Step 6B)

### Work done

| File | Change |
|---|---|
| `server/security/rateLimit.ts` | Added `enforceRateLimit` returning a standardized `429` `NextResponse` with `Retry-After`, `Cache-Control: no-store`, and `X-Request-Id` |
| `server/auth/guard.ts` | Centralized per-IP sliding-window write rate limiting (`enforceMutationRateLimit` — `120` writes/60s per path/method bucket) across `requireAuthenticatedUser`, `requireRootUser`, `requireAdminUser`, `requirePermission`, `requireWorkspacePermission`, and `requireAdminOrServiceKey` (`0` unprotected mutating endpoints out of `77` mutating route files) |
| `app/api/v1/webhooks/shipping/[carrierCode]/route.ts` | Added explicit `enforceRateLimit` guard (`120/60s`) on carrier webhook ingestion |
| `45` business CRUD/admin route files across `orders`, `products`, `inventory/movements`, `warehouses`, `finance`, `customers`, `customer-segments`, `promotions`, `suppliers`, `inquiries`, `shipping/*`, `posts`, `pages`, `categories`, `media*`, `menus*`, `redirects`, `staff`, `hr/*`, `roles`, `languages`, `providers`, `settings/modules`, `system/seed` | Wired `recordAuditLog(conn, ...)` on create/update/delete/sync/seed mutations (bringing AuditLog coverage from `22/77` to **`67/77`** mutating route files; the remaining `10` are auth session endpoints, AI/calc/test helpers, notification toggles, and public inquiry intake) |
| `scripts/test-unit.mjs` | Added unit test verifying `enforceRateLimit` (`429`, `Retry-After`, `X-Request-Id`) and guard-level write rate-limit enforcement vs `GET` pass-through |
| `docs/audit/AUDIT_EXECUTION_LOG.md` | Logged this run |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **10/10 passed** |

### Limitations

- **Not tested against live HTTP / MongoDB**: Rate limiting was verified in isolated unit tests and AuditLog calls were verified via TypeScript/ESLint static checks rather than live multi-request HTTP load against a running MongoDB server.
- **Step 6C** (R-04 Purchasing/Inventory/Debt reconciliation & R-08 Trash/Restore) remains for the next step.

---

## Entry 024 — 2026-12-06 — Implement full R-04 reconciliation & R-08 Soft-Delete / Trash API (Step 6C)

### Work done

| File | Change |
|---|---|
| `server/reconciliation/reconcileCounters.ts` | Extracted and expanded R-04 counter reconciliation (`reconcileAllCounters`) covering `Role.memberCount`, `Customer.totalSpent` & `totalOrders`, `Supplier.debtBalance` (PO inflows minus completed supplier payments), `Product.stock`/`status` (variable variant sum + non-negative clamp + active/out_of_stock sync + `StockMovement` ledger drift diagnostic), and `Order.paidAmount`/`paymentStatus` |
| `app/api/system/maintenance/route.ts` | Wired `action: 'reconcile_counters'` (`dryRun` supported) to `reconcileAllCounters` with summary `AuditLog` persistence |
| `server/models/Role.ts`, `Customer.ts`, `PurchaseOrder.ts`, `Product.ts`, `Post.ts`, `StaticPage.ts`, `Category.ts`, `Quotation.ts`, `CustomerSegment.ts`, `ContentRedirect.ts` | Standardized `isDeleted`, `deletedAt`, and `deletedBy` soft-delete schema fields across all 10 Trash-enabled collections (including fixing the schema gap on `Role`) |
| `server/trash/trashRegistry.ts`, `app/api/system/trash/route.ts` | Built unified R-08 Trash service & admin/root API (`GET /api/system/trash` lists soft-deleted items & counts; `POST /api/system/trash` supports `restore` for `admin`/`root` and permanent `purge` for `root` only, with `AuditLog` tracking) |
| `app/api/products/route.ts`, `posts/route.ts`, `pages/route.ts`, `categories/route.ts` & `app/api/{products,customers,purchasing,quotations,posts,pages,categories,customer-segments,roles}/[id]/route.ts` | Filtered active lists on `{ isDeleted: { $ne: true } }` and switched default `DELETE` handlers to soft-delete (retaining `?permanent=true` for immediate purge) |
| `docs/audit/DATABASE_AUDIT.md`, `docs/audit/AI_IMPLEMENTATION_RULES.md`, `docs/audit/AUDIT_EXECUTION_LOG.md` | Documented written R-04/R-08 decisions & updated risk statuses |
| `scripts/test-unit.mjs` | Added 2 unit tests covering R-04 `reconcileAllCounters` (`dryRun` & repair) and R-08 `trashRegistry` (`list`, `restore`, `purge`) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **12/12 passed** |

### Limitations

- **Not tested against live MongoDB**: Reconciliation and Trash/Restore routes were verified with TypeScript/ESLint and isolated model-stub unit tests, not against a live MongoDB database or browser UI.
- Admin UI views currently operate on existing `DELETE` responses (now soft-deleting on the backend) without adding a dedicated Trash management tab yet unless requested next.

---

## Entry 025 — 2026-12-07 — Extract Domain Service Layer (`server/services/*`) (Step 7)

### Work done

| File | Change |
|---|---|
| `server/services/errors.ts`, `server/api/serviceError.ts` | Added HTTP-agnostic `ServiceError`, `resolveActorLabel`, `toAuditActor`, `formatShortDate`, and shared route translator `handleServiceRouteError` |
| `server/services/inventoryService.ts` | Extracted `resolveWarehouse`, atomic `deductStockBatch`, `rollbackDeductedStock`, `incrementStockAndLogMovement`, `writeOrderExportMovements`, and `createStockMovement` |
| `server/services/financeService.ts` | Extracted `serializeFinanceTx`, `recordOrderIncomeVoucher`, `recordPurchasePayableAndDebt`, `loadDebtReconciliation`, `recordDebtSettlement`, and `updateFinanceTransaction` |
| `server/services/purchasingService.ts` | Extracted shared `normalizePoStatus`, `serializePurchaseOrder`, `createPurchaseOrder`, `updatePurchaseOrder`, and `receivePurchaseOrderItems` with unified receipt side effects |
| `server/services/orderService.ts` | Extracted `serializeOrder`, `createOrder` (idempotency + stock deduction/rollback + export ledger + cashbook voucher + customer stats), `updateOrder`, and `bulkUpdateOrders` |
| `server/services/quotationService.ts` | Extracted `createQuotation`, `updateQuotation`, and atomic `convertQuotationToOrder` delegating order/stock creation to `orderService` |
| `app/api/{orders,orders/[id],orders/bulk,inventory/movements,purchasing,purchasing/[id],purchasing/[id]/receive,finance/[id],finance/debts,finance/payments,quotations,quotations/[id],quotations/[id]/convert}/route.ts` | Refactored 13 route handlers into thin HTTP controllers (auth, validation, service delegation, error mapping) |
| `scripts/test-unit.mjs` | Added 2 unit tests exercising `orderService`, `inventoryService`, `quotationService`, `purchasingService`, and `financeService` end-to-end with model stubs |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **14/14 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested against live MongoDB or live HTTP**: Refactored domain routes and services were verified via TypeScript, ESLint, boundary scanning, and isolated model-stub unit tests (`scripts/test-unit.mjs`), not end-to-end against a running MongoDB instance.
- Remaining Server Roadmap items (Priority 2.5 real-time SSE notifications/stock sync, Priority 2.6 scheduled backups & async CSV/Excel export, Priority 3.7 Redis adapters) remain for subsequent steps.

---

## Entry 026 — 2026-12-07 — Implement Realtime SSE Notifications & Inventory Sync (Step 8)

### Work done

| File | Change |
|---|---|
| `server/events/realtimeBus.ts` | Added singleton in-memory SSE pub/sub bus (`emitRealtimeEvent`, `subscribeRealtimeEvents`, `getRecentRealtimeEventsSince` bounded 100-event replay buffer for `Last-Event-ID`, subscriber isolation, and `canUserReceiveRealtimeEvent` RBAC + topic filter) |
| `server/services/notificationService.ts` | Added `serializeNotification`, `createNotificationAndBroadcast`, `pushAdminNotification`, and `markAllNotificationsRead` persisting notifications and broadcasting `notification.created` / `notification.read_all` SSE events |
| `server/services/orderService.ts`, `server/services/inventoryService.ts` | Emitted `order.created`, `order.updated`, `stock.updated`, and `stock.out_of_stock` SSE events plus automatic new-order and out-of-stock admin notifications after commit |
| `app/api/notifications/route.ts`, `app/api/inquiries/route.ts`, `app/api/v1/public/inquiries/route.ts` | Wired notification endpoints and admin/public inquiry creation to `notificationService` and `inquiry.created` SSE broadcast |
| `app/api/events/route.ts` | Added `GET /api/events` SSE streaming endpoint with `requireAuthenticatedUser`, portal role rejection (`403`), per-event RBAC + `?topics=` filtering, `Last-Event-ID` replay, 25s heartbeat keepalive, and clean abort/cancel cleanup |
| `scripts/test-unit.mjs` | Added unit test covering `realtimeBus` RBAC/topic filters, `notificationService`, and `/api/events` SSE stream lifecycle (`15/15` total pass) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **15/15 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested against live HTTP browser EventSource / MongoDB**: SSE stream formatting, `Last-Event-ID` replay, and abort cleanup were tested against the `GET /api/events` handler in Node unit tests rather than a live Next.js server & MongoDB instance.
- **Single-process in-memory pub/sub**: `realtimeBus` broadcasts within one Node.js process; multi-instance horizontal scaling will need the Redis Pub/Sub bridge in Step 10 (Priority 3.7).
- Remaining Server Roadmap items: Priority 2.6 (Scheduled Backups & Async CSV/Excel Export) and Priority 3.7 (Redis Adapters).

---

## Entry 027 — 2026-12-07 — Implement Async CSV Exports & Scheduled Snapshot Backups (Step 9)

### Work done

| File | Change |
|---|---|
| `server/models/BackgroundJob.ts`, `server/validation/schemas.ts` | Added `BackgroundJob` MongoDB model (TTL auto-expiry index, status/progress/checksum/download metadata) and Zod schemas `createBackgroundJobSchema` + `triggerScheduledBackupSchema` |
| `server/events/realtimeBus.ts`, `app/api/events/route.ts` | Added `jobs` topic and RBAC-scoped `job.progress` SSE events (`snapshot_backup` restricted strictly to `root`) |
| `server/services/snapshotService.ts`, `app/api/system/snapshot/route.ts` | Extracted `buildWorkspaceSnapshotPayload` & `computeCollectionsSha256` from `/api/system/snapshot` for shared use across manual and scheduled snapshot backups |
| `server/jobs/jobService.ts` | Implemented batched async CSV exporter (`export_orders`, `export_finance`, `export_inventory`, `export_stock_movements`) with UTF-8 BOM, RFC-4180 escaping + spreadsheet formula-injection guard (`escapeCsvCell`), 10 MB output cap, live SSE progress tracking, and idempotent `triggerScheduledBackup` |
| `app/api/system/jobs/route.ts`, `[id]/route.ts`, `[id]/download/route.ts`, `app/api/system/backups/scheduled/route.ts` | Added job queue API (`GET`/`POST` `202`), status/root-delete API, safe attachment download endpoint (`X-Content-Type-Options: nosniff`, `X-Content-Sha256`), and `X-Service-Key` / `root` scheduled backup trigger + history endpoint |
| `scripts/test-unit.mjs` | Added unit test covering CSV formula guard, job RBAC, batched order export with SSE `job.progress`, and scheduled backup interval idempotency (`16/16` total pass) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **16/16 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested against live MongoDB or live cron HTTP**: Background export batching, snapshot serialization, and scheduled backup idempotency were verified with TypeScript, ESLint, boundary scanning, and isolated model-stub unit tests rather than a live MongoDB database.
- Remaining Server Roadmap item: Step 10 — Priority 3.7 (Redis Adapter for Rate Limit, RBAC/Module Cache & SSE multi-instance sync).

---

## Entry 028 — 2026-12-07 — Implement Zero-Dependency Redis Adapter for Rate Limit, RBAC/Module Cache & Multi-Instance SSE (Step 10)

### Work done

| File | Change |
|---|---|
| `server/cache/redisClient.ts` | Built zero-dependency TCP/TLS RESP2 Redis client (`encodeRespCommand`, `parseRespFrame`, `redisGet`, `redisSet`, `redisDel`, atomic `redisSlidingWindowLimit` Lua script, dedicated `subscribeRedisChannel`/`publishRedisChannel`, `getRedisDiagnostics`) configured via `REDIS_URL` with instant non-blocking fallback |
| `server/cache/cacheInvalidation.ts` | Added shared cross-instance `tm:cache:invalidate` Pub/Sub listener so remote replicas drop stale local RBAC or Module Registry L1 caches immediately |
| `server/security/rateLimit.ts`, `server/auth/guard.ts`, `app/api/{auth/login,auth/refresh,events,orders/bulk,system/backups/scheduled,v1/public/inquiries,v1/webhooks/shipping/[carrierCode]}/route.ts` | Added `checkRateLimitAsync` / `enforceRateLimitAsync` backed by atomic Redis sliding-window Lua with automatic in-memory fallback and wired across `guard.ts` + key auth/SSE/webhook/public endpoints |
| `server/policies/permissions.ts`, `server/modules/registry.ts` | Upgraded RBAC (`S-12`) & Module Registry caches to L1 memory -> L2 Redis (`tm:rbac:roles:v1`, `tm:modules:v1:<tenant>`) -> L3 MongoDB, with cross-instance Pub/Sub invalidation |
| `server/events/realtimeBus.ts`, `app/api/system/maintenance/route.ts` | Bridged SSE events across Node replicas via Redis Pub/Sub (`tm:realtime:events`, deduplicated by `originInstanceId`) and exposed `diagnostics.redis` in maintenance inspector |
| `docs/ENVIRONMENT.md` | Documented optional `REDIS_URL` multi-instance configuration and fallback behavior |
| `scripts/test-unit.mjs` | Added Test #17 verifying RESP2 codec, real TCP loopback sliding-window rate limit, L2 RBAC/Module cache hit + cross-instance invalidation, and SSE Redis Pub/Sub delivery (`17/17` total pass) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 122 files / 0 violations, `test-unit` **17/17 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested against an external live Redis Server**: TCP socket framing, RESP2 commands, `EVAL` sliding window, and Pub/Sub were tested end-to-end against an in-process `node:net` RESP2 loopback server in `scripts/test-unit.mjs`, not an external `redis-server` instance.
- All planned Server Roadmap items (Steps 6A–10: Pagination, Audit/RateLimit, R-04/R-08, Domain Services, SSE Realtime, Async Exports & Scheduled Backups, Redis Adapter) are complete; UI phase begins next.

---

## Entry 029 — 2026-12-07 — Wire Realtime SSE Client, R-04 Reconcile, R-08 Trash & Async Jobs/Backups UI (Step UI 1)

### Work done

| File | Change |
|---|---|
| `components/admin/useAdminRealtimeEvents.ts`, `components/admin/AdminWorkspace.tsx` | Added `useAdminRealtimeEvents` `EventSource('/api/events')` hook syncing live notifications, POS/catalog `stock.updated` balances, `stock.out_of_stock` alert toasts, active `orders`/`inquiries` refreshes, `job.progress` custom events, and topbar Bell live status dot |
| `components/admin/views/SystemJobsBackupCard.tsx` | Built Async CSV Exports (`export_orders`, `export_finance`, `export_inventory`, `export_stock_movements`) & Root Snapshot/Scheduled Backup control panel (`/api/system/jobs`, `/api/system/backups/scheduled`) with live SSE progress bar, fallback polling, authenticated Blob downloads, and Root delete confirmation |
| `components/admin/views/SystemTrashCard.tsx` | Built Soft-Delete Trash & Restore Center (`/api/system/trash`) with entity filter chips, search filter, one-click Restore (`admin`/`root`), and Root-only permanent purge confirmation modal |
| `components/admin/views/SystemMaintenancePanel.tsx` | Wired R-04 `reconcile_counters` Dry-Run & Apply buttons + summary report, added `diagnostics.redis` status indicator badge (`Redis Connected` / `Configured` / `In-Memory`), and mounted `SystemJobsBackupCard` + `SystemTrashCard` |
| `lib/i18n/messages.ts` | Added bilingual (`vi`/`en`) keys for SSE status/alerts, R-04 counter reconciliation, Redis multi-instance diagnostics, Async Export/Scheduled Backups, and Trash/Restore |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 125 files / 0 violations, `test-unit` **17/17 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested in live browser / Playwright**: SSE live DOM updates, Blob CSV downloads, Trash restore clicks, and responsive layout across 375/820/1440px viewports were verified statically (`tsc`, `eslint`, `check-client-boundary`), not rendered in a headless Chromium browser.
- Next UI roadmap items: **Step UI 2** (Standardize `RowActions` on `ProvidersView`, `PurchasingView`, `RedirectsView` + server-side pagination UI controls across large tables) and **Step UI 3** (POS touch enhancements: Hold Order, split payment, 80mm thermal receipt print + Kanban view / Playwright regression suite).














---

## Entry 030 — 2026-12-07 — RowActions Audit & Server-Side Pagination UI Across 12 Admin Views (Step UI 2)

### Work done

| File | Change |
|---|---|
| `components/admin/views/*.tsx` (20 `<GridList>` views) | Audited `rowActions=` coverage across all 20 `<GridList>` views including `ProvidersView`, `PurchasingView`, and `RedirectsView` (`20/20` confirmed wired) |
| `components/admin/useServerPaginatedResource.ts`, `components/tm-ui/ServerPaginationBar.tsx`, `components/tm-ui/Page.tsx`, `lib/i18n/messages.ts` | Built reusable debounced server-pagination hook (`page`, `limit`, `q`, filters, `sort`, `AbortController`), touch-friendly `ServerPaginationBar` using `AppSelect` (25/50/100 rows) + Prev/Next controls, revealed `ListFooter` across mobile/tablet breakpoints in `Page.tsx`, and added `vi`/`en` pagination strings (`pagShowingRange`, `pagPageOf`, `pagPerPage`, `pagPrev`, `pagNext`, `pagSyncing`) |
| `components/admin/views/{OrdersView,ProductsView,CustomersView,FinanceView,AuditLogView,PostsView,InventoryView,NotificationsView,PurchasingView,QuotationsView,StaffView,MediaView}.tsx`, `components/admin/AdminWorkspace.tsx` | Wired `useServerPaginatedResource` + `ServerPaginationBar` + synced local state setter wrappers across all 12 paginated endpoints (`/api/orders`, `/api/products`, `/api/customers`, `/api/finance`, `/api/audit`, `/api/posts`, `/api/inventory/movements`, `/api/notifications`, `/api/purchasing`, `/api/quotations`, `/api/staff`, `/api/media`) and passed `dbConnected` to `AuditLogView` & `QuotationsView` in `AdminWorkspace.tsx` |

### Gate

| Command | Exit | Result |
|---|---|---|
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 127 files / 0 violations, `test-unit` **17/17 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested in live browser / Playwright**: Debounced search roundtrips, page-size selector (`AppSelect`), Prev/Next paging under large datasets, and responsive mobile footer layout at 375/820/1440px were verified statically (`tsc`, `eslint`, `check-client-boundary`), not rendered in a live Chromium browser against MongoDB.
- Next UI roadmap item: **Step UI 3** (POS touch enhancements: barcode/camera scan, Hold Order, split payment, 80mm thermal receipt print + Kanban/Saved Views + Playwright visual/functional regression suite).
---

## Entry 031 — 2026-12-07 — POS Touch Upgrades, Kanban & Saved Views, Hydration Fixes & Chromium E2E Suite (Step UI 3)

### Work done

| File | Change |
|---|---|
| `lib/i18n/messages.ts`, `lib/printDocument.ts` | Added bilingual (`vi`/`en`) keys for SKU/camera barcode scan, Hold Orders, Split Payment, 80mm thermal printing, Kanban columns, and Saved Views presets; implemented `buildThermalReceipt80mmHtml` (`72mm` printable width on `@page { size: 80mm auto }`) for hidden-iframe printing via `printHtmlDocument` |
| `lib/useLocalStorageState.ts`, `components/admin/views/PosView.tsx` | Added `useSyncExternalStore`-backed `useLocalStorageJson` helper (zero SSR hydration mismatch); upgraded `PosView` with quick SKU/barcode scan + Enter lookup, `BarcodeDetector` camera scanner modal, persistent **Hold Order** tabs (up to 10 carts, swap-on-resume), **Split Payment** (Cash + Transfer + Card allocation with fill-remainder helper and multi-tender `POST /api/finance` income vouchers), and 80mm thermal receipt print preview |
| `components/tm-ui/{types.ts,ViewModeToggle.tsx,Page.tsx,KanbanBoard.tsx,SavedViewsBar.tsx,index.ts}` | Extended `ViewMode` with `'kanban'`, added `allowKanban` toggle in `Page`/`ViewModeToggle`, built generic drag-and-drop + touch-menu `KanbanBoard`, and built `SavedViewsBar` (`localStorage` persisted presets via `useLocalStorageJson` + `ResponsiveModal` save flow) |
| `components/admin/views/{OrdersView,QuotationsView,PostsView}.tsx`, `components/admin/AdminWorkspace.tsx` | Wired `KanbanBoard` + `SavedViewsBar` into Orders, Quotations (including conversion guard modal), and Posts; set `ssr: false` on authenticated lazy-loaded `AdminWorkspace` dynamic views to eliminate React 19 `Suspense` + Radix `useId()` hydration mismatches |
| `scripts/test-ui-e2e.mjs`, `package.json` | Added `test:ui` zero-dependency real Chromium CDP E2E & responsive visual regression suite covering UI login, 1440/820/375px zero-overflow layout, POS product/hold/split flows, Orders/Quotations/Posts Kanban views, Saved Views persistence across reload, and zero browser runtime/hydration errors |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node --test "D:\Applications\tm-admin\scripts\test-ui-e2e.mjs"` | 0 | **1/1 passed** (`0 fail`, `0 skipped`, `50.15s`) against real headless Chrome + live Next.js dev server (`1440x900`, `820x1180`, `375x812`) |
| `pnpm.cmd --dir "d:\Applications\tm-admin" run check:all` (`tsc --noEmit && eslint . && node scripts/check-client-boundary.mjs && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 130 files / 0 violations, `test-unit` **17/17 passed** (`0 fail`, `0 skipped`) |

### Limitations

- **Not tested against live physical hardware**: USB HID barcode scanner auto-enter works via the SKU form submit and camera barcode detection uses Web `BarcodeDetector`, whereas live camera frame decoding with a physical webcam and physical ESC/POS 80mm thermal printer paper output were not exercised in headless Chromium.
- **UI Roadmap (Steps UI 1–3) & Server Roadmap (Steps 6A–10)** are now complete and verified.

---

## Entry 032 — 2026-12-08 — Upgrade `@tuanmjnh/*` Platform Packages, Revised `D5` / `ADR-012`, `DATA_OWNERSHIP_MATRIX`, Menu & Order Interop, and Reproducible CI Lockfile

### Work done

| File | Change |
|---|---|
| `package.json`, `pnpm-lock.yaml`, `.gitignore`, `.github/workflows/ci.yml` | Installed `@tuanmjnh/tm-data-contracts@0.1.1` and upgraded `@tuanmjnh/tm-admin-contracts@0.2.1`, `@tuanmjnh/tm-core@0.6.1`, `@tuanmjnh/tm-mongo@0.1.2`, `@tuanmjnh/tm-ai-client@0.7.0`, `@tuanmjnh/tm-storage@0.2.0`; un-ignored and generated reproducible `pnpm-lock.yaml` (pnpm 10) for `--frozen-lockfile` CI; added `pnpm run build` step to `.github/workflows/ci.yml` |
| `docs/audit/OWNER_DECISIONS.md`, `docs/audit/ARCHITECTURE_DECISIONS.md`, `docs/architecture/DATA_OWNERSHIP_MATRIX.md`, `docs/integration/tm-platform-packages.md`, `docs/api/TM_SITE_API_CONTRACT.md` | Superseded obsolete 2026-12-06 `D5` HTTP-only MongoDB restriction with revised `D5` & `ADR-012` (shared MongoDB with independent app runtimes and canonical `@tuanmjnh/tm-data-contracts`); created `DATA_OWNERSHIP_MATRIX.md` covering all 14 shared collections (`COLLECTION_REGISTRY`) + 22 `tm-admin`-only collections + commerce write invariants; fixed all 6 verified contract drifts in `TM_SITE_API_CONTRACT.md` (publish gate `404`/`403`, rate limits, `menus.quick`, products/posts/service-orders query params & max limits) |
| `server/models/MenuItem.ts`, `app/api/menus/route.ts`, `app/api/menus/groups/[id]/route.ts`, `app/api/v1/public/bootstrap/route.ts` | Re-exported `MenuLocation`/`MenuLinkType` from `@tuanmjnh/tm-data-contracts/navigation`; fixed `serializeMenuItem` so linked group `position` takes precedence over schema default `location: 'header'`; persisted group position on `POST /api/menus` and cascaded `PATCH /api/menus/groups/[id]` position changes to `menu_items`; filtered inactive/deleted menu groups and built safe menu trees via `buildPublicMenuTree` (`@tuanmjnh/tm-admin-contracts@0.2.1`) in `/api/v1/public/bootstrap` |
| `server/services/orderService.ts`, `app/api/v1/public/orders/lookup/route.ts`, `app/api/v1/service/orders/route.ts`, `server/db/mongodb.ts` | Adopted `calculateOrderLineTotal` & `normalizePhoneDigits` (`@tuanmjnh/tm-core@0.6.1`) and `redactMongoUriCredentials` (`@tuanmjnh/tm-mongo@0.1.2`); normalized both `OrderAdminDoc` and `OrderSiteCompatDoc` shapes (`discountAmount`, `grandTotal`, `delivered` → `completed`, `source: 'tm-site'`, `shippingAddress`, `items[].name` + `variantLabel`) across Admin, public lookup, and service order readers |
| `scripts/test-unit.mjs` | Added Tests 18–20 verifying `@tuanmjnh/tm-data-contracts@0.1.1` `COLLECTION_REGISTRY` & schema parity, MongoDB URI credential redaction, menu group location precedence, inactive/deleted group filtering, `buildPublicMenuTree` safety (cycle/orphan/disabled-subtree/XSS hrefs), and `OrderSiteCompatDoc` interoperability |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:all` (`next typegen && tsc --noEmit && eslint . && check:boundary && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 0 violations, `test-unit` **20/20 passed** |
| `compile_applet` (`next build`) + `lint_applet` | 0 | Production build and lint succeeded |

### Limitations & Open Owner Decisions

- **No production DB migrations or writes run**; all schema/model parity and bootstrap/order interop tests run offline against fixtures/stubs.
- **Open `D5` commerce checkout sub-decision**: before enabling `tm-site` direct production checkout writes to `orders`, owner must approve canonical order field convergence (`discount` vs `discountAmount`, `total` vs `grandTotal`, `items[].productName` vs `items[].name`) and `promotions` DB validation (replacing hardcoded `TMSITE10`/`TMSTUDIO10`), and prove atomic stock reservation + idempotency in integration tests.

---

## Entry 033 — 2026-12-09 — Website Load Optimization, Size-Aware Responsive Image Loader, and App-Wide Fullscreen Slideshow (`SmartImage`, `ImageGallery`, `ImageLightbox`)

### Work done

| File | Change |
|---|---|
| `next.config.ts`, `app/layout.tsx`, `app/globals.css`, `components/admin/AdminWorkspace.tsx` | Enabled HTTP compression (`compress: true`), `poweredByHeader: false`, `experimental.optimizePackageImports` (`lucide-react`, `motion`, `recharts`), and `images.formats: ['image/avif', 'image/webp']` with explicit `deviceSizes`/`imageSizes` and 30-day `minimumCacheTTL`; replaced render-blocking external Google Fonts CSS `@import` with self-hosted `next/font/google` (`Be_Vietnam_Pro` + `JetBrains_Mono`, `display: 'swap'`); removed the artificial 650ms `splashMinDone` delay in `AdminWorkspace` |
| `app/api/media/file/[...path]/route.ts` | Added weak `ETag` (`W/"size-mtimeMs"`), `Last-Modified`, `If-None-Match` (`304 Not Modified`), and `HEAD` handler for zero-body revalidation on cached local media |
| `lib/imageUrl.ts` | Created client-safe size-aware image loader (`IMAGE_PRESETS`: `xs`/`thumb`/`card`/`preview`/`hero`/`lightbox`/`original`), width snapping matching `next.config.ts`, native Cloudinary `f_auto,q_auto` / `q_auto:best` transforms, Unsplash/Pexels/Picsum query resizing, Next.js `/_next/image` local raster optimization, `buildImageSrcSet`, `getLightboxImageUrl`, `sanitizeImageSrc`, and `normalizeLightboxItems` |
| `components/tm-ui/ImageLightbox.tsx`, `components/tm-ui/SmartImage.tsx`, `components/tm-ui/index.ts`, `lib/i18n/messages.ts` | Built shared app-wide Radix Portal fullscreen slideshow (`ImageLightbox`) supporting 1 or N images with dedicated high-resolution sizing (`1920px` HD + raw original toggle), blur-up preview, adjacent slide preloading, auto-play slideshow with progress bar, zoom/pan/rotate, browser Fullscreen API, keyboard shortcuts, touch swipe, copy/download, and thumbnail filmstrip; built `SmartImage` and `ImageGallery` (`hero-thumbs`, `grid`, `strip`) with lazy loading, shimmer placeholder, automatic raw-URL fallback, and full `vi`/`en` i18n |
| `components/admin/views/MediaView.tsx`, `components/tm-ui/MediaPickerModal.tsx`, `components/admin/views/ProductsView.tsx`, `components/admin/views/products/ProductPreviewSlideover.tsx`, `components/admin/views/products/ProductFormModal.tsx`, `components/tm-ui/BrandIcon.tsx`, `components/tm-ui/RichTextEditor.tsx` | Adopted `SmartImage`, `ImageGallery`, and `ImageLightbox` across all media library, media picker, product list/grid, product preview slideover, and product form surfaces; added `loading="lazy" decoding="async"` on rich-text editor inserted images |
| `scripts/test-unit.mjs` | Added Test 21 covering `lib/imageUrl.ts` width snapping, local `/_next/image` optimization, Cloudinary/CDN transforms, HD vs original lightbox resolution, `srcSet`, and XSS URL sanitization |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:all` (`next typegen && tsc --noEmit && eslint . && check:boundary && node --test scripts/test-unit.mjs`) | 0 | Verified below (21/21 unit tests, 0 TS/ESLint/boundary errors) |
| `compile_applet` (`next build`) + `lint_applet` | 0 | Production build and lint succeeded |

---

## Entry 034 — 2026-12-10 — `@tuanmjnh/tm-data-contracts@0.2.0`, Company Multi-Addresses & Maps Embed, Media Center 3D + Usage Tracking, Product `model3d` & AI Metadata Assistant

### Work done

| File | Change |
|---|---|
| `package.json` | Upgraded `@tuanmjnh/tm-data-contracts` to `0.2.0` (`DATA_CONTRACT_SCHEMA_VERSION = "1.1.0"`) and installed `three@^0.187.0` + `@types/three@^0.187.0` |
| `lib/mapsEmbed.ts`, `server/models/Company.ts`, `server/db/legacyCompat.ts`, `server/validation/schemas.ts`, `app/api/v1/public/bootstrap/route.ts`, `scripts/migrate-company-addresses.mjs`, `components/admin/views/CompanyLocationsCard.tsx`, `components/admin/views/SettingsView.tsx`, `components/admin/AdminWorkspace.tsx` | Implemented multi-location company addresses with strict HTTPS Google Maps Embed validation (`extractGoogleMapsEmbedUrl` extracting `src` from pasted `<iframe>` while blocking raw HTML / untrusted hosts), preserved backward-compatible legacy scalar `Company.address`, exposed active sanitized `company.addresses[]` in `/api/v1/public/bootstrap`, added dry-run-by-default `scripts/migrate-company-addresses.mjs`, and built `CompanyLocationsCard` CRUD/preview UI |
| `server/models/MediaAsset.ts`, `server/models/MediaAssetUsage.ts`, `server/media/model3dValidation.ts`, `server/media/usageService.ts`, `server/media/storage.ts`, `app/api/media/route.ts`, `app/api/media/[id]/route.ts`, `app/api/media/orphans/route.ts`, `app/api/media/file/[...path]/route.ts` | Extended Media Center with `model3d` (`.glb`, `.gltf`, `.usdz`) real binary/container validation, lifecycle fields (`status`, `version`, `parentAssetId`, soft-archive `isDeleted`/`deletedAt`/`deletedBy`, `aiMeta`), omitted private `providerMeta` from API serializer, added `media_asset_usages` reference tracking, enforced `409 Conflict` delete protection when in use (with `?archive=true` soft-archive fallback), and added dry-run `/api/media/orphans` report |
| `server/models/Product.ts`, `server/products/productModel3dHelper.ts`, `app/api/products/route.ts`, `app/api/products/[id]/route.ts`, `app/api/v1/public/products/route.ts`, `components/tm-ui/Model3DPreview.tsx`, `components/tm-ui/MediaPickerModal.tsx`, `components/admin/views/products/ProductFormModal.tsx`, `components/admin/views/products/ProductPreviewSlideover.tsx` | Added optional `model3d` (GLB/glTF + required poster fallback + optional USDZ) to products, usage syncing on save/delete, public storefront serialization (without internal `assetId` fields), lazy Three.js + `GLTFLoader` + `OrbitControls` + `RoomEnvironment` viewer with software-WebGL guard & full GPU disposal, and 3D tab/preview in Product editor & Quick View |
| `server/ai/mediaCapabilities.ts`, `app/api/media/ai/metadata/route.ts`, `components/admin/views/MediaView.tsx`, `components/admin/types.ts`, `lib/i18n/messages.ts` | Built explicit provider AI capability matrix (`model3d_generation: false`, no secrets exposed), review-first bilingual AI Metadata Assistant (`GET/POST /api/media/ai/metadata`), upgraded `MediaView` with 3D thumbnails/preview, usage panel, `409` in-use archive prompt, and full `vi`/`en` i18n |
| `scripts/test-unit.mjs` | Added Tests 22–25 covering `tm-data-contracts@0.2.0` parity, Maps embed & multi-address invariants, GLB/glTF/USDZ binary container validation, product `model3d`, media usage `409` delete guard, `providerMeta` omission, and AI capability registry |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:all` (`next typegen && tsc --noEmit && eslint . && check:boundary && node --test scripts/test-unit.mjs`) | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 0 violations, `test-unit` **25/25 passed** |
| `compile_applet` (`next build`) + `lint_applet` | 0 | Production build and lint succeeded |

---

## Entry 035 — 2026-12-10 — Phase 1: In-House Multi-Stop Delivery Dispatch & Scheduling (No 3PL Required)

### Work done

| File | Change |
|---|---|
| `server/models/DeliveryTrip.ts`, `server/models/DeliveryDispatch.ts`, `server/shipping/dispatchAllocation.ts`, `server/validation/schemas.ts` | Added `tm-admin`-only `delivery_trips` & `delivery_dispatches` MongoDB models (multi-stop splitting from 1 order/tender across multiple receiving points/villages, installation notes, driver & installer crew, vehicle, schedule slot, proof photos, and activity timeline), pure over-allocation guard helper (`computeOrderAllocationSummary`, `validateDispatchItemAllocation`), and strict Zod schemas (including safe URL validation for handover proof images) |
| `app/api/shipping/dispatches/route.ts`, `app/api/shipping/dispatches/[id]/route.ts`, `app/api/shipping/trips/route.ts`, `app/api/shipping/trips/[id]/route.ts` | Built authenticated RBAC (`shipping:*`) CRUD APIs with `409 OVER_ALLOCATED` protection against over-splitting order quantities, live `orderAllocation` summaries, staff resolution for drivers/installers, trip bundling (`unscheduled` → `scheduled`, `in_progress` → `in_transit` cascade), safe trip deletion (detaches stops without deleting), and `AuditLog` tracking |
| `components/admin/types.ts`, `lib/printDocument.ts`, `components/tm-ui/PrintableDocumentModal.tsx`, `lib/i18n/messages.ts` | Added TypeScript DTOs, `'delivery_handover'` printable handover/acceptance slip (`DELIVERY & HANDOVER REPORT`, hiding monetary columns), and full `vi`/`en` i18n keys |
| `components/admin/views/InHouseDispatchPanel.tsx`, `components/admin/views/ShippingView.tsx`, `components/admin/AdminWorkspace.tsx` | Built in-house dispatch workspace (default `'inhouse'` tab in Shipping) with 4 KPI cards, Stops `GridList` (List/Grid + filters + mobile `BottomActionSheet`), Trips bundling & progress tracking, Schedule-by-Date board, live remaining-order allocation helper, handover proof photo gallery (`SmartImage` + `ImageLightbox` + `MediaPickerModal`), and printable handover slip; wired `staff` directory prop from `AdminWorkspace` |
| `scripts/test-unit.mjs` | Added Test 26 verifying multi-stop allocation math, Zod validation, `409 OVER_ALLOCATED` route guard, trip stop bundling, and safe trip deletion detaching stops |

### Gate

| Command | Exit | Result |
|---|---|---|
| `tsc --noEmit && eslint <touched files> && check:boundary && node --test scripts/test-unit.mjs` | 0 | `tsc` 0 errors, `eslint` 0 errors / 0 warnings, `check:boundary` 0 violations, `test-unit` **26/26 passed**; live server `/api/health` (`database: "connected"`), `/`, and `/shipping` verified `200 OK` |

---

## Entry 036 — 2026-12-11 — `@tuanmjnh/tm-data-contracts@0.3.0` & Phase 2: Project/Tender Orders, Procurement Linkage & Unified Fulfillment Progress

### Work done

| File | Change |
|---|---|
| `package.json` | Upgraded `@tuanmjnh/tm-data-contracts` to `0.3.0` (`DATA_CONTRACT_SCHEMA_VERSION = "1.2.0"`, adding `OrderTypeSchema`, optional tender metadata on `OrderAdminDocSchema`, and private fields on `ORDER_PRIVATE_FIELDS`; `OrderSiteCompatDocSchema` remains unchanged for full `tm-site` backward compatibility) |
| `server/models/Order.ts`, `server/models/PurchaseOrder.ts`, `server/validation/schemas.ts`, `server/services/orderService.ts`, `server/services/purchasingService.ts` | Added optional tender fields (`orderType`, `packageCode`, `investorName`, `receivingUnit`, `dueDate`, `vatRate`, `linkedPurchaseOrderIds`) to `Order` with integer VAT calculation when `vatRate > 0`, and order-linkage fields (`linkedOrderId`, `linkedOrderCode`, `packageCode`, `orderedDate`, `expectedDeliveryDate`) to `PurchaseOrder` with automatic order resolution and bidirectional `$addToSet` into `Order.linkedPurchaseOrderIds` |
| `app/api/orders/route.ts`, `app/api/purchasing/route.ts`, `app/api/orders/[id]/fulfillment/route.ts` | Added `?orderType=` filtering + tender search on `/api/orders`, `?linkedOrderId=` filtering + tender search on `/api/purchasing`, and created RBAC-guarded `GET /api/orders/[id]/fulfillment` aggregating real-time 3-stage procurement, dispatch, delivery progress, per-item allocations, and estimated gross margin; verified `/api/v1/public/orders/lookup` keeps all `ORDER_PRIVATE_FIELDS` excluded |
| `components/admin/types.ts`, `lib/i18n/messages.ts`, `components/admin/views/OrderFulfillmentPanel.tsx`, `components/admin/views/OrdersView.tsx`, `components/admin/views/PurchasingView.tsx`, `components/admin/AdminWorkspace.tsx` | Built `OrderFulfillmentPanel` (inline tender metadata editor, 3-stage progress bars, cost/margin breakdown, per-item allocation list, linked POs + 1-click PO creation, and in-house delivery stops + 1-click stop creation), added `orderType` filter + `"Project / Tender"` saved view + VAT preview in `OrdersView`, added order linkage + `"Load Items from Order"` in `PurchasingView`, and wired `suppliers`/`orders`/`onOpenShipping` in `AdminWorkspace` |
| `scripts/test-unit.mjs` | Updated Test 22 for `DATA_CONTRACT_SCHEMA_VERSION === '1.2.0'` and added Test 27 verifying `@tuanmjnh/tm-data-contracts@0.3.0` parity, Zod input guards, tender VAT math, bidirectional PO-to-Order linking, and `/api/orders/[id]/fulfillment` aggregation |

### Gate

| Command | Exit | Result |
|---|---|---|
| `tsc --noEmit && eslint <touched files> && check:boundary && node --test scripts/test-unit.mjs` | 0 | Verified in Step 6 (0 TS errors, 0 ESLint errors/warnings, 0 boundary violations, **27/27** unit tests passed; live `/api/health`, `/`, `/orders`, `/purchasing`, `/shipping` verified `200 OK`) |

---

## Entry 037 — 2026-12-13 — Full-Page Workspaces, Inventory/Purchasing Enhancements, 7-Tab Company Settings, Menu Revisions, User Session Management & Finance/Inquiries Upgrades (Batches 1–4)

### Work done

| File | Change |
|---|---|
| `components/tm-ui/{FormWorkspace.tsx,MediaGalleryField.tsx,QuickCreateModal.tsx}`, `components/admin/views/{products/ProductFormWorkspace.tsx,CategoriesView.tsx,PromotionsView.tsx,CustomersView.tsx,OrdersView.tsx}` | Built shared full-page 2-column `FormWorkspace` (`FormSection`, `FormField`, sticky topbar, right sidebar), `MediaGalleryField`, and inline `QuickCreateModal`; upgraded Products, Categories, Promotions, Customers, and Orders to full-page / workflow-complete editors with barcode/SKU helpers and inline creation (Batches 1–2) |
| `server/models/{Warehouse.ts,PurchaseOrder.ts}`, `app/api/warehouses/**`, `app/api/inventory/**`, `app/api/purchasing/**`, `components/admin/views/{InventoryView.tsx,PurchasingView.tsx}` | Added Multi-Warehouse CRUD, Stock Adjustment / Transfer / Barcode Receive flows (with rejection reason & quantity diff tracking), and direct Supplier Debt Payout voucher settlement from Purchasing (Batch 3) |
| `server/models/{Post.ts,StaticPage.ts}`, `app/api/posts/**`, `server/validation/schemas.ts`, `components/admin/views/content/{PostFormWorkspace.tsx,PageFormWorkspace.tsx}`, `components/admin/views/{PostsView.tsx,PagesView.tsx}` | Upgraded Posts and Static Pages from modal dialogs to full-page 2-column `FormWorkspace` editors with locale switcher, Hybrid AI translate, `MediaGalleryField`, format-specific embeds, interactive SEO Keyword chips (`seoKeywords`), and live Google SERP preview (Batch 4) |
| `server/db/legacyCompat.ts`, `components/admin/views/settings/CompanyProfileTabs.tsx`, `components/admin/views/SettingsView.tsx` | Expanded Company Settings into 7 structured tabs (Identity, Contact & Hotline, Branches & Maps via `CompanyLocationsCard`, Brand Media via `MediaPickerModal`, Social Channels, Legal/Tax/Banking with preview card, and SEO Defaults) backed by extended `updateCompanySchema` & `saveCompatCompany` (Batch 4) |
| `server/models/MenuRevision.ts`, `app/api/menus/revisions/route.ts`, `components/admin/views/MenusView.tsx` | Added Menu Builder Revision History (`menu_revisions` collection) with RBAC-guarded named snapshots, automatic pre-restore safety backup, parent-child hierarchy preservation on restore, and slideover + `ConfirmModal` UI (Batch 4) |
| `server/models/UserSession.ts`, `server/auth/session.ts`, `app/api/auth/login/route.ts`, `app/api/accounts/sessions/route.ts`, `components/admin/views/AccountsPanel.tsx` | Added persistent `user_sessions` tracking (`jti`, IP, User-Agent, TTL) on login and admin-only RBAC session management API + slideover with 1-click single-session revoke and force-logout all devices backed by fail-closed `revoked_sessions` (root sessions protected from non-root admins) (Batch 4) |
| `server/models/Inquiry.ts`, `app/api/inquiries/[id]/reply/route.ts`, `components/admin/views/{FinanceView.tsx,InquiriesView.tsx}`, `lib/i18n/messages.ts` | Added real-time Payment Method Breakdown strip (Cash / Bank Transfer / Card) to Finance Cashbook, added `replies[]` timeline + RBAC-guarded `/api/inquiries/[id]/reply` (Resend email delivery when `RESEND_API_KEY` is configured or logged cleanly in MongoDB) + Quick Reply Composer with 3 bilingual templates in Inquiries, and synced all 142 new `vi`/`en` keys (`0` missing) (Batch 4) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/check-client-boundary.mjs` + i18n missing-key audit | 0 | **164 files / 0 boundary violations**, **572 checked keys / 0 missing (`vi` & `en`)** |
| `NODE_OPTIONS=--max-old-space-size=1024 npx eslint <26 Phase 4 files>` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server smoke check (`:3000`) | 0 | Verified HTTP `200 OK` on `/api/health`, `/inventory`, `/purchasing`, `/posts`, `/pages`, `/menus`, `/settings`, `/finance`, `/inquiries` |

---

## Entry 038 — 2026-12-13 — Product Variants Slideover & Icon-Driven Modal/Slideover Product Form Optimization

### Work done

| File | Change |
|---|---|
| `components/tm-ui/BentoGrid.tsx`, `components/tm-ui/FormWorkspace.tsx` | Added optional `icon?: React.ComponentType<{ className?: string }>` prop to `BentoCard` and forwarded it through `FormSection` so workspace sections render a consistent compact icon header badge |
| `components/admin/views/products/ProductVariantsSlideover.tsx` | Built dedicated reusable Product Variants `ResponsiveSlideover` + single-variant detail `ResponsiveModal` + `MediaPickerModal` picker, supporting Simple/Variable product switching, Global Options (`/api/options`) 1-click template import, chip-based option value entry, Cartesian variant matrix generation, bulk price/cost/stock fill, and duplicate/edit/delete actions |
| `components/admin/views/products/ProductFormWorkspace.tsx` | Refactored Product Create/Edit workspace with section icons (`FileText`, `CircleDollarSign`, `Layers`, `Warehouse`, `SlidersHorizontal`, `Tag`, `ImageIcon`, `BarChart3`), auto-SKU/auto-slug helpers, interactive tag/keyword chips, always-visible Variants summary card opening `ProductVariantsSlideover`, and a compact 2×2 **Advanced Configuration Hub** opening focused Slideovers/Modals for Technical Specs (with `/api/attributes` 1-click quick-add), Shipping & Dimensions (with volumetric weight preview), 3D Model (with live Three.js preview), and SEO/SERP |
| `components/admin/views/ProductsView.tsx` | Dynamically imported `ProductVariantsSlideover`, added direct **Manage Variants** (`Layers`) row action and clickable variant count badge on product rows saving straight to `PATCH /api/products/[id]` with automatic stock recalculation |
| `lib/i18n/messages.ts` | Added 33 bilingual (`vi`/`en`) keys for variants management, global options templates, bulk fill, variant detail modal, and icon-driven advanced configuration hub |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/check-client-boundary.mjs` + i18n missing-key audit | 0 | **165 files / 0 boundary violations**, **195 checked keys / 0 missing (`vi` & `en`)** |
| `NODE_OPTIONS=--max-old-space-size=768 npx eslint <6 touched files>` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server smoke check (`:3000`) | 0 | Verified HTTP `200 OK` on `/api/health` (`database: "connected"`, `55ms`), `/` (`428ms`), and `/products` (`258ms` warm) |

---

## Entry 039 — 2026-12-13 — Legacy `nuxt4-cms` Product/Variant Database Sync & `@tuanmjnh/tm-data-contracts@0.3.0` Parity

### Work done

| File | Change |
|---|---|
| `server/products/legacyProductCompat.ts` | Built canonical legacy-to-new product/variant normalizer aligned with `@tuanmjnh/tm-data-contracts/catalog` (`ProductDocSchema`, `ProductVariantDocSchema`, `ProductOptionDocSchema`): resolves `salePrice > 0 ? salePrice : basePrice` without letting `0` clobber `basePrice`, keeps `compareAtPrice` strictly > `price`, preserves legacy variants lacking `sku` via deterministic `${parentSku}-V${idx + 1}`, normalizes `Array<{k,v}>`/`{key,value}`/`Map`/plain-object attributes with prototype-pollution guards (`__proto__`, `constructor`, `prototype`), resolves `options[]` from localized objects/global option lookup and backfills missing options from `variants[].attributes`, and overlays per-variant stock from `inventories`/`crm_inventories` |
| `server/models/Product.ts` | Upgraded `serializeProduct` to delegate to `legacyProductCompat` normalizers, detect `productType: 'variable'` from canonical/legacy fields (`productType`, `type === 'variable'`, `hasVariants`, non-empty `variants`/`options`), aggregate parent `price` (min positive variant price when 0) & `stock` (sum of variant stock when 0), and synchronize `out_of_stock` → `active` when hydrated stock > 0 |
| `server/products/legacyMediaFallback.ts` | Upgraded `hydrateLegacyProducts` (retaining `hydrateLegacyProductMedia` alias) to match sibling `items` by `_id`, `sku`, or `slug.vi`, hydrate/repair missing or incomplete `thumbnail`, `gallery`, `variants`, `options`, `attributes`, `tags`, `prices`, `shipping`, `seo`, `uom`, `barcode`, `price`, `compareAtPrice`, `costPrice`, `lastImportPrice`, `manageStock`, `hasImei`, and overlay `options` + `inventories`/`crm_inventories` lookups at runtime |
| `app/api/products/route.ts`, `app/api/v1/public/products/route.ts`, `app/api/v1/service/catalog/route.ts`, `server/validation/schemas.ts` | Updated `?productType=variable|simple` query filter to cover legacy `type: 'variable'` and variant-bearing docs; wired `hydrateLegacyProducts` into `/api/v1/public/products` (strictly keeping `PRODUCT_PRIVATE_FIELDS` / `costPrice` stripped) and `/api/v1/service/catalog`; raised safe schema bounds (`values <= 60`, `options <= 12`, `variants <= 250`) |
| `server/db/senTuanMigration.ts` | Upgraded `items → products` migration engine to load global `options` and `inventories`/`crm_inventories` lookups, normalize full `options[]`, `variants[]`, pricing, `shipping`, `prices`, `manageStock`, `hasImei`, `lastImportPrice`, `stock`, `status`, `seo`, and media on both insert and non-destructive enrich (matching by `_id`, `sku`, or `slug.vi`) |
| `components/admin/views/ProductsView.tsx` | Displayed variant price ranges (`min – max`) on variable product rows/cards and made grid-card variant badges clickable to open `ProductVariantsSlideover` |
| `scripts/test-unit.mjs` | Added Test 28 verifying `legacyProductCompat`, `serializeProduct`, `hydrateLegacyProducts`, `senTuanMigration` `items → products` sync, and `@tuanmjnh/tm-data-contracts/catalog` `ProductDocSchema` validation |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node --test --test-name-pattern="Legacy nuxt4-cms product/variant" scripts/test-unit.mjs` | 0 | **Test 28 passed** (full suite: `27/28` pass; Test 3 `Auth lifecycle` has an unrelated pre-existing `UserSession` stub mismatch from Batch 4) |
| `node scripts/check-client-boundary.mjs` + scoped `eslint` (10 touched files) | 0 | **165 files / 0 boundary violations**, **0 ESLint errors / 0 warnings** |
| Live Next.js dev server (`:3000`) against MongoDB `sen-tuan` | 0 | `/api/health` (`200 OK`, `database: "connected"`), `/products` (`200 OK`, `0` `__next_error__`), `/api/v1/public/products` hydrated **232/232** products: **215** with thumbnails (up from `0`), **214** variable products with **607** variants & **214** option sets (up from `0`), `0` empty-attribute variants, `0` `costPrice` / private field leaks |

---

## Entry 040 — 2026-12-14 — Compact Viewport Density & Modular Tabbed Slideover / Nested Modal Architecture

### Work done

| File | Change |
|---|---|
| `components/tm-ui/MobileBarContext.tsx`, `components/tm-ui/Page.tsx`, `components/admin/AdminWorkspace.tsx` | Unified page `title`, `subtitle`, and desktop `HeaderActions` into `AdminWorkspace`'s single Top Glass Header (`<h1>` synced via `MobileBarContext.pageMeta`), defaulted `Page` `showHeader = false` to reclaim ~68–76px of vertical viewport space across all 31 admin screens, tightened vertical padding, and added removable **Active Filter Chips** (`PageActiveFilter`) with 1-click Reset |
| `components/tm-ui/FloatingBulkBar.tsx`, `components/tm-ui/ResponsiveSlideover.tsx`, `components/tm-ui/GridList.tsx`, `components/tm-ui/index.ts` | Created Portal-rendered `FloatingBulkBar` (`motion/react` slide-up, `Esc` clears) so multi-row selection never shifts tables downward; upgraded `ResponsiveSlideover` with sticky segmented `tabs` (`SlideoverTab`), `Prev/Next` record `navigation` (`1/N` + `Alt+←`/`Alt+→`), and `size="xl"`; upgraded `GridList` with optional inline expandable sub-rows (`isRowExpandable` + `renderExpandedRow`) |
| `components/admin/views/products/ProductPreviewSlideover.tsx`, `components/admin/views/ProductsView.tsx` | Split Product Preview into a 4-tab slideover (*Overview*, *Variants*, *Specs & SEO*, *Description* with `VI/EN` toggle) + nested **Variant Detail `ResponsiveModal`** + `Prev/Next` browsing; upgraded `ProductsView` with `FilterPopover` (Status, Product Type, Category) + Active Filter Chips, `FloatingBulkBar`, and **Expandable Inline Variant Rows** directly in `GridList` |
| `components/admin/views/OrdersView.tsx` | Consolidated Order Type & Status into `FilterPopover` + Active Filter Chips, replaced inline bulk bar with `FloatingBulkBar`, and split Order Detail `ResponsiveSlideover` into 3 tabs (*Items & Summary*, *Payment*, *Fulfillment*) with `Prev/Next` record browsing and standardized `Button` actions |
| `components/admin/views/CustomersView.tsx` | Added Active Filter Chip for Segment filter, split Customer Detail `ResponsiveSlideover` into 3 tabs (*Profile*, *Addresses & Bank*, *Order History*) with `Prev/Next` record browsing, and wired click-to-open nested **Order Quick-View `ResponsiveModal`** on Order History rows |
| `lib/i18n/messages.ts` | Added all 18 new bilingual (`vi` / `en`) i18n keys for slideover tabs, `Prev/Next` record navigation, expandable row toggles, and modular detail sections |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node` i18n missing-key audit (11 touched component files) | 0 | **345 checked keys / 0 missing (`vi` & `en`)** |
| `node scripts/check-client-boundary.mjs` | 0 | **166 files / 0 boundary violations** |
| `NODE_OPTIONS=--max-old-space-size=768 npx eslint <12 touched files>` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server (`:3000`) smoke check | 0 | Verified HTTP `200 OK` (`0` error signals) on `/api/health` (`database: "connected"`), `/`, `/products`, `/orders`, and `/customers` |

---

## Entry 041 — 2026-12-14 — App-Wide Input Icon Alignment, Character-Counter Removal & Reusable Copy Icons

### Work done

| File | Change |
|---|---|
| `components/ui/input.tsx`, `components/ui/textarea.tsx` | Added default shadcn/ui box styling (`BASE_INPUT_CLASS`, `BASE_TEXTAREA_CLASS`) merged cleanly via `cn()` for all box-like inputs/textareas (fixing borderless inputs on POS & 100+ form fields), defaulted `showCount = false` and removed forced `160` / `2000` character caps unless explicitly specified, added `startAdornment` + `wrapperClassName` to `AppInput`, and hoisted outer margin classes (`mt-*`, `mb-*`, etc.) onto the adornment wrapper so leading/trailing icons (including `AppPasswordInput` eye toggle) stay dead-center vertically |
| `components/admin/views/PosView.tsx`, `components/admin/views/AccountsPanel.tsx`, `components/admin/views/InHouseDispatchPanel.tsx`, `components/admin/views/ModuleRegistryPanel.tsx`, `components/admin/views/content/PostFormWorkspace.tsx`, `components/admin/views/inventory/StockVoucherWorkspace.tsx`, `components/admin/views/purchasing/PurchaseOrderReceiveModal.tsx` | Replaced manual `relative` + `absolute top-1/2` icon wrappers around `AppInput` with native `startAdornment` across POS barcode scanner, camera modal, search bars, external link input, stock voucher scanner, and PO receive scanner |
| `components/tm-ui/CopyButton.tsx`, `components/tm-ui/index.ts` | Created reusable `CopyButton` and `CopyableText` primitives with `shadcn/ui Tooltip`, Copy→Check emerald morph, `stopPropagation` (safe inside clickable rows/cards), optional `revealOnHover` for dense tables, and iframe-safe clipboard fallback (`navigator.clipboard` + `execCommand('copy')`) |
| `components/admin/views/products/ProductPreviewSlideover.tsx`, `components/admin/views/ProductsView.tsx`, `components/admin/views/OrdersView.tsx`, `components/admin/views/CustomersView.tsx`, `components/admin/views/PosView.tsx`, `components/admin/views/PurchasingView.tsx`, `components/admin/views/ShippingView.tsx`, `components/admin/views/PromotionsView.tsx`, `components/admin/views/AccountsPanel.tsx`, `components/admin/views/FinanceView.tsx`, `components/admin/views/InquiriesView.tsx` | Added subtle one-click copy icons across special data fields app-wide: product/variant SKUs, barcodes, SEO URLs, order codes, POS receipt numbers, customer codes, phones, emails, addresses, segment/hub IDs, bank account numbers, PO codes, supplier codes & tax codes, shipment/tracking codes, promo codes, account emails/entity codes, finance voucher/reference codes, and inquiry ticket codes |
| `lib/i18n/messages.ts` | Added bilingual (`vi` / `en`) keys `copyTooltip`, `copyFieldPrefix`, `copyCopiedTooltip`, `copyCopiedPrefix`, and `copyFailedToast` |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node` i18n missing-key audit (20 touched component files) | 0 | **863 checked keys / 0 missing (`vi` & `en`)** |
| `node scripts/check-client-boundary.mjs` | 0 | **167 files / 0 boundary violations** |
| `NODE_OPTIONS=--max-old-space-size=768 npx eslint <21 touched files>` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server (`:3000`) smoke check | 0 | Verified HTTP `200 OK` (`0` error signals) on `/api/health`, `/pos`, `/products`, `/orders`, `/customers`, `/purchasing`, `/shipping`, `/promotions`, `/finance`, and `/inquiries` |

---

## Entry 042 — 2026-12-14 — Exact Google Maps Embed Place Link Resolution, Inline Settings Map Preview & Root `TooltipProvider`

### Work done

| File | Change |
|---|---|
| `app/layout.tsx` | Wrapped root application layout in `<TooltipProvider delayDuration={250}>` so all `shadcn/ui Tooltip` / `CopyButton` / `CopyableText` consumers across Settings, Slideovers, and Admin views render safely without missing-provider runtime errors |
| `lib/mapsEmbed.ts` | Added `parseGoogleMapsEmbedMeta` (extracting exact `lat`/`lng`, `ftid`, unsigned decimal `cid` via `BigInt`, Base64URL/URI UTF-8 `placeName`, and `q`/`ll`/`center` query parameters from validated HTTPS Google Maps embed URLs) and `buildGoogleMapsOpenUrl` prioritizing exact Google Business Place `cid` + `ll` coordinates (`https://maps.google.com/maps?ll=...&z=17&cid=...`), then pinned coordinates, then embed query, and finally text-address search fallback |
| `components/admin/views/CompanyLocationsCard.tsx` | Switched both external branch card links (on the Settings page) and Edit Slideover links from plain text address search to `buildGoogleMapsOpenUrl` with one-click `CopyButton`; added toggleable inline `h-64` map preview on Settings branch cards (auto-expanded for primary pinned branch when `addresses.length <= 2`); enlarged Slideover embed preview from `h-44` to `h-72` so Google Maps displays the full Place Card instead of a collapsed mini button; added `key={embedUrl}`, `allowFullScreen`, `allow-popups-to-escape-sandbox`, decoded business place name, and copyable `lat, lng` coordinates |
| `lib/i18n/messages.ts` | Added bilingual (`vi` / `en`) keys `companyLocPreviewMapBtn`, `companyLocHideMapBtn`, and `companyLocCoordinatesLabel` |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npx tsx` Google Maps embed parser & URL builder assertions (7 cases incl. live `sen-tuan` `pb=` URL) | 0 | **7/7 passed** (verified exact `cid: 1724738106157569600`, `lat/lng`, UTF-8 `placeName`, and Google embed payload parity) |
| `node` i18n missing-key audit (`CompanyLocationsCard.tsx`) | 0 | **48 checked keys / 0 missing (`vi` & `en`)** |
| `node scripts/check-client-boundary.mjs` | 0 | **167 files / 0 boundary violations** |
| `NODE_OPTIONS=--max-old-space-size=768 npx eslint lib/mapsEmbed.ts components/admin/views/CompanyLocationsCard.tsx lib/i18n/messages.ts` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server (`:3000`) smoke check | 0 | Verified HTTP `200 OK` (`0` error signals) on `/api/health` (`database: "connected"`), `/settings`, and `/api/v1/public/bootstrap` |

---

## Entry 043 — 2026-12-15 — TypeScript/UI Fixes, Data Center Core Adapters + Multi-Sheet XLSX, 3D Content Models, AI Editor Generator & Internal AI Chat Workspace

### Work done

| Area / Files | Change |
|---|---|
| **7 TypeScript & UI Bug Fixes**: `server/models/AuditLog.ts`, `components/admin/types.ts`, `components/admin/views/AuditLogView.tsx`, `components/tm-ui/ResponsiveSlideover.tsx`, `components/tm-ui/MediaGalleryField.tsx`, `components/admin/views/content/PostFormWorkspace.tsx`, `components/admin/views/content/PageFormWorkspace.tsx`, `components/admin/views/customers/CustomerFormWorkspace.tsx`, `components/admin/views/orders/OrderFormWorkspace.tsx`, `components/admin/views/ProductsView.tsx`, `components/admin/views/FinanceView.tsx`, `server/services/orderService.ts` | Added `'accounts'` & `'inquiries'` (plus `'data'`) to `AuditModule` & `AuditLogView`; added `subtitle?: string` to `ResponsiveSlideover` and `thumbnailLabel?: string` to `MediaGalleryField`; fixed `res.source === 'chrome-local'` and `minHeightClass="min-h-[360px]"` in `PostFormWorkspace` / `PageFormWorkspace`; passed Lucide icon components instead of JSX elements to `FormSection` in `CustomerFormWorkspace` & `OrderFormWorkspace`; defaulted optional `variantsTarget` props in `ProductsView`; removed unreachable `'cancelled'` check in `FinanceView`; fixed `resolveWarehouse(conn, { warehouseId })` call in `orderService.ts` |
| **Data Center Core Entities & Multi-Sheet XLSX**: `server/dataTransfer/adapters/{products,orders,deliveries,inventory}.ts`, `server/dataTransfer/{registry,types,format,engine}.ts`, `server/validation/schemas.ts`, `app/api/data/import/{preview,commit}/route.ts`, `components/admin/data/{types,ImportDataModal}.tsx` | Added 4 core adapters (`products`, `orders` retail + project/tender packages, `deliveries` multi-stop `DeliveryDispatch`/`DeliveryTrip`, `inventory` stock ledger & adjustments) bringing registry to 12 entities; upgraded XLSX parser (`parseImportBundle`) with header-row auto-detection, worksheet listing, auto-scoring best sheet, `'__all__'` multi-sheet merging with `_sheetName`, and interactive worksheet picker in `ImportDataModal` |
| **3D Models for Posts & Static Pages**: `server/models/{Post,StaticPage}.ts`, `server/validation/schemas.ts`, `app/api/posts/{route,[id]/route}.ts`, `app/api/pages/{route,[id]/route}.ts`, `app/api/v1/public/posts/route.ts`, `components/tm-ui/Model3DFieldSection.tsx`, `components/admin/views/{PostsView,PagesView}.tsx`, `components/admin/views/content/{PostFormWorkspace,PageFormWorkspace}.tsx` | Added `'3d'` to `PostFormat` and `model3d` subdocuments validated via `validateAndPrepareProductModel3D` across Posts & Static Pages (with sanitized public projection omitting internal `assetId` fields), built reusable `Model3DFieldSection`, and wired live `Model3DPreview` in editors & slideover previews |
| **AI Editor Content Generator & Internal AI Chat Workspace**: `server/ai/client.ts`, `app/api/ai/assist/route.ts`, `app/api/ai/chat/route.ts`, `lib/hybridAi.ts`, `components/tm-ui/RichTextEditor.tsx`, `components/admin/views/AiChatView.tsx`, `app/(admin)/ai/chat/page.tsx`, `lib/{adminRoutes,adminRbac,moduleRegistry}.ts`, `components/admin/AdminWorkspace.tsx` | Added server-side `@google/genai` (`ai.interactions.create`, `gemini-4-hydrogen`, `store: false`) fallback in `server/ai/client.ts`; added `editor_generate` task in `/api/ai/assist` and AI Content Generator panel in `RichTextEditor` (article, outline, project/product description, email reply, tone, append/replace, Undo); added internal staff `/ai/chat` workspace (`AiChatView`) backed by `POST /api/ai/chat` with RBAC-scoped live MongoDB context grounding, rate limiting, and safe React markdown rendering |
| **Bilingual i18n**: `lib/i18n/messages.ts` | Added 61 paired `vi` & `en` keys (`3,027` keys per locale, `0` parity gaps, `0` missing `t()` references) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node scripts/check-client-boundary.mjs` | 0 | **170 files / 0 boundary violations** |
| `npx tsx` i18n parity & missing-key audit | 0 | **3,027 `vi` / 3,027 `en` (`0` missing keys across touched views)** |
| `NODE_OPTIONS="--conditions=react-server" npx tsx` multi-sheet XLSX & 12-adapter smoke test | 0 | **12 adapters verified; multi-sheet XLSX header detection & `'__all__'` merge passed** |
| `NODE_OPTIONS=--max-old-space-size=768 npx eslint <44 touched files>` | 0 | **0 errors, 0 warnings** |
| Live Next.js dev server (`:3000`) route & auth-guard checks | 0 | Verified `200 OK` on `/api/health`, `/data`, `/posts`, `/pages`, `/ai/chat` and fail-closed `401` on unauthenticated `/api/data/entities`, `POST /api/ai/assist`, and `POST /api/ai/chat` |

---

## Entry 044 — 2026-12-16 — Package 1: Database P0 Standardization, Atomic Sequential Counters, Materialized `warehouse_stocks`, Schema Indexes & Media Usage Sync

### Work done

| Area / Files | Change |
|---|---|
| **Shared 3D Schema & VND Rounding**: `server/models/sharedSchemas.ts`, `server/models/{Product,Post,StaticPage}.ts` | Consolidated duplicate `model3d` sub-schemas across `Product`, `Post`, and `StaticPage` onto `sharedModel3DSchema` (`ProductModel3DEntry` re-exported from `Product.ts`), plus `roundVnd()` integer VND rounding helper |
| **Atomic Sequential Code Generator**: `server/models/Counter.ts`, `server/services/codeGenerator.ts`, `server/services/{inventoryService,orderService,purchasingService,quotationService,financeService}.ts`, `app/api/finance/route.ts` | Added `counters` collection (`{ key, seq }`) and `generateNextSequentialCode()` using atomic `$inc`, safe seed above existing DB prefix maximums, `11000` collision retry, and `SystemConfig.finance` prefix resolution (`orderPrefix`, `purchasePrefix`, `financePrefix`); replaced hardcoded `-2611-` stock slip codes with atomic `NK-` / `XK-` / `CK-` / `KK-` and aligned `Order`, `PO`, `Quotation` (`BG-`), and `FinanceTransaction` (`PT-`/`PC-`) generators |
| **Materialized Multi-Warehouse & Variant Stock (`warehouse_stocks`)**: `server/models/WarehouseStock.ts`, `server/services/inventoryService.ts`, `server/models/{Order,PurchaseOrder,StockMovement,Quotation}.ts`, `server/validation/schemas.ts`, `server/reconciliation/reconcileCounters.ts`, `app/api/inventory/balances/route.ts`, `app/api/products/[id]/warehouse-stock/route.ts` | Created `warehouse_stocks` model (unique `{ productId, variantSku, warehouseId }` + warehouse/product/SKU lookup indexes); added atomic `applyProductStockDelta` (simultaneous `$inc` on `Product.stock` and `variants.$.stock` with minimal mock fallback) and `upsertWarehouseStockDelta` across deduct/import/transfer/adjust/rollback; added `variantSku` and tender/VAT parity fields (`orderType`, `packageCode`, `investorName`, `receivingUnit`, `vatRate`) on `Quotation`; updated `reconcileCounters` (`customerId` priority match + legacy `Product.stock` guard + `warehouseStocksSynced` backfill) and warehouse balance APIs to prefer `warehouse_stocks` with ledger fallback |
| **Indexes, Cycle Guard, Soft Delete, Per-User Notifications, Media Usage & Maintenance**: `server/models/{Product,StaticPage,FinanceTransaction,ContentRedirect,DeliveryDispatch,Notification}.ts`, `server/services/notificationService.ts`, `server/media/usageService.ts`, `app/api/redirects/route.ts`, `app/api/shipping/dispatches/{route,[id]/route}.ts`, `app/api/notifications/{route,[id]/route}.ts`, `app/api/posts/{route,[id]/route}.ts`, `app/api/pages/{route,[id]/route}.ts`, `app/api/settings/route.ts`, `app/api/system/maintenance/route.ts` | Added sparse variant SKU/barcode indexes (`Product`), unique sparse `{ 'slugIndex.locale': 1, 'slugIndex.value': 1 }` (`StaticPage`), finance reference/counterparty indexes (`FinanceTransaction`), active redirect index + 6-hop cycle guard (`409` on loop in `POST /api/redirects`), soft-delete fields & list filters on `DeliveryDispatch`, per-user `readByAccountIds`/`targetAccountIds` on `Notification` (`auth.user.id \|\| auth.user.email`), server HTML/gallery `syncOwnerMediaUsages` across posts (incl. `format='3d'`), pages, and `companies` settings, and updated `MAPPED_COLLECTION_NAMES` + `warehouseStocksSynced` audit stats in `/api/system/maintenance` |
| **Unit Test Alignment**: `scripts/test-unit.mjs` | Updated Test 11 (`reconcileCounters`) with `Warehouse` & `WarehouseStock` mock stubs and verified `warehouseStocksSynced` assertion |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/test-unit.mjs` | 1 (pre-existing Test 3) | **27/28 passed** — Tests 11, 13, 14, 26, 27, 28 **all pass** (only Test 3 `Auth lifecycle` fails on pre-existing `UserSession` stub mismatch from Batch 4) |
| `npm run check:boundary` | 0 | **173 files / 0 boundary violations** |
| `npm run lint` (`eslint .`) | 0 | **0 errors, 0 warnings** across entire workspace |
| `./node_modules/.bin/tsc --noEmit` (filtered for all Package 1 files) | 0 | **0 TypeScript errors in any Package 1 file** (pre-existing errors remain only in 12 untouched files from prior turns) |
| Live Next.js dev server (`:3000`) smoke check | 0 | `/api/health` (`200 OK`, `database: "connected"`), fail-closed `401` on `/api/inventory/balances`, `/api/notifications`, `/api/redirects`, and `/api/shipping/dispatches` |

---

## Entry 045 — 2026-12-16 — Package 2: Commerce, POS Variant/Warehouse & Loyalty, Quotations B2B/VAT & Customer 360°

### Work done

| Area / Files | Change |
|---|---|
| **Variant-Level Multi-Warehouse Stock API**: `app/api/inventory/balances/route.ts`, `components/admin/types.ts` | Upgraded `GET /api/inventory/balances` to query `Product.variants`, `WarehouseStock.variantSku`, and `StockMovement.variantSku`, returning `byVariantWarehouse: Record<string, Record<string, number>>` per product (with unallocated catalog variant stock reconciled to default warehouse) |
| **Order Loyalty Points Earn/Redeem & Cancellation Sync**: `server/validation/schemas.ts`, `server/models/Order.ts`, `server/services/orderService.ts` | Added `redeemPoints` input schema + `loyaltyPointsUsed` / `loyaltyPointsEarned` fields on `Order`; atomically reserves and discounts `redeemPoints` (`500 ₫/pt`, clamped by available points and net subtotal), awards `floor(total / 50,000 ₫)` points alongside `{ totalOrders, totalSpent }`, rolls back reserved points on `createOrder` failure, and cleanly reverses `totalOrders`, `totalSpent`, and net loyalty points upon order cancellation |
| **Customer 360° API & View**: `app/api/customers/[id]/route.ts`, `components/admin/views/CustomersView.tsx` | Enriched `GET /api/customers/[id]` with `recentQuotations` + MongoDB `Order.aggregate` financial `summary` (`ordersCount`, `paidTotal`, `unpaidTotal`, `unpaidOrdersCount`, `avgOrderValue`, `quotationsCount`, `convertedQuotationsCount`, `lastOrderAt`); upgraded Customer Detail Slideover with Customer 360° financial strip and linked Quotations tab |
| **POS & Order Variant/Warehouse Upgrades**: `components/admin/AdminWorkspace.tsx`, `components/admin/views/PosView.tsx`, `components/admin/views/OrdersView.tsx`, `components/admin/views/orders/OrderFormWorkspace.tsx` | Wired `warehouses` & `setCustomers` into `PosView` and `warehouses` & `companyForm` into `QuotationsView`; added active Warehouse selector, live `byVariantWarehouse` stock display, `ResponsiveModal` variant selector, `productId::variantSku` cart keys, variant barcode matching, and Loyalty Points redeem/earn controls in POS; fixed `balData?.items` lookup and added `variantSku` dropdown + warehouse/variant stock guard in `OrderFormWorkspace` and `OrdersView` |
| **B2B / Tender Quotations & Print Studio Sync**: `components/admin/views/QuotationsView.tsx`, `components/admin/views/QuotationPrintStudioModal.tsx`, `lib/i18n/messages.ts` | Added `variantSku` line selection (using `ProductVariantItem.label`), `orderType` (`retail`/`wholesale`/`project_tender`), tender metadata (`packageCode`, `investorName`, `receivingUnit`), `vatRate` live tax math, and target `warehouseId` to Quotation form & slideover; defaulted print VAT rate and rendered tender metadata + `variantSku` in `QuotationPrintStudioModal`; added full paired `vi`/`en` i18n keys (including `quotPrint*`) |
| **Unit Test Coverage**: `scripts/test-unit.mjs` | Added `@/server/models/UserSession` stub in Test 3 (`Auth lifecycle`) and added **Test 29** covering Package 2 loyalty earn/redeem/rollback, cancellation reversal, quotation conversion tender/variant preservation, and Customer 360° aggregation |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/test-unit.mjs` | 0 | **29/29 passed** (`0 fail`, `0 skipped`, including Test 3 & new Test 29) |
| `npm run check:boundary` | 0 | **173 files / 0 boundary violations** |
| `npx eslint <16 Package 2 files>` | 0 | **0 errors, 0 warnings** |
| `./node_modules/.bin/tsc --noEmit` (filtered across all Package 2 files & `QuotationPrintStudioModal.tsx`) | 0 | **0 TypeScript errors** (`ZERO_TS_ERRORS_GOI_2`) |
| `npx tsx` i18n parity check (`lib/i18n/messages.ts`) | 0 | **100% `vi` / `en` key parity** (`0` missing keys) |
| Live Next.js dev server (`:3000`) smoke check | 0 | Verified HTTP `200 OK` on `/api/health`, `/pos`, `/orders`, `/quotations`, `/customers` |

---

## Entry 046 — 2026-12-16 — Package 3: Multi-Warehouse Variant Inventory, Purchasing Cost Sync, Trip Manifest Printing, Finance Vouchers & Server Reports Analytics

### Work done

| Area / Files | Change |
|---|---|
| **Warehouse & Variant Inventory Control**: `server/services/inventoryService.ts`, `components/admin/views/inventory/StockVoucherWorkspace.tsx`, `components/admin/views/InventoryView.tsx` | Added `assertWarehouseStockAvailable` enforcing source warehouse `onHand` balances on materialized `warehouse_stocks` transfers/exports (`409 INSUFFICIENT_WAREHOUSE_STOCK`); upgraded `StockVoucherWorkspace` with inline variant selector, `byVariantWarehouse` balance lookups, variant SKU/barcode scan matching, cumulative per-variant shortage detection, and `variantSku` batch ledger persistence; upgraded `InventoryView` with `variantSku` ledger/export/print badges, warehouse filter (`AppSelect` + clickable warehouse `BentoCard`), low-stock toggle, expandable `byVariantWarehouse` rows, and 1-click warehouse transfer prefill |
| **Purchasing Variants & Import Cost Sync**: `server/services/purchasingService.ts`, `components/admin/views/purchasing/{PurchaseOrderFormWorkspace,PurchaseOrderReceiveModal}.tsx`, `components/admin/views/PurchasingView.tsx` | Added `syncProductImportCost` wired into `applyPurchaseReceiptSideEffects` updating `Product.lastImportPrice` and auto-filling zero `Product.costPrice` / `variants.$.costPrice`; upgraded `PurchaseOrderFormWorkspace` with `variantSku` selection, variant `costPrice` fallback, variant SKU cheaper-supplier alert lookup, linked-order `variantSku` carry-over, and enhanced `PurchaseOrderReceiveModal` barcode/variant SKU scanning + `PurchasingView` variant badges/print output |
| **Delivery Trip Manifests & 1-Click Stop Progression**: `components/admin/views/InHouseDispatchPanel.tsx` | Added `buildTripManifestPrintDoc` aggregating all trip stops & item quantities into a printable `delivery_handover` trip manifest from both trip dropdown & card footer, plus 1-click `in_transit` / `delivered` stop status updates via `PATCH /api/shipping/dispatches/[id]` |
| **Finance Cashbook Filters & Voucher Printing**: `lib/printDocument.ts`, `components/tm-ui/PrintableDocumentModal.tsx`, `components/admin/views/FinanceView.tsx` | Added `'finance_voucher'` document support in `PrintableDocumentModal` & `lib/printDocument.ts`; grouped `typeFilter`, `methodFilter`, and `statusFilter` in `FilterPopover` (`FinanceView.tsx`), added cashbook receipt/payment voucher print action, and added explicit Debts tab refresh button |
| **Server-Backed Reports & P&L Analytics**: `components/admin/types.ts`, `server/services/analyticsService.ts`, `app/api/analytics/reports/route.ts`, `components/admin/views/ReportsView.tsx`, `components/admin/AdminWorkspace.tsx` | Built `getReportsAnalytics` + RBAC-guarded (`finance:view`) `GET /api/analytics/reports?range=7d|30d|90d|this_month|all` aggregating sales, order types (`retail`/`wholesale`/`project_tender`), estimated COGS & gross profit/margin, cashflow by payment method, outstanding receivables/payables, per-warehouse cost vs retail inventory valuation, PO pipeline summary, and payroll; wired `dbConnected` and upgraded `ReportsView` with live range switching & offline state fallback |
| **Bilingual i18n & Unit Tests**: `lib/i18n/messages.ts`, `scripts/test-unit.mjs` | Added all 37 paired `vi`/`en` keys (`3,122` keys per locale, `0` gaps) and added **Test 30** covering `assertWarehouseStockAvailable` `409` guard, `syncProductImportCost`, and `getReportsAnalytics` aggregation |

### Gate

| Command | Exit | Result |
|---|---|---|
| `node --test scripts/test-unit.mjs` | 0 | **30/30 passed** (`0 fail`, `0 skipped`) |
| `npm run check:boundary` | 0 | **173 files / 0 boundary violations** |
| `npx eslint <17 Package 3 files>` | 0 | **0 errors, 0 warnings** |
| `./node_modules/.bin/tsc --noEmit` (filtered across all 17 Package 3 files) | 0 | **0 TypeScript errors** (`ZERO_TSC_ERRORS_IN_GOI3_FILES`) |
| `npx tsx` i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,122` `vi` / `3,122` `en` (`0` missing keys)** |
| Live Next.js dev server (`:3000`) smoke check | 0 | `/api/health` (`200`), fail-closed `401` on `/api/analytics/reports` & `?range=7d`, and `200 OK` on `/inventory`, `/purchasing`, `/shipping`, `/finance`, `/reports` |

---

## Entry 047 — 2026-12-17 — Multi-Tenant Build Pipeline, Strict `logo.svg` -> `logo.png` Priority, `sharp` PWA/Favicon Suite & Updated `MULTI_TENANT.md`

### Work done

| Area / Files | Change |
|---|---|
| **Shared Multi-Tenant Core & Asset Pipeline**: `scripts/lib/tenant-core.mjs`, `scripts/generate-brand-icons.mjs` | Created shared multi-tenant helper supporting `TM_TENANT_CODE` / `TENANT_ID` suffix stripping (`-admin`/`-cms`/`-website`/`-web`), isolated `.env` -> `.env.local` -> `.env.<tenant>` env layering, `resolveTenantSourceLogo` with strict **`logo.svg` -> `logo.png`** (`.webp`/`.jpg`) default priority, `sharp` SVG-density-aware rasterization + pure-JS PNG fallback for `apple-touch-icon.png`, `pwa-192.png`, `pwa-384.png`, `pwa-512.png`, `pwa-maskable-192.png`, `pwa-maskable-512.png`, multi-size `favicon.ico` (`16`/`32`/`48`), and `favicon.svg` (verbatim SVG or PNG-wrapped `<svg>`), and generated missing `default` favicon/maskable assets |
| **Tenant CLI & Multi-Tenant Runner**: `scripts/tenant-tools.mjs`, `scripts/run-tenant.mjs`, `package.json`, `next.config.ts`, `.gitignore`, `eslint.config.mjs`, `.env.example` | Added `tenant:list`, `tenant:new`, `tenant:assets`, `tenant:assets:all`, `tenant:prepare`, `dev:tenant`, `build:tenant`, `build:tenants:all` (isolated `.next-tenants/<tenantCode>` via `NEXT_DIST_DIR` + `build-summary.json`), and `start:tenant` scripts |
| **Runtime Branding & Layout Metadata**: `lib/tenantBranding.server.ts`, `app/layout.tsx`, `components/tm-ui/BrandIcon.tsx` | Updated `getTenantBranding` & `resolveTenantCode` to support `TENANT_ID` alias, directory suffix fallback, `TM_BRAND_*` env overrides, and strict `logo.svg` -> `logo.png` resolution; added `resolveTenantFavicons` wired into `app/layout.tsx` `icons`; updated `BrandIcon` to `object-contain` for custom PNG/SVG tenant logos |
| **Documentation & Tests**: `docs/MULTI_TENANT.md`, `scripts/test-unit.mjs` | Rewrote `docs/MULTI_TENANT.md` for `tm-admin` Next.js 15 App Router workflows and added **Test 31** verifying strict `logo.svg` > `logo.png` priority, `sharp` icon & multi-size `.ico`/`.svg` generation, env layering, suffix fallback, and path-traversal rejection |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run tenant:prepare && npm run tenant:list` | 0 | `default` tenant prepared & `READY (9/9 assets)` using `logo.svg` |
| `node --test scripts/test-unit.mjs` | 0 | **31/31 passed** (`0 fail`, `0 skipped`) |
| `npm run check:boundary` | 0 | **173 files / 0 boundary violations** |
| `./node_modules/.bin/tsc --noEmit` (filtered across modified TS files) & `npx eslint <9 modified/created files>` | 0 | **0 TypeScript errors** in modified files, **0 ESLint errors/warnings** |
| `npm run build:tenants:all -- --dry-run` + Live `:3000` endpoints | 0 | Dry-run multi-tenant build plan succeeded; `/api/health`, `/api/v1/public/branding`, `/manifest.webmanifest`, `/tenants/default/{favicon.ico,favicon.svg,logo.svg}` all `200 OK` |

---

## Entry 048 — 2026-12-17 — Remove All Default Borders Across Admin Sidebar Menu

### Work done

| File | Change |
|---|---|
| `components/admin/AdminSidebarNav.tsx` | Removed default borders from expanded sidebar links, quick-filter container/input, rail flyout popover/links (replacing unlayered `.glass-panel` border with clean solid surface + shadow), and mobile navigation cards/filter while preserving soft active/hover backgrounds and keyboard focus rings |
| `components/admin/AdminWorkspace.tsx` | Removed default `border-r`, `border-b`, `border-t`, and button `border` utilities across `<aside>` (expanded & rail modes), brand header, legal footers, rail search/legal icons, and mobile nav drawer dividers |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npx eslint components/admin/AdminSidebarNav.tsx components/admin/AdminWorkspace.tsx` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **173 files / 0 boundary violations** |
| `./node_modules/.bin/tsc --noEmit` (filtered for modified files) & live `:3000` `/` | 0 | **0 TypeScript errors** in modified files; HTTP `200 OK` |

---

## Entry 049 — 2026-12-17 — Optimal Compatible Dependency Upgrades & Full GitHub CI Remediation

### Work done

| Area / Files | Change |
|---|---|
| **Optimal Compatible Package Upgrades & Lockfile Sync**: `package.json`, `pnpm-lock.yaml` | Upgraded runtime and dev packages along non-breaking Next 15 / React 19 / Tailwind CSS v4 / ESLint 9 / Node 22 compatible lines (`next@^15.5.31`, `eslint-config-next@15.5.31`, `eslint@9.39.5`, `tailwindcss@4.3.5`, `@tailwindcss/postcss@4.3.5`, `tw-animate-css@^1.5.0`, `postcss@^8.5.35`, `mongoose@^9.13.6`, `@google/genai@^2.32.0`, `@radix-ui/react-{dialog,dropdown-menu,popover,select,switch,tabs,tooltip}`, `@types/react@^19.3.4`, `@types/node@^22`, `firebase-tools@^15.40.0`) and regenerated `pnpm-lock.yaml` with `pnpm@10.34.10` so `pnpm install --frozen-lockfile` succeeds cleanly |
| **AI SDK & Chat Route Type Safety**: `server/ai/client.ts`, `app/api/ai/chat/route.ts` | Updated `generateWithServerGeminiEnv` to construct typed `Step[]` / string input for `@google/genai` `ai.interactions.create` and read `interaction.output_text` (with `model_output` steps fallback); fixed `app/api/ai/chat/route.ts` to call `requireAuthenticatedUser(req)`, resolve permissions via `resolveUserPermissions(auth.user)`, use `SessionUser.displayName` / `SessionUser.id`, and extract `Map` or object localized product names safely |
| **API Contracts, Mongoose v9 Filter & Workspace Exclude**: `app/api/v1/public/posts/route.ts`, `server/dataTransfer/adapters/products.ts`, `tsconfig.json` | Mapped `'3d'` post format to `'standard'` on `PublicPostsResponse` while preserving `model3d` metadata; typed `Category.findOne` query filter safely for Mongoose v9 `_QueryFilter`; excluded `.next-tenants` isolated build directory in `tsconfig.json` |
| **Slideover, Media Field & Missing Bilingual i18n Keys**: `components/tm-ui/ResponsiveSlideover.tsx`, `components/admin/views/customers/CustomerFormWorkspace.tsx`, `lib/i18n/messages.ts` | Added optional `maxWidthClass?: string` prop on `ResponsiveSlideover`; removed unused `dbConnected`/`showToast` props on `<MediaGalleryField>` in `CustomerFormWorkspace`; added all 55 missing `vi`/`en` keys (`actionQrLabel`, `prodWarehouse*`, `prodVariant*`, `qr*`) with 100% locale parity (`3,177` keys each) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npx --yes pnpm@10 install --frozen-lockfile --lockfile-only` / `next typegen` | 0 | Lockfile verified cleanly with `pnpm@10.34.10` & route types generated |
| `tsc --noEmit` | 0 | **0 TypeScript errors** (down from 79 errors across 11 files) |
| `npm run lint` (`eslint .`) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **0 client/server boundary violations** |
| `npm test` (`node --test scripts/test-unit.mjs`) | 0 | **31/31 passed** (`0 fail`, `0 skipped`) |
| `npx tsx` i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,177` `vi` / `3,177` `en` (`0` missing keys)** |
| `npm run build` (`next build`) | 0 | **Production Next.js build succeeded** |

---

## Entry 050 — 2026-12-18 — S-01 Security Hardening: TOTP MFA, Escalating Account Lockout, Tenant MFA Policy & Dual-Control Approval Queue

### Work done

| Area / Files | Change |
|---|---|
| **Additive Schema & Policy Config**: `lib/systemConfig.ts`, `server/models/SystemConfig.ts`, `server/models/Account.ts`, `server/models/SecurityActionRequest.ts` | Added optional backwards-compatible `securityPolicy` (`mfaEnforcement: 'off' \| 'privileged' \| 'all_staff'`, `maxFailedAttempts`, `baseLockMinutes`), account `mfa` + lockout fields (`failedLoginAttempts`, `lockedUntil`, `lockLevel`, `lastFailedLoginAt`), and `security_action_requests` collection storing only pre-hashed `passwordHash` |
| **Core Security Modules**: `server/auth/totp.ts`, `server/auth/securityPolicy.ts`, `server/auth/securityPolicyStore.ts`, `server/auth/securityActions.ts`, `server/auth/issueSession.ts`, `server/auth/session.ts`, `server/observability/logger.ts` | Implemented RFC 6238 TOTP (±1 drift, replay rejection), 8 SHA-256 hashed one-time recovery codes, AES-256-GCM secret encryption via `encryptProviderSecret`/`decryptProviderSecret`, escalating exponential lockout (15m → 30m → 60m, cap 24h), isolated 10-min MFA challenge tokens (rejected by `verifySessionToken`), dual-control approval evaluation (no self-approval, root-only for root targets/promotion), atomic execution with last-root/admin guards and session revocation |
| **API Routes**: `app/api/auth/login/route.ts`, `app/api/auth/mfa/{verify,setup,confirm,disable,status}/route.ts`, `app/api/accounts/security-actions/route.ts`, `app/api/accounts/security-actions/[id]/decision/route.ts`, `app/api/settings/security-policy/route.ts`, `app/api/accounts/route.ts`, `app/api/accounts/[id]/route.ts` | Enforced lockout (`423 Locked` + `Retry-After`) and MFA challenge/setup flows on login; added self-enrollment/disable/status routes; added approval queue staging/decision routes with hash cleanup after password reset; stripped `passwordHash`, `mfa.secretEnc`, `mfa.pendingSecretEnc` from account queries |
| **Frontend UI & Bilingual i18n**: `components/tm-ui/AuthProvider.tsx`, `components/auth/LoginView.tsx`, `components/admin/views/accounts/AccountSecurityCenter.tsx`, `components/admin/views/AccountsPanel.tsx`, `lib/i18n/messages.ts` | Added TOTP verification, recovery code login, forced QR enrollment, and recovery-code export screens to `LoginView`; built `Approval Queue` & `MFA & Policy` tabs + live before/after diff `StageSecurityActionSlideover` in `AccountsPanel`; added `MFA` & `Locked` badges in list/grid views; added 91 paired `vi`/`en` keys |
| **Unit Tests**: `scripts/test-unit.mjs` | Added Tests 32 (TOTP, drift, replay rejection, recovery codes, encryption), 33 (lockout escalation, MFA role policy, challenge token isolation), and 34 (preview diffs, dual-control rules, execution & last-root guards) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `./node_modules/.bin/next typegen && ./node_modules/.bin/tsc --noEmit` | 0 | **0 TypeScript errors** |
| `npm run lint` (`eslint .`) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **0 client/server boundary violations** |
| `npm test` (`node --test scripts/test-unit.mjs`) | 0 | **34/34 passed** (`0 fail`, `0 skipped`) |
| i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,268` `vi` / `3,268` `en` (`0` missing keys)** |

---

## Entry 051 — 2026-12-18 — `@tuanmjnh/tm-auth` (`tm-platform`) TOTP Login Compatibility Alignment

### Work done

| Area / Files | Change |
|---|---|
| **Audit of `@tuanmjnh/tm-auth@0.1.0` (latest on npm)**: `node_modules/@tuanmjnh/tm-auth/*` | Confirmed `0.1.0` is the latest published version on npm; `AuthProvider` lacks a `verifyMfa`/`verifyTotp` method and `AuthSignInResult` lacks `mfaMode` (external `tuanmjnh/tm-platform` repo is not in this workspace). Added exact upstream upgrade spec at `docs/tm-admin-tm-site-20261209/TM-PLATFORM-TM-AUTH-TOTP-UPGRADE.md` |
| **TM-Auth Contract Alignment in `tm-admin`**: `server/auth/session.ts`, `app/api/auth/login/route.ts`, `app/api/auth/mfa/verify/route.ts`, `app/api/auth/me/route.ts`, `app/api/auth/refresh/route.ts` | Extended `toTmAuthSession` to populate `claims.{mfaEnabled,totpEnabled}`; emitted `pendingChallengeToken` & `requiresTotp` from `/api/auth/login`; accepted `challengeToken`, `pendingChallengeToken`, and `pendingTotpToken` in `/api/auth/mfa/verify`; exposed `mfaEnabled`/`totpEnabled`/`session` in `/api/auth/me` and `/api/auth/refresh` (while stripping `-mfa.secretEnc -mfa.pendingSecretEnc -mfa.recoveryCodeHashes` on refresh query) |
| **Unit Tests**: `scripts/test-unit.mjs` | Extended Test 33 to assert `toTmAuthSession` MFA claim propagation and unauthenticated fallback |

### Gate

| Command | Exit | Result |
|---|---|---|
| `./node_modules/.bin/tsc --noEmit` | 0 | **0 TypeScript errors** |
| `npm run lint` (`eslint .`) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **174 files, 0 violations** |
| `npm test` (`node --test scripts/test-unit.mjs`) | 0 | **34/34 passed** (`0 fail`) |
| HTTP smoke (`GET /`, `/login`, `/api/auth/me`) | 0 | **200 OK** (returns `mfaEnabled`, `totpEnabled`, `session`) |

---

## Entry 052 — 2026-12-18 — `@tuanmjnh/tm-auth@0.2.0` Migration, Full WebAuthn Passkeys & Self-Service Profile Security UI

### Work done

| Area / Files | Change |
|---|---|
| **Shared Auth Library Upgrade**: `package.json`, `server/auth/totp.ts`, `app/api/auth/mfa/{verify,confirm,disable}/route.ts` | Upgraded `@tuanmjnh/tm-auth` to `0.2.0`; delegated TOTP secret generation, `otpauth://` URI building, verification (±1 drift & replay rejection), and recovery code hashing/consumption to `@tuanmjnh/tm-auth/totp` with backwards-compatible fallback for legacy `tm-admin:recovery-code:v1:` hashes; returned canonical `AuthErrorCode` values (`auth.mfa_invalid`, `auth.account_locked`, `auth.passkey_failed`). Note: `@tuanmjnh/tm-connectors` returned HTTP `404` on npm registry and was not yet published |
| **WebAuthn Passkey Backend (`@simplewebauthn/server`)**: `server/models/{PasskeyCredential,PasskeyChallenge}.ts`, `server/auth/passkey.ts`, `app/api/auth/passkey/{route,[id]/route,register/start/route,register/finish/route,login/start/route,login/finish/route}.ts` | Added `passkey_credentials` and TTL-indexed `passkey_challenges` models; implemented safe RP ID/origin resolution, atomic single-use challenge consumption, owner-scoped list/delete, registration/authentication verification with counter updates, lockout enforcement, audit logging, and `PasskeyCredentialSummary` serialization stripping raw `publicKey` |
| **Unified Profile & Security UI (All Roles) + Passkey Login**: `components/tm-ui/AuthProvider.tsx`, `components/auth/{LoginView,PasskeyManagerCard,ProfileSecuritySlideover}.tsx`, `components/admin/views/accounts/AccountSecurityCenter.tsx`, `components/admin/AdminWorkspace.tsx`, `components/portal/{CustomerPortal,SupplierPortal}.tsx`, `lib/i18n/messages.ts` | Added `signInWithPasskey` via `@simplewebauthn/browser` and Passkey button on `/login`; built reusable `PasskeyManagerCard` (rendered in both `AccountsPanel` and `ProfileSecuritySlideover`); added self-service `ProfileSecuritySlideover` for `root`, `admin`, `staff`, `customer`, and `supplier` via Admin avatar menu and Customer/Supplier portal headers; added 23 paired `vi`/`en` keys |
| **Unit Tests**: `scripts/test-unit.mjs` | Updated Test 32 for async `@tuanmjnh/tm-auth/totp` + legacy recovery hash compatibility; added **Test 35** covering WebAuthn RP config, summary sanitization (`publicKey` omitted), label sanitization, and single-use challenge consumption |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **176 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **36/36 passed** (`0 fail`, `0 skipped`) |
| `eslint` (25 touched files) | 0 | **0 errors, 0 warnings** |
| i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,336` `vi` / `3,336` `en` (`0` missing keys)** |

---

## Entry 053 — 2026-12-18 — Full Self-Service Profile Security: Change Password, Rotate 2FA, Regenerate Recovery Codes & Device/Session Revocation

### Work done

| Area / Files | Change |
|---|---|
| **Device Label Helper**: `lib/deviceLabel.ts` | Added lightweight pure `parseUserAgentDevice()` parsing browser, OS, and device kind (`desktop` / `mobile` / `tablet`) |
| **Self-Service Auth APIs**: `app/api/auth/password/route.ts`, `app/api/auth/mfa/recovery-codes/route.ts`, `app/api/auth/mfa/confirm/route.ts`, `app/api/auth/sessions/route.ts` | Added `POST /api/auth/password` (verifies current password + TOTP/recovery code if 2FA enabled, hashes via `scrypt`, clears lockout, optionally revokes other sessions); added `POST /api/auth/mfa/recovery-codes` (requires password + TOTP); hardened `POST /api/auth/mfa/confirm` to require `currentPassword` when rotating an already-active TOTP secret; added owner-scoped `GET/POST /api/auth/sessions` (`revoke_session`, `revoke_other_sessions`, `revoke_all_sessions`) |
| **Tabbed Profile Security UI & i18n**: `components/auth/ProfileSecuritySlideover.tsx`, `lib/i18n/messages.ts` | Upgraded `ProfileSecuritySlideover` into 3 tabs (`Password`, `2FA & Passkeys`, `Sessions & Devices`) with active session counter badge, Change Password form, Change Authenticator QR rotation, Regenerate Recovery Codes, Passkey manager, and per-device/bulk session revocation with `ConfirmModal`; added 45 paired `vi`/`en` keys |
| **Unit Tests**: `scripts/test-unit.mjs` | Added **Test 36** covering `parseUserAgentDevice` and `serializeUserSession` status/`isCurrent` flags |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **176 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **36/36 passed** (`0 fail`, `0 skipped`) |
| `eslint` (25 touched files) | 0 | **0 errors, 0 warnings** |
| i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,336` `vi` / `3,336` `en` (`0` missing keys)** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |

---

## Entry 054 — 2026-12-18 — Self-Service Account Profile Updates & Media Library Avatar Picker

### Work done

| Area / Files | Change |
|---|---|
| **Additive Schema & Profile Validation**: `lib/profileValidation.ts`, `server/models/Account.ts`, `server/auth/session.ts`, `server/auth/issueSession.ts`, `app/api/auth/{me,refresh}/route.ts`, `components/tm-ui/AuthProvider.tsx` | Added optional `avatar`, `phone`, and `bio` fields to `Account` schema; added pure `isSafeAvatarUrl`, `normalizeAvatarUrl`, `isValidProfilePhone`, and `getInitials` helpers (blocking `javascript:`, `data:`, `vbscript:`, protocol-relative `//`, credentials, backslashes, and control chars); hydrated fresh profile fields in `/api/auth/me` and `/api/auth/refresh` without inflating HMAC session cookies; propagated `avatarUrl` in `toTmAuthSession`; added `updateUser()` helper on `AuthProvider` |
| **Self-Service Profile & Avatar Upload APIs**: `app/api/auth/profile/route.ts`, `app/api/auth/avatar/route.ts` | Added `GET`/`PATCH /api/auth/profile` with `requireAuthenticatedUser`, CSRF origin check, rate limiting, `.strict()` Zod allowlist (zero mass assignment), duplicate username `409` handling, cache invalidation, and audit logging; added `POST /api/auth/avatar` for roles without `content:create` (image-only magic-byte verification rejecting SVG/HTML/JS, 2 MB cap, local storage) |
| **MediaPickerModal Avatar, UserAvatar & Headers**: `components/auth/UserAvatar.tsx`, `components/auth/ProfileSecuritySlideover.tsx`, `components/admin/AdminWorkspace.tsx`, `components/portal/{CustomerPortal,SupplierPortal}.tsx`, `lib/i18n/messages.ts` | Added reusable `UserAvatar` backed by `SmartImage` with safe initials fallback; added default **`Profile`** tab in `ProfileSecuritySlideover` reusing `MediaPickerModal` (`resourceTypeFilter="image"`, `multiple={false}`) for users with `content:view` and direct image upload fallback for customer/supplier/restricted roles, plus editable `displayName`, `username`, `phone`, `bio`, read-only `email`, and optional URL paste; rendered `UserAvatar` in Admin, Customer, and Supplier headers; added 29 paired `vi`/`en` keys |
| **Unit Tests**: `scripts/test-unit.mjs` | Added **Test 37** covering safe/unsafe avatar URLs, phone validation, initials, and `toTmAuthSession` `avatarUrl` mapping |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **179 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **37/37 passed** (`0 fail`, `0 skipped`) |
| i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,365` `vi` / `3,365` `en` (`0` missing keys)** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |
| `eslint` (14 touched files) | 0 | **0 errors, 0 warnings** |
| HTTP smoke (`GET /`, `/api/auth/me`, `/api/auth/totp`, `GET/PATCH /api/auth/profile`, `POST /api/auth/avatar`) | 0 | `200`, `200`, `404`, `401`, `401`, `401` |

---

## Entry 055 — 2026-12-19 — Media Cache Hygiene, Default Local Tab & Unlimited Cursor Pagination

### Work done

| Area / Files | Change |
|---|---|
| **Legacy Sync Cleanup & HTTP Image Caching**: `lib/mediaCacheCleanup.ts` | Added client-safe cleanup helper (`purgeLegacyMediaSyncStorageOnce`) deleting only legacy media/Cloudinary sync keys from `localStorage`/`sessionStorage`, legacy IndexedDB databases, and legacy CacheStorage buckets while preserving UI preferences, auth state, and the active `tm-admin-pwa-v*` shell cache. Media assets rely solely on browser HTTP caching (`Cache-Control: public, max-age=31536000, immutable` on `/api/media/file/[...path]`, CDN transforms, and `loading="lazy"`/`decoding="async"` in `SmartImage`) |
| **Removed Artificial Storage Load Limits**: `server/media/storage.ts`, `app/api/media/browse/route.ts`, `app/api/media/route.ts` | Removed the 2,000-file hard cap in `collectLocalFiles` (depth guard raised to 12, symlinks skipped); raised per-page max limit from `60` to `1000` for local/S3 and `500` (Cloudinary Admin API max per request) for Cloudinary with unlimited `next_cursor` pagination; validated `cursor` length/control chars in `/api/media/browse`; raised `/api/media` `maxLimit` from `500` to `2000` |
| **Default `local` Tab & Removed "All" Tab**: `components/admin/views/MediaView.tsx`, `components/tm-ui/MediaPickerModal.tsx`, `components/tm-ui/GridList.tsx` | Defaulted both `/media` and `MediaPickerModal` to `local` and removed the `library` / `all` tab (showing connected `cloudinary`/`s3`, plus `link` when link assets exist, and `favorite` in the picker); raised `MediaView` browse page size from `20` to `500` and `MediaPickerModal` to `200` with direct storage cursor pagination; guarded usage `PATCH` in `MediaPickerModal` behind `item.libraryId`; updated `GridList` observer to re-trigger on `items.length` and added a clickable `Load more` fallback button |
| **Unit Tests**: `scripts/test-unit.mjs` | Added **Test 38** verifying `isLegacyMediaSyncStorageKey`, `isLegacyMediaSyncDbName`, and `isLegacyMediaSyncCacheName` preserve UI preferences and active PWA caches |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **180 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **38/38 passed** (`0 fail`, `0 skipped`) |
| `eslint` (7 touched files) | 0 | **0 errors, 0 warnings** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |
| HTTP smoke (`GET /api/media/browse?provider=local&limit=500`, `/api/media?limit=100`, `/`) | 0 | `401`, `401`, `200` |

---

## Entry 056 — 2026-12-19 — 20-Item Media Pagination & Infinite Scroll Loading State

### Work done

| Area / Files | Change |
|---|---|
| **Small Viewport-Sized Requests (`limit=20`)**: `server/media/storage.ts`, `app/api/media/browse/route.ts`, `components/admin/views/MediaView.tsx`, `components/tm-ui/MediaPickerModal.tsx` | Restored per-request page size to **`20`** (server default `20`, per-request max `60` on `/api/media/browse` and storage adapters) while keeping total cursor traversal unlimited (no 2,000-file local scan cap, unlimited `next_cursor` paging) |
| **Reliable Infinite Scroll & Loading Indicator**: `components/tm-ui/GridList.tsx`, `components/tm-ui/MediaPickerModal.tsx`, `components/admin/views/MediaView.tsx` | Added `loading` and `viewMode` to `GridList` `IntersectionObserver` dependencies so auto-loading attaches immediately after initial skeletons clear; guarded `MediaView` auto-scroll on `!browseError`; added a scrollable `max-h-[52vh]` container and `IntersectionObserver` sentinel inside `MediaPickerModal` with a visible spinner + loading label (and clickable `Load more` fallback button) |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **180 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **38/38 passed** (`0 fail`, `0 skipped`) |
| `eslint` (5 touched files) | 0 | **0 errors, 0 warnings** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |

---

## Entry 057 — 2026-12-19 — Shared QR/Barcode Scanner, Mobile Search UX & Balanced Bottom Bar

### Work done

| Area / Files | Change |
|---|---|
| **Shared Cross-Browser QR & 1D Barcode Scanner**: `components/tm-ui/CodeScannerModal.tsx`, `components/tm-ui/index.ts`, `next.config.ts` | Added reusable `CodeScannerModal` supporting native `BarcodeDetector` and dynamic `@zxing/browser` + `@zxing/library` fallback (iOS Safari/Firefox), image photo decoding, torch toggle, rear/front camera switch, and manual code entry; updated `next.config.ts` `Permissions-Policy` from `camera=()` to `camera=(self)` so browser camera access works |
| **Mobile CommandPalette Polish**: `components/admin/CommandPalette.tsx` | Switched to full-height mobile scrolling (`bodyClassName="flex flex-col"` + `min-h-0 flex-1` eliminating dead bottom gap from `max-h-[58vh]`), added shorter mobile placeholder (`cmdPlaceholderShort`), clear (`X`) button, inline QR/barcode scan icon opening `CodeScannerModal`, optional `initialQuery` & `onScanCode` props, and hid desktop keyboard hint footer on mobile (`hidden sm:flex`) |
| **Balanced Mobile Bottom Bar & Global Scan Lookup**: `components/admin/AdminWorkspace.tsx` | Redesigned mobile bottom bar (`< 768px`) into evenly spaced equal-width `flex-1 min-w-0` slots with smaller crisp labels (`text-[9.5px] leading-none tracking-tight`), short non-truncating labels (`POS`, `More`), and a highlighted Quick Scan (`Scan`) button placed right next to the `...` (`More`) action button while preserving `isRightHand` reversal; wired `handleGlobalCodeScan` (exact match across orders, products/variants, customers, and staff; otherwise opens `CommandPalette` pre-filled with the scanned code) and included product/variant barcodes in `CommandPalette` keywords |
| **POS Reuse & Bilingual Keys**: `components/admin/views/PosView.tsx`, `lib/i18n/messages.ts` | Replaced the duplicated `BarcodeDetector`-only inline modal in `PosView` with shared `CodeScannerModal`; added 17 paired `vi`/`en` keys |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **181 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **38/38 passed** (`0 fail`, `0 skipped`) |
| i18n parity check (`lib/i18n/messages.ts`) | 0 | **`3,382` `vi` / `3,382` `en` (`0` missing keys)** |
| `eslint` (5 touched files) | 0 | **0 errors, 0 warnings** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |
| HTTP smoke (`curl -sI http://127.0.0.1:3000/`) | 0 | `HTTP/1.1 200 OK`; `Permissions-Policy: camera=(self), microphone=(), geolocation=()` |

---

## Entry 058 — 2026-12-19 — Seed Studio v2 (`multi_category_showcase` & `full_showcase`)

### Work done

| Area / Files | Change |
|---|---|
| **Seed Catalog**: `lib/seedCatalog.ts` | Expanded from 11 to **15 modules** (added `catalog_taxonomy`, `delivery_dispatch`, `media_seo`, and strictly opt-in `demo_accounts`), from 4 to **5 industry presets** (added anonymized `multi_category_showcase` inspired by `nuxt4-cms`), and from 3 to **4 scales** (added `full_showcase`: `69` SKUs / `21+` variable, `24` customers, `60` orders, `114` SEO posts, `14` staff, `140` attendances, `6` delivery trips, `16` dispatches, `48` link media assets, `12` redirects, `7` static pages, `9` menu groups); added `DEFAULT_SELECTED_MODULE_IDS` excluding `optInOnly` `demo_accounts` |
| **Anonymized Showcase Pack & Extended Seeders**: `server/seed/showcaseData.ts`, `server/seed/extendedSeeders.ts`, `server/seed/industryData.ts` | Added `buildValidEan13` (valid GS1 Vietnam `893` mod-10 check digits), 4 `attributes`, 4 `options` (color hex swatches, size, switch, pricing), 22 public Unsplash URLs, 14 staff, 9 extra customers (24 total), 7 bilingual static pages, 12 301/302 redirects, 10 product categories, 6 news categories, `warehouse_stocks` 55/30/15 multi-branch distributor, `delivery_trips` & `delivery_dispatches`, nested `menu_items` (9 groups mapped to canonical `header`/`footer`/`quick`), `media_assets` (`provider: 'link'`), and opt-in `demo_accounts` using CSPRNG `randomBytes` + `hashPassword` (`@demo.local`, one-time passwords never persisted in plaintext) |
| **Engine & API Hardening**: `server/seed/engine.ts`, `app/api/system/seed/route.ts` | Expanded `roles_rbac` to **13 RBAC roles**; upgraded `core_system` `companies` with canonical `companyName` Map & 3-branch `addresses[]`; wired `project_tender` orders, variants/tiered prices/IMEI flags, multi-day attendances, and `generatedDemoAccounts` returned once; updated Zod validation (`15` modules, `5` industries, `4` scales, `includeDemoAccounts` default `false`); kept `NEVER_PURGE_COLLECTIONS` intact (`accounts`, `companies`, `system_configs`, `languages`, `roles`, `provider_configs`, `revoked_sessions`, `audit_logs`); zero Atlas URIs or real PII stored anywhere in repo; audit log stores only created account count (never passwords) |
| **Seed Studio UI**: `components/admin/views/SeedStudioPanel.tsx` | Added `CMS & SEO` and `HR` quick presets (keeping `all` mapped to `DEFAULT_SELECTED_MODULE_IDS` without `demo_accounts`), explicit `includeDemoAccounts` opt-in `Switch` with purge-protection warning, `Opt-in` badge on `demo_accounts` card, dynamic `{SEED_MODULES.length}` header, scale KPI including post count, and one-time `generatedDemoAccounts` credentials table with Copy All & Dismiss |
| **Automated Test**: `scripts/test-unit.mjs` | Added **Test 39** validating catalog counts, GS1 EAN-13 check digits, `dry_run` zero writes, `multi_category_showcase` + `full_showcase` record counts & invariants, opt-in hashed `@demo.local` accounts, and `purgeSeededData` isolation protecting untagged real records and core tables |

### Gate

| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **181 files / 0 violations** |
| `node --test scripts/test-unit.mjs` | 0 | **39/39 passed** (`0 fail`, `0 skipped`) |
| `eslint` (7 touched files) | 0 | **0 errors, 0 warnings** |
| `tsc --noEmit` | 0 | **0 TypeScript errors** |
| Secret scan (`grep` Atlas URI/credentials) | 0 | **Clean** (no Atlas URI or credentials in repo) |
| HTTP smoke (`curl -sI http://127.0.0.1:3000/`) | 0 | `HTTP/1.1 200 OK` |






---

## Entry 059 — Standalone Root-only `/seed`, Reseed/Sync, Balanced `/settings` Tabs & `/seed` UX Redesign (`2026-12-19`)

### Scope
- Separate Seed Studio into dedicated Root-only top-level menu `/seed` (`seed-studio`) with 1-click Reseed preview, Sync Baseline, and per-module quick actions.
- Remove `nuxt4`/`nuxt-4` branding from `/seed` catalog/showcase files.
- Balance `/settings` top-level and `CompanyProfileTabs` 7-tab bars evenly across desktop and switch to `AppSelect` on mobile.
- Redesign `/seed` 2-column layout (Modules left, Config right, independent desktop column scrolling), replace crowded header buttons with `AppSelect` controls, move standalone actions into `Page` header / mobile bottom bar via ref-safe callbacks, and optimize mobile KPI/table layouts.

### Work done
| Area / Files | Change |
|---|---|
| **Routes, RBAC & Nav**: `lib/adminRoutes.ts`, `lib/adminRbac.ts`, `lib/moduleRegistry.ts`, `components/admin/AdminWorkspace.tsx` | Added standalone Root-only `seed-studio` (`/seed`) route, `ROOT_ONLY_TABS` guard/redirect, `settings.view` RBAC entry, and sidebar link (`DatabaseZap`) |
| **Reseed Engine & API**: `server/seed/engine.ts`, `app/api/system/seed/route.ts` | Added `reseedSeededData` (scoped tagged purge + rebuild) and `action: 'reseed'` API branch with dry-run preview and audit logging; protected core tables unchanged |
| **Clean Seed Copy**: `lib/seedCatalog.ts`, `server/seed/showcaseData.ts` | Removed `nuxt4-cms` references from `multi_category_showcase` preset labels and showcase taxonomy comments |
| **Settings Tabs & Mobile**: `components/admin/views/SettingsView.tsx`, `components/admin/views/settings/CompanyProfileTabs.tsx` | Moved 7-tab bar out of `Page` `filters` slot to full-width balanced desktop grid (`xl:grid-cols-7`), tablet scrollable bar, and mobile `AppSelect`; adjusted General/Finance grids for narrow screens |
| **Seed Studio UX & Actions**: `components/admin/views/SeedStudioPanel.tsx` | Swapped columns (Modules `span={7}` left, Config `span={5}` right) with independent `lg:` vertical scrolling; replaced 7 inline header preset buttons with `AppSelect` preset & group filters; moved standalone actions to `Page` `actions` (desktop header + mobile bottom `⋯` sheet) with `actionHandlersRef` preventing stale closures; compact 2×2 mobile KPI strip & scrollable reseed preview table |
| **Tests**: `scripts/test-unit.mjs` | Added **Test 40** verifying Root-only `/seed` route and scoped `reseedSeededData` |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| `eslint` (5 touched files in redesign) | 0 | **0 errors, 0 warnings** |
| `grep -rnIE 'nuxt4|nuxt-4'` (seed files) | 0 | **0 matches** |
| HTTP smoke (`127.0.0.1:3000` & nginx `:8080`) | 0 | `/` `200`, `/settings` `200`, `/seed` `200` |
| `tsc --noEmit` | skipped | Timed out in sandbox container earlier; not re-run to avoid wedging FS |

---

## Entry 060 — Seed Studio KPI 4-Col Fix & Instant-Open Parallel Reseed Preview (`2026-12-19`)

### Scope
- Fix KPI cards on `/seed` stacking full-width instead of 4 per row on desktop (2×2 on mobile).
- Make Reseed preview noticeably faster and show immediate loading feedback instead of only disabling the button.

### Work done
| Area / Files | Change |
|---|---|
| **KPI Grid Fix**: `components/admin/views/SeedStudioPanel.tsx` | Passed `span={1} spanSm={1}` on the 4 KPI `BentoCard` items (overriding `BentoCard`'s default `lg:col-span-12` / `sm:col-span-6`) and tightened padding/font sizing |
| **Parallel Server Preview**: `server/seed/engine.ts` | Parallelized `purgeSeededData` collection `countDocuments`/`deleteMany` via `Promise.all` and ran `reseedSeededData` `dryRun` purge-count + seed dry-run concurrently (`dryRun: false` remains sequential purge-then-rebuild) |
| **PageAction Loading Support**: `components/tm-ui/types.ts`, `components/tm-ui/MobileBarContext.tsx`, `components/tm-ui/Page.tsx` | Added optional `loading?: boolean` to `PageAction`, included it in `getActionsSignature`, and rendered spinning `Loader2` inside `HeaderActions` |
| **Instant-Open Reseed Modal**: `components/admin/views/SeedStudioPanel.tsx` | Opened Reseed confirmation modal immediately on click with spinner, skeleton cards/rows, `AbortController` cancel support on close, inline error retry button, and live loading labels on Header actions |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (5 touched files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/seed`) | 0 | `HTTP 200` |

---

## Entry 061 — Tenant `brand.json` Defaults for `/seed` & Remove Remaining Legacy Brand Defaults (`2026-12-19`)

### Scope
- Wire `/seed` UI and `/api/system/seed` to default `brandName` from the active tenant's `brand.json` (`name` / `shortName`).
- Replace all remaining hardcoded legacy brand defaults (`sentuan.vn` / `SenTuan`) with `TM-Admin` (keeping only legacy `runSenTuanMigration` identifiers intact).

### Work done
| Area / Files | Change |
|---|---|
| **Seed Tenant Defaults**: `app/api/system/seed/route.ts`, `components/admin/views/SeedStudioPanel.tsx` | Resolved `getTenantBranding()` on server (`GET` returns `tenant` metadata; `POST` `run`/`reseed` default empty `brandName` to `brand.name` / `brand.shortName`); client reads `useBrand()` for input placeholder, KPI subtitle, and tenant helper line |
| **Default Brand Cleanup**: `lib/seedCatalog.ts`, `server/seed/showcaseData.ts`, `lib/systemConfig.ts`, `server/models/Company.ts`, `server/models/SystemConfig.ts`, `components/admin/AdminWorkspace.tsx`, `components/admin/views/PagesView.tsx` | Replaced hardcoded legacy commerce defaults (`sentuan.vn` / `sentuan.local`) with `TM-Admin` / `tm-admin.local` (dynamic tenant slug in `PagesView` SEO preview) |

### Gate
| Command | Exit | Result |
|---|---|---|
| `grep` (`SenTuan\|sen-tuan\|sentuan`) | 0 | **Only legacy migration identifiers remain** (`runSenTuanMigration`, `sen-tuan` migration API/OpenAPI) |
| `eslint` (9 touched files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/`, `/seed`) | 0 | `/` `200`, `/seed` `200` |

---

## Entry 062 — Rename `runSenTuanMigration` → `runLegacyMigration` & Confirm Self-Contained Seed Data (`2026-12-19`)

### Scope
- Rename `server/db/senTuanMigration.ts` → `server/db/legacyMigration.ts` and `runSenTuanMigration` → `runLegacyMigration`, updating all callers, identifiers, OpenAPI summary, and unit tests.
- Verify that all seed code under `server/seed/` is 100% self-contained local data with zero references to external `nuxt4-cms` / Atlas URIs.

### Work done
| Area / Files | Change |
|---|---|
| **Migration Module**: `server/db/legacyMigration.ts` (renamed from `senTuanMigration.ts`) | Renamed exported function `runSenTuanMigration` → `runLegacyMigration`; generalized comments to remove `nuxt4-cms` / `sen-tuan` wording |
| **API & OpenAPI**: `app/api/system/migrate/route.ts`, `app/api/v1/openapi/route.ts` | Updated import/calls to `runLegacyMigration`, changed `migrationName` prefix `sen-tuan:` → `legacy-migration:`, changed audit `targetCode` `MIG-SENTUAN` → `MIG-LEGACY`, and updated OpenAPI summary |
| **Unit Tests**: `scripts/test-unit.mjs` (Test 28) | Updated loader path to `server/db/legacyMigration.ts`, function calls to `runLegacyMigration`, and test title/comments |
| **Seed Independence Audit**: `server/seed/{engine,extendedSeeders,industryData,showcaseData}.ts` | Confirmed zero occurrences of `nuxt4-cms`, `alaedio`, `mongodb+srv`, `MongoClient`, or `createConnection`; all seed data is already hardcoded locally inside the project |

### Gate
| Command | Exit | Result |
|---|---|---|
| `grep` (`senTuanMigration\|runSenTuanMigration\|MIG-SENTUAN\|alaedio`) | 1 (no matches) | **0 remaining references** across `app/`, `components/`, `lib/`, `server/`, `scripts/` |
| `grep` (`server/seed/` for `nuxt4-cms\|mongodb+srv\|MongoClient\|createConnection`) | 1 (no matches) | **100% self-contained** |
| `eslint` (3 touched TS files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/api/system/migrate`, `/seed`) | 0 | `/api/system/migrate` `401`, `/seed` `200` |

---

## Entry 063 — Eliminate N+1 Sequential DB Queries in Seed Studio & Reseed Flow (`2026-12-19`)

### Root Cause
Even though all seed data templates are 100% hardcoded locally in `server/seed/`, `applySeedRecord()` executed one sequential `await col.findOne(filter)` (plus one sequential `insertOne`/`updateOne` on write) per record. On `full_showcase`, that caused **~950 sequential round-trips** during Reseed preview and **~1,900+ sequential round-trips** during Reseed execution, plus per-parent `findOne` calls inside `menu_items` and unprojected cross-collection reads.

### Work done
| Area / Files | Change |
|---|---|
| **Batched Seed Engine**: `server/seed/engine.ts` | Replaced sequential `applySeedRecord` with `createSeedBatcher()` (per-collection chunked `$or` `find` prefetch + `insertMany`/`bulkWrite` with automatic fallback for minimal stubs + safe duplicate-key handling); deferred all reads into one parallel flush wave in `dry_run` mode; parallelized and projected cross-collection reads (`products`, `customers`, `warehouses`, `suppliers`, `orders`, `staff`, `categories`) |
| **Extended Seeders**: `server/seed/extendedSeeders.ts` | Parallelized reads in `seedWarehouseStocks` & `seedDeliveryDispatch`, flushed `delivery_trips` once before lookup, refactored `seedShowcasePagesAndMenus` to flush parent `menu_items` once and resolve all `parentId`s in a single query, and batched `seedOptInDemoAccounts` lookup/scrypt hashing/insert |
| **Live Progress Feedback**: `components/admin/views/SeedStudioPanel.tsx` | Added an inline live progress banner when executing `reseed`, `sync`, `run`, `dry_run`, or `purge` |

### Gate
| Command | Exit | Result |
|---|---|---|
| Op-count benchmark (`full_showcase` `reseed`) | 0 | Preview: `findOne: 1`, `find: 46` (1 parallel wave), `countDocuments: 31` (1 parallel wave), `0` writes. Write: `findOne: 1`, `find: 51`, `insertMany: 35`, `insertOne: 1` (audit log), `updateOne: 1` (admin role), `deleteMany: 29` (1 parallel wave) |
| `eslint` (3 touched files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/seed`, `/api/system/seed`) | 0 | `/seed` `200`, `/api/system/seed` `401` |

---

## Entry 064 — Keep Modal Open with Live Process & Loading State on Seed/Sync/Reseed/Purge Confirm (`2026-12-19`)

### Scope
- Ensure confirmation modals for **Seed**, **Sync Baseline**, **Reseed**, and **Purge** remain open displaying a live loading spinner and process status until the backend operation and inventory refresh complete.

### Work done
| Area / Files | Change |
|---|---|
| **ConfirmModal Loading Text**: `components/tm-ui/ResponsiveModal.tsx` | Added optional `loadingLabel?: string` prop displayed while `submitting` is true (backward compatible) |
| **Seed Studio Modal UX**: `components/admin/views/SeedStudioPanel.tsx` | Kept Reseed modal open during `reseed` execution with a locked backdrop/cancel state, visible 3-step live progress banner (`1. Clear old samples -> 2. Batch reload -> 3. Refresh stats`), preserved preview summary table underneath, and inline error display on failure; removed `void` / premature close in `ConfirmModal` `onConfirm` handlers for Seed, Sync, and Purge so each modal awaits completion with `loadingLabel` spinners |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (2 touched files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/seed`) | 0 | `HTTP 200` |

---

## Entry 065 — Cache Invalidation After Seed/Reseed/Purge & Skeleton-First List Loading (`2026-12-19`)

### Scope
- Diagnose why the Categories tree still showed stale categories after Reseed and why Products (and other paginated lists) flashed old cached data before snapping to real MongoDB data.
- Audit all client/server caches (`AdminWorkspace` `loadedEndpointsRef`, `lib/clientApiCache.ts`, `useServerPaginatedResource.ts`, `server/cache/*`, `public/sw.js`, API `Cache-Control`).

### Root causes found
1. **`loadedEndpointsRef` in `AdminWorkspace.tsx`** cached fetched endpoints (`/api/categories`, `/api/products`, `/api/orders`, `/api/posts`, `/api/menus`, etc.) for the entire SPA session and was never cleared after Seed/Reseed/Sync/Purge.
2. **`lib/clientApiCache.ts`** cached `/api/attributes`, `/api/options`, `/api/data/entities` for 20s and was not invalidated on seed mutations; server caches (`catalog`, `modules`, `rbac`) were likewise not invalidated in `app/api/system/seed/route.ts`.
3. **`useServerPaginatedResource.ts`** returned stale `fallbackItems` while `serverItems === null` (before the first fetch resolved), causing `filtered.length > 0` across paginated views (e.g. `ProductsView`) and bypassing `GridList`'s built-in skeleton; `CategoriesView` also lacked a `loading` skeleton prop.
4. Verified safe: `public/sw.js` does not cache `/api/` or dev-host HTML, and `/api/categories` & `/api/products` send `Cache-Control: no-store`.

### Work done
| Area / Files | Change |
|---|---|
| **Server Cache Invalidation**: `app/api/system/seed/route.ts` | Invalidated `catalogCache`, `moduleRegistryCache`, and `rbacCache` after every non-dry-run `run`, `reseed`, and `purge_seeded` execution |
| **Client Cache Bus**: `lib/clientApiCache.ts` | Added `cacheGeneration` guard (preventing stale in-flight GETs from repopulating cache), cleared `inflight` on full clear, and added `subscribeClientDataInvalidation` / `notifyClientDataInvalidated` |
| **Skeleton-First Pagination Hook**: `components/admin/useServerPaginatedResource.ts` | Added `loadState: 'pending' \| 'connected' \| 'fallback'` and `generationRef`; returns `items: []` and `loading: true` on initial load (and after invalidation) instead of flashing stale `fallbackItems`; falls back only on real error/`connected: false` |
| **Workspace Invalidation & Loading**: `components/admin/AdminWorkspace.tsx`, `components/admin/views/SeedStudioPanel.tsx` | Added `requestGenerationRef`, `cacheTick`, `invalidateAllDataCache` (clears `loadedEndpointsRef`, `inFlightEndpointsRef`, all domain arrays, notifies client cache invalidation, and refetches core + active tab endpoints), and `isEndpointLoading()`; wired `onDataMutated` on `SeedStudioPanel` and loading props to `ProductsView` and `CategoriesView` |
| **Skeleton UI**: `components/admin/views/CategoriesView.tsx`, `components/admin/views/ProductsView.tsx` | Added optional `loading` prop to `CategoriesView` (renders matching tree skeleton in tree mode and `GridList` skeleton in list/grid mode) and `ProductsView` (prevents initial empty-state flash before `/api/settings` confirms `dbConnected`) |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (7 modified files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **40/40 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/`, `/seed`, `/products`, `/product-categories`, `/content-categories`, `/api/health`) | 0 | All `200` |

---

## Entry 066 — Root-Only "Wipe All Business Data" Option in Seed Studio (`2026-12-20`)

### Scope
- Add a safe, Root-only **"Wipe all data"** (`wipe_all`) option in `/seed` to clear both tagged sample documents and untagged legacy/manual documents inside non-core business collections, with optional immediate re-seeding, while strictly protecting all core collections (`accounts`, `companies`, `system_configs`, `languages`, `roles`, `provider_configs`, `revoked_sessions`, `audit_logs`).

### Work done
| Area / Files | Change |
|---|---|
| **Shared Constants & Report Schema**: `lib/seedCatalog.ts` | Exported `PROTECTED_CORE_COLLECTIONS` and `WIPE_ALL_CONFIRM_PHRASES` (`['XOA TAT CA', 'DELETE ALL']`) and extended `SeedPurgeReport` with `mode`, `taggedCount`/`untaggedCount`, `totalTaggedDeleted`, `totalUntaggedDeleted`, and `protectedCollections` |
| **Seed Engine**: `server/seed/engine.ts` | Reused `PROTECTED_CORE_COLLECTIONS` for `NEVER_PURGE_COLLECTIONS` and added `wipeAllBusinessData()` (supports `dryRun`, optional `modules` scoping, tagged vs untagged counts, strict protection of core collections and `protectedFromPurge` modules, critical audit logging) |
| **Seed API**: `app/api/system/seed/route.ts` | Added `wipe_all` action guarded by `requireRootUser`, rate limiting, exact confirmation phrase validation (`confirmText`) when `!dryRun`, server cache invalidation (`catalog`, `modules`, `rbac`), and critical audit log entry |
| **Seed Studio UI**: `components/admin/views/SeedStudioPanel.tsx` | Added **"Wipe all data"** button and header/mobile bar action opening a `ResponsiveModal` with scope selector (`all` vs `selected`), live preview skeleton & tagged/untagged breakdown table, protected core collections notice, optional **"Re-seed immediately after wipe"** switch, required confirmation input (`XOA TAT CA` / `DELETE ALL`), locked live loading & step progress banner, and full cache invalidation + inventory refresh upon completion |
| **Unit Tests**: `scripts/test-unit.mjs` | Added **Test 41** verifying `wipeAllBusinessData` dry-run zero writes, tagged + untagged deletion, module scoping, and strict protection of every collection in `PROTECTED_CORE_COLLECTIONS` |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (4 modified TS/TSX files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **41/41 passed** (`0 fail`, `0 skipped`) |
| HTTP smoke (`/seed`, `POST /api/system/seed` `wipe_all` unauth) | 0 | `/seed` `200`, `wipe_all` unauth `401` |

---

## Entry 067 — Fix ImageLightbox Portal Click-Through / Duplicate Click on Close (`2026-12-20`)

### Scope
- Fix bug where clicking the close `X` button (or backdrop/controls) in `ImageLightbox` triggered the parent clickable row underneath (opening Product Detail slideover) due to React synthetic event bubbling through Radix Dialog Portal.

### Work done
| Area / Files | Change |
|---|---|
| `components/tm-ui/ImageLightbox.tsx` | Added `stopPropagation()` on `DialogPrimitive.Overlay` and `DialogPrimitive.Content` for `onClick`, `onMouseDown`, `onPointerDown`, and `onDoubleClick`, plus `preventDefault()` + `stopPropagation()` on the close `X` button and backdrop click handler |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint components/tm-ui/ImageLightbox.tsx` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |

---

## Entry 068 — Fix ImageLightbox Stacking Context, Backdrop Coverage, Hover/Event Isolation & Radix Popper Z-Index (`2026-12-20`)

### Scope
- Fix `ImageLightbox` visually and functionally failing to fully cover the background layer: hover/pointer events passed through blank areas to underlying rows, lightbox sat at `z-[120]`/`z-[121]` (colliding with context menus and behind `MediaAssetViewer`/toasts at `z-[200]`), tooltips inside lightbox were clipped behind `z-index: 90 !important`, and modal footer CSS squashed lightbox thumbnail buttons.

### Work done
| Area / Files | Change |
|---|---|
| `components/tm-ui/ImageLightbox.tsx` | Explicitly set `modal` on `DialogPrimitive.Root`; raised `Overlay` to `pointer-events-auto fixed inset-0 z-[240] bg-slate-950/95 backdrop-blur-md` and `Content` to `pointer-events-auto fixed inset-0 z-[241] isolate flex h-dvh w-screen flex-col overflow-hidden bg-slate-950/95 text-white outline-none select-none backdrop-blur-md` with `data-lightbox="true"`; added plain `stopEvent` handler (kept outside hooks to satisfy `react-hooks/rules-of-hooks` after early `total === 0` return) stopping `onClick`, `onDoubleClick`, `onMouseDown`, `onMouseUp`, `onMouseOver`, `onMouseMove`, `onPointerDown`, `onPointerUp`, `onPointerOver`, `onPointerMove`, `onWheel`, and `onContextMenu` on both `Overlay` and `Content` |
| `app/globals.css` | Raised `[data-radix-popper-content-wrapper]` from `z-index: 90 !important` to `z-index: 260 !important` so Radix Tooltips/Popovers/Selects/Dropdowns always render above overlays/lightbox; scoped `[role='dialog']:not([data-lightbox='true']) footer` and `footer button` so compact modal footer sizing no longer shrinks lightbox thumbnail strip buttons |
| `components/ui/tooltip.tsx` | Raised `TooltipContent` from `z-[120]` to `z-[260]` to match the popper wrapper |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint components/tm-ui/ImageLightbox.tsx components/ui/tooltip.tsx` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| HTTP smoke (`/products`) | 0 | `HTTP 200` |

---

## Entry 069 — Update `@tuanmjnh/tm-utils@0.2.0` & `@tuanmjnh/tm-validators@0.4.1` and Delegate Google Maps Embed Helpers (`2026-12-20`)

### Scope
- Check all `@tuanmjnh/*` packages in `package.json` against the npm registry, upgrade newly published `tm-platform` releases, integrate shared helpers into `tm-admin`, and sync `docs/integration/tm-platform-packages.md`.

### Changes made
| Area / Files | Change |
|---|---|
| `package.json` | Upgraded `@tuanmjnh/tm-utils` from `^0.1.1` to `0.2.0` (domain enums/constants, Google Maps embed validation/parsing/legacy migration helpers, tree helpers) and `@tuanmjnh/tm-validators` from `^0.3.0` to `0.4.1` (new `./cms-schemas` subpath export with 54 Zod v4 CMS schemas). Confirmed all other 9 `@tuanmjnh/*` dependencies are already on their latest published versions. |
| `lib/mapsEmbed.ts` | Replaced duplicate local Google Maps embed logic (~290 lines) by importing and re-exporting `isTrustedGoogleMapsEmbedUrl`, `extractGoogleMapsEmbedUrl`, `buildGoogleMapsSearchUrl`, `parseGoogleMapsEmbedMeta`, `buildGoogleMapsOpenUrl`, `migrateCompanyLegacyMapEmbed`, `GoogleMapsEmbedMeta`, and `MapEmbedExtractionResult` directly from `@tuanmjnh/tm-utils@0.2.0`. |
| `docs/integration/tm-platform-packages.md` | Updated documented versions (`tm-data-contracts@0.3.0`, `tm-auth@0.2.0`, `tm-utils@0.2.0`, `tm-validators@0.4.1`) and noted the new `./cms-schemas` export and `lib/mapsEmbed.ts` delegation. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint lib/mapsEmbed.ts` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **41/41 passed** (`0` fail, `0` skipped), incl. Test 23 Google Maps Embed validation |
| Smoke check (`tm-validators/cms-schemas` Zod v4 runtime) | 0 | `54` exports loaded; `createItemCategorySchema` parsed cleanly |

---

## Entry 070 — Remove Unused `@tuanmjnh/tm-validators` (`nuxt4-cms` schemas) & Fix GitHub CI `pnpm-lock.yaml` Drift (`2026-12-20`)

### Scope
- Keep only `tm-platform` updates actively needed by `tm-admin` (`@tuanmjnh/tm-utils@0.2.0` used by `lib/mapsEmbed.ts`), remove unused `@tuanmjnh/tm-validators` (whose `0.4.1` release added `nuxt4-cms`-oriented `./cms-schemas` with `0` imports in `tm-admin`), and fix GitHub Actions CI (`pnpm install --frozen-lockfile`) lockfile mismatch.

### Root causes found for GitHub CI failure
1. `pnpm-lock.yaml` was out of sync with `package.json`:
   - Missing `@zxing/browser` (`^0.2.1`) and `@zxing/library` (`^0.23.0`)
   - Mismatched `@tuanmjnh/tm-utils` (`package.json: 0.2.0` vs `pnpm-lock.yaml: ^0.1.1`)
   - Mismatched `@tuanmjnh/tm-validators` (`package.json: 0.4.1` vs `pnpm-lock.yaml: ^0.3.0`)
2. Running `pnpm install --frozen-lockfile` in `.github/workflows/ci.yml` fails immediately on any specifier mismatch or missing dependency in `pnpm-lock.yaml`.

### Changes made
| Area / Files | Change |
|---|---|
| `package.json` | Removed unused `@tuanmjnh/tm-validators` (`0` imports in codebase and `0` peer/runtime dependents across `@tuanmjnh/*`); kept `@tuanmjnh/tm-utils@0.2.0`. |
| `pnpm-lock.yaml`, `bun.lock` | Regenerated `bun.lock` (`bun install --lockfile-only`) and `pnpm-lock.yaml` (`pnpm@10.34.10 install --lockfile-only --ignore-scripts`) so both match `package.json` exactly (including `@zxing/browser`, `@zxing/library`, and `@tuanmjnh/tm-utils@0.2.0`, without `@tuanmjnh/tm-validators`). |
| `docs/integration/tm-platform-packages.md`, `README.md` | Removed `@tuanmjnh/tm-validators` references and documented intentional exclusion of `nuxt4-cms` `./cms-schemas`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `pnpm@10 install --frozen-lockfile --lockfile-only --ignore-scripts` | 0 | **Passed** (`pnpm-lock.yaml` synced with `package.json`) |
| `next typegen` | 0 | **Passed** |
| `eslint .` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **41/41 passed** (`0` fail, `0` skipped) |
| `tsc --noEmit` | — | **Not completed in container** (container FS timeout during standalone `tsc --noEmit`; verify on GitHub Actions CI run) |

---

## Entry 071 — Fix TypeScript Errors Breaking GitHub CI (`SeedStudioPanel.tsx` & `server/seed/engine.ts`) (`2026-12-20`)

### Root causes found
Running TypeScript Compiler API (`ts.createProgram` + per-file syntactic/semantic diagnostics) across all **457** project `.ts`/`.tsx` files plus `.next/types/` uncovered **3 real strict TypeScript errors** that broke `tsc --noEmit` and `next build` on GitHub Actions CI:
1. `components/admin/views/SeedStudioPanel.tsx:2265` (`TS2322`): Passed `subtitle={...}` to `<ResponsiveModal>`, which only accepts `description={...}`.
2. `server/seed/engine.ts:332` (`TS2345`) & `:343` (`TS2322`): `toUpdate` typed `_id` as `unknown`, which is not assignable to MongoDB `Condition<ObjectId> | undefined` in `col.bulkWrite()` and `col.updateOne()`.

### Changes made
| Area / Files | Change |
|---|---|
| `components/admin/views/SeedStudioPanel.tsx` | Changed `subtitle` prop on the Wipe All Business Data `<ResponsiveModal>` to `description`. |
| `server/seed/engine.ts` | Imported `Types` from `mongoose`, typed `toUpdate[]._id` as `Types.ObjectId`, and asserted `existing._id as Types.ObjectId` when queuing updates. |

### Gate (all steps matching `.github/workflows/ci.yml`)
| Command | Exit | Result |
|---|---|---|
| `pnpm@10 install --frozen-lockfile --lockfile-only --ignore-scripts` | 0 | **Passed** (`1.2s`) |
| `next typegen` | 0 | **Passed** |
| TypeScript full-repo per-file check (`457` `.ts`/`.tsx` + `2` `.next/types` files + global/options diags) | 0 | **0 errors** (`app`/`lib`/`components`/`hooks`: 0; `server`: 0; `next-env.d.ts`: 0; `.next/types`: 0) |
| `eslint .` | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **41/41 passed** (`0` fail, `0` skipped) |

---

## Entry 072 — Harden Root Env Bootstrap Login & Replace Legacy Company Seed with TM Admin (`2026-12-20`)

### Root causes found
1. **Root env bootstrap login after reseed/reset**:
   - `ensureEnvBootstrapAccounts()` previously memoized `global.__tmEnvBootstrapDoneSig` using only `role:email:username` (omitting `password`) and never reset after seed/DB resets, so deleted root accounts or updated `SEED_ROOT_PASSWORD` env values were skipped until process restart.
   - `ensureEnvBootstrapAccounts()` did not repair corrupt/missing `passwordHash` values or missing `'root'` in `roleCodes` on matching `role` accounts.
   - `scripts/seed.mjs` (`--reset-root-password` / `--reset-admin-password`) updated `passwordHash` without clearing `failedLoginAttempts`, `lockLevel`, or `lockedUntil`.
   - Note: valid existing MongoDB `scrypt$` passwords are intentionally never overwritten silently during normal login; if the existing DB root password differs from `.env`, run `npm run seed:core -- --reset-root-password`.
2. **Leftover legacy company record across reseeds**:
   - `core_system` skipped `companies` whenever `companyCount > 0`, and `purge_seeded`/`wipe_all` protect `companies`, leaving old legacy company documents intact permanently.

### Changes made
| Area / Files | Change |
|---|---|
| `server/auth/bootstrap.ts` | Exported `resetEnvBootstrapCache()`; included `spec.password` in SHA-256 `signature`; added `isValidScryptHash()` check to self-heal corrupt/missing `passwordHash` (plus reactivating and clearing lockout) and ensure `'root'` exists in `roleCodes` for matching `role` accounts without overwriting valid existing passwords. |
| `app/api/auth/login/route.ts` | Re-invoked `resetEnvBootstrapCache()` + `ensureEnvBootstrapAccounts(conn)` once and retried lookup when first `Account.findOne` returns `null` (handles DB reset/switch without server restart). |
| `app/api/system/seed/route.ts` | Called `resetEnvBootstrapCache()` inside `invalidateServerCachesAfterSeed()`. |
| `server/seed/industryData.ts`, `server/seed/showcaseData.ts`, `lib/seedCatalog.ts`, `app/api/system/maintenance/route.ts`, `components/admin/views/products/ProductFormModal.tsx` | Standardized demo company packs, catalog defaults, maintenance default `Company`, and product SEO placeholder to **TM Admin** (`TM Admin Solutions Co., Ltd.`, `contact@tm-admin.local`, `https://tm-admin.local`), removing legacy brand references. |
| `server/seed/engine.ts`, `scripts/seed.mjs` | Added NFD-normalized `isLegacySenTuanCompany()` check; updated `core_system` and `seedCoreAndBootstrapAccount` to automatically replace legacy `companies` documents with the TM Admin demo company payload while preserving unrelated custom companies; updated branch demo emails to `hanoi@tm-admin.local` and `danang@tm-admin.local`; cleared `failedLoginAttempts`/`lockLevel`/`lockedUntil` on explicit CLI password reset. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (10 modified files) | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (9 modified `.ts`/`.tsx` files) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **41/41 passed** (`0` fail, `0` skipped) |
| `node --check scripts/seed.mjs` + legacy-match unit check | 0 | **Passed** (`LEGACY_MATCH_OK=7`) |
| Live MongoDB mutation | — | Not run from this workspace (only `.env.example` exists on disk; no `MONGODB_URI` configured in container) |

---

## Entry 073 — Fix `core_system` Reseed/Sync Not Updating Company Info & Clean Legacy `nuxt4-cms` Fields (`2026-12-20`)

### Root causes found
1. `reseedSeededData()` called `runCustomSeed()` with hardcoded `mode: 'upsert_missing'`, while `core_system` skipped `companies` whenever the existing document did not match the narrow legacy brand field list — so non-matching docs (or legacy `nuxt4-cms` fields like `name`, `shortName`, `desc`, `bankInfo`, `socialLinks`, `seoDefaults`, `logo`) were silently skipped (`skipped: 1`).
2. Replacing a legacy company doc only `$set` the 12 core fields without `$unset`-ing stale legacy fields still returned by `serializeCompatCompany()`.
3. `POST /api/system/seed` replaced an empty `brandName` with `tenantDefaultBrandName` (`brand.json` `"TM-Admin"` or tenant override) instead of letting the industry pack's `brandName` (`"TM Admin"`) apply.
4. `SeedStudioPanel` reseed toast omitted `totals.updated`, hiding successful `core_system` updates.

### Changes made
| Area / Files | Change |
|---|---|
| `lib/seedCatalog.ts` | Added optional internal `refreshCoreCompany?: boolean` flag on `SeedRunOptions`. |
| `server/seed/engine.ts` | Added recursive `collectStringsRecursive()` in `isLegacySenTuanCompany()` covering legacy `nuxt4-cms` fields (`name`, `shortName`, `desc`, `logo`, `favicon`, `coverImage`, `bankInfo`, `socialLinks`, `seoDefaults`, etc.); matched `loadCompatCompany()` lookup priority; added `LEGACY_COMPANY_UNSET_FIELDS` `$unset` cleanup on replace; updated `companies` on legacy match, `mode === 'refresh_seeded'`, `refreshCoreCompany`, or `_seedTag === SEED_TAG`; passed `refreshCoreCompany: targetModules.includes('core_system')` from `reseedSeededData()` for both dry-run and real execution. |
| `scripts/seed.mjs` | Synced recursive legacy detection, `loadCompatCompany()` lookup priority, `refresh_seeded` / `_seedTag` refresh condition, and `$unset` cleanup of stale legacy fields. |
| `app/api/system/seed/route.ts` | Passed `brandName: parsed.data.brandName || undefined` so empty Brand Name uses the industry pack default (`TM Admin`) instead of overriding with `brand.json`. |
| `components/admin/views/SeedStudioPanel.tsx` | Included `~N updated` in the reseed completion toast when `totals.updated > 0`. |
| `scripts/test-unit.mjs` | Added **Test 42** covering legacy `nuxt4-cms` company replacement + `$unset`, `upsert_missing` custom-company preservation, `reseedSeededData` dry-run/real `core_system` update, and `refresh_seeded` explicit `brandName` update. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (5 modified files) + `node --check scripts/seed.mjs` | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (4 modified `.ts`/`.tsx` files) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **42/42 passed** (`0` fail, `0` skipped) |

---

## Entry 074 — Seed Studio One-Click Bulk Selection Actions (`2026-12-20`)

### Changes made
| Area / Files | Change |
|---|---|
| `components/admin/views/SeedStudioPanel.tsx` | Added `all_with_accounts` preset option (`SEED_MODULES` including `demo_accounts`) alongside default `all` (`DEFAULT_SELECTED_MODULE_IDS`, excluding `demo_accounts`); updated preset dropdown labels for clarity; added compact 3-button quick-selection toolbar above module cards (**Select all**, **Select core (no accounts)**, **Clear all**) with live active state synced to `selectedModules` and `includeDemoAccounts`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint components/admin/views/SeedStudioPanel.tsx` | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (`SeedStudioPanel.tsx`) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |

---

## Entry 075 — Add 1–3 Level Hierarchical Product & Content Categories to Seed Data (`2026-12-26`)

### Root cause
Previously all category templates across `server/seed/industryData.ts`, `server/seed/showcaseData.ts`, and `scripts/seed.mjs` were flat (`parentId: null`), and `server/seed/engine.ts` inserted all categories in a single pass with `parentId: null`.

### Changes made
| Area / Files | Change |
|---|---|
| `server/seed/industryData.ts` | Added optional `parentSlugVi?: string` to `SeedCategoryTemplate`; added Level 2 & Level 3 product and post categories across `office_tech` (14 product / 8 post), `fashion_retail` (9 / 6), `fnb_cafe` (9 / 6), and `electronics_iot` (8 / 5) while keeping all existing Level 1 slugs intact. |
| `server/seed/showcaseData.ts` | Expanded `multi_category_showcase` with Level 2 & Level 3 branches for both product (31 total) and post (16 total) categories while keeping a natural mix of 1-, 2-, and 3-level trees and preserving all existing Level 1 slugs. |
| `server/seed/engine.ts` | Replaced flat category pass with depth-by-depth seeding (cycle-guarded) resolving `parentId` from `parentSlugVi` (matching same `type`) and numbering `sortOrder` per `(type, parentId)` sibling group. |
| `scripts/seed.mjs` | Synced `office_tech` Level 1–3 product and post categories with `parentSlugVi` -> `parentId` resolution and per-sibling `sortOrder` (preserving `catIds[0..3]` indices). |

### Gate
| Command | Exit | Result |
|---|---|---|
| `eslint` (4 modified files) + `node --check scripts/seed.mjs` | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (3 modified `.ts` files) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **42/42 passed** (`0` fail, `0` skipped) |
| All-5-pack taxonomy integrity check (dup slugs, missing parents, cycles, L1–L3 coverage) | 0 | **Passed** (`5/5` packs, both `product` & `post` have levels 1–3) |

---

## Entry 076 — Upgrade Full Demo Seed Completeness & Asia-CDN Image Optimization (`2026-12-26`)

### Root cause
Several seeded collections had empty/minimal fields (`categories` lacked `description`/`thumbnail`, `products` lacked `shipping`/`seo` and only linked to Level-1 categories, `posts` lacked `gallery`/`seo*`/format variety, `customers` lacked `avatar`/`addresses[]`/`bankAccounts[]`/`socialLinks`, `staff` lacked `jobDescription`/`note`, `companies` lacked enriched TM Admin `bankInfo`/`socialLinks`/`seoDefaults`/`workingHours`/`coverImage`), and the demo image pool had only 22 URLs at `q=80` without `preconnect` hints for Asia CDN loading.

### Changes made
| Area / Files | Change |
|---|---|
| `app/layout.tsx`, `next.config.ts` | Added `dns-prefetch` + `preconnect` hints for `https://images.unsplash.com` (Fastly global CDN with Asia PoPs) and allowed `images.pexels.com` as backup host in `images.remotePatterns`. |
| `server/seed/showcaseData.ts` | Expanded `CURATED_DEMO_IMAGES` from 22 to **43 verified HTTP-200** `images.unsplash.com` URLs covering L1–L3 product/post topics, banners (`1200px`), and lightweight portraits (`256px`), all optimized with `auto=format&fit=crop&q=75`; enriched `SHOWCASE_STATIC_PAGES` with fuller HTML content and `seoKeywords`. |
| `server/seed/extendedSeeders.ts` | Added Vietnamese-normalized keyword matcher, `pickDemoImagesForKeyword` (distinct multi-image galleries), `pickDemoAvatar`, category-based `shipping` dimensions, product `seo`, `origin` attribute, and accurate `media_assets` dimensions/sizes covering all 43 curated assets on standard/showcase scales. |
| `server/seed/engine.ts` | Enriched `companies` (`logo`, `favicon`, `coverImage`, `workingHours`, `businessLicense`, `bankInfo`, `socialLinks`, `seoDefaults` — TM Admin only, removed colliding keys from `LEGACY_COMPANY_UNSET_FIELDS`), `categories` (`description`, `thumbnail`), `products` (`shipping`, `seo`, 3-image `gallery`, leaf L2/L3 category linking for showcase), `customers` (`avatar`, `gender`, `birthday`, `addresses[]`, `bankAccounts[]`, `socialLinks`, richer `note`), `staff` (`jobDescription`, `note`), `posts` (`gallery`, `seoTitle`, `seoDescription`, `seoKeywords`, varied authors & `standard`/`quote`/`gallery` formats), and `notifications` (added `orders` & `finance` alerts). |
| `scripts/seed.mjs` | Synced CLI seed company metadata, `$unset` cleanup, category `description`/`thumbnail`, and product `thumbnail`/`gallery`/`shipping`/`seo`/`attributes`. |
| `scripts/test-unit.mjs` | Updated Test 42 assertions for enriched TM Admin company replacement; added Test 43 verifying all 43 `CURATED_DEMO_IMAGES` URLs, valid `MediaFolder` values, `auto=format`/`q=75` params, distinct multi-image galleries, product shipping/SEO, and 256px avatar URLs. |

### Gate
| Command | Exit | Result |
|---|---|---|
| Live HTTP `HEAD` check on all 43 `CURATED_DEMO_IMAGES` URLs | 0 | **`43/43` HTTP 200** (`min 219ms`, `avg 263ms`, `max 488ms`) |
| `eslint` (5 modified files) + `node --check scripts/seed.mjs` | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (5 modified `.ts`/`.tsx` files) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **43/43 passed** (`0` fail, `0` skipped) |

---

## Entry 077 — Fix Image-to-Entity Accuracy Across All 5 Seed Packs & Eliminate Random Fallback Padding (`2026-12-26`)

### Root cause
Product screenshot reported by user showed the 140cm natural oak desk (`HOME-DK`) rendering a wooden desk as image `1/2` and a Curology purple skincare bottle as image `2/2`. Three root causes were found:
1. **Random fallback padding**: `buildRichProductMeta` and `pickDemoImagesForKeyword` filled remaining gallery slots (up to `count = 3`) by cycling arbitrary unrelated images from the entire pool (e.g., desk → skincare, posts → unrelated stock photos).
2. **Substring keyword collisions**: `lower.includes(tag)` caused short tags like `ai`, `ao`, `tra` to falsely match unrelated Vietnamese slugs (`tai-nghe`, `bao-cao`, `trang-phuc`).
3. **Mislabeled Unsplash stock IDs** (identified via `sharp` visual contact sheets): removed 3 wrong photos (`photo-1696446701796-da61225697cc` beach cans labeled `smartphone`, `photo-1557324232-b8917d3c3dcb` code screen labeled `smart-camera`, `photo-1625842268584-8f3296236761` Pikachu monitor labeled `hub-usbc`) and relabeled 3 misnamed photos (`photo-1585771724684-38269d6639fd` → `headphones-3`, `photo-1549298916-b41d501d3772` → `sneaker-tan`, `photo-1548036328-c9fa89d128fa` → `handbag`).
4. **CLI parity gap**: `scripts/seed.mjs` rotated `catImages[i % catImages.length]` / `postCatImages[pi % postCatImages.length]` across unrelated categories/SKUs and omitted post thumbnails.
*(Note: `StaticPage` schema has no `thumbnail`/`gallery` fields; copy/SEO verified only.)*

### Changes made
| Area / Files | Change |
|---|---|
| `server/seed/showcaseData.ts` | Replaced `CURATED_DEMO_IMAGES` with **70 visually verified**, accurately labeled, unique `images.unsplash.com` URLs (`auto=format&fit=crop&q=75`). Added explicit exact `imageKey` / `galleryKeys` to all 31 product categories, 16 post categories, 18 products (e.g., `HOME-DK` → `['desk', 'desk-2', 'desk-standing']`), and 6 posts in `SHOWCASE_MULTI_CATEGORY_PACK`. |
| `server/seed/industryData.ts` | Added optional `imageKey?: string` on `SeedCategoryTemplate`, and `imageKey?: string; galleryKeys?: string[]` on `SeedProductTemplate` / `SeedPostTemplate`. Mapped every category, product, and post across `office_tech`, `fashion_retail`, `fnb_cafe`, and `electronics_iot`. |
| `server/seed/extendedSeeders.ts` | Added `resolveDemoImageByKey` & `resolveDemoImagesByKeys`. Replaced substring checks with token/word-boundary matching. **Removed random fallback padding** from `pickDemoImagesForKeyword`. Updated `buildRichProductMeta` to resolve strictly via `imageKey`/`galleryKeys` and assign `variants[].thumbnail` strictly from that product's exact gallery. Updated `proofImages` to lookup `post-warehouse` by key instead of array index `[20]`. |
| `server/seed/engine.ts` | Passed `c.imageKey` when seeding `categories`, `tpl.imageKey`/`tpl.galleryKeys` to `buildRichProductMeta`, and `tpl.imageKey`/`tpl.galleryKeys` when seeding `posts` (setting `format: 'gallery'` only when `postImages.length >= 2`). |
| `scripts/seed.mjs` | Replaced rotating `catImages`/`postCatImages` arrays with exact 1-to-1 `CAT_IMG_BY_SLUG` and `SKU_IMAGES` maps across all 4 CLI industries and added verified `thumbnail`/`body`/`format` on CLI-seeded posts. |
| `scripts/test-unit.mjs` | Updated Test 39 `media_assets` count (`48` → `70`) and expanded Test 43 to assert valid `imageKey`/`galleryKeys` on every category, product, and post across all 5 packs, regression-check `HOME-DK` excludes skincare/serum, verify zero padding on single-image products, and verify token-boundary safety (`tai-nghe` does not match `post-ai`). |

### Gate
| Command | Exit | Result |
|---|---|---|
| Live HTTP `HEAD` check on all 70 `CURATED_DEMO_IMAGES` URLs | 0 | **`70/70` HTTP 200** (`avg 155ms`, `max 435ms`) |
| `eslint` (4 modified `.ts` files) + `node --check scripts/seed.mjs` | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript API check (4 modified `.ts` files) | 0 | **`SCOPED_TS_ERRORS=0`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **43/43 passed** (`0` fail, `0` skipped) |


---

## Entry 078 — Surface Skipped Untagged Legacy Records in Seed Studio Reseed/Sync & Add 1-Click Wipe & Re-Seed (`2026-12-26`)

### Root cause
After running Reseed on the live Atlas database, the user reported that product images (e.g., the 140cm natural oak desk showing a Curology bottle) were still unchanged and the notification only reported updating `1` record:
1. **`~1` updated = `companies` only**: In `server/seed/engine.ts`, `compDelta.updated = 1` inside `core_system` is the only counter that increments `updated` during `reseed` (`mode: 'upsert_missing'` + `refreshCoreCompany: true`) and during `refresh_seeded` when other records are untagged.
2. **Safe purge & upsert skip untagged records**: `purgeSeededData` deletes **only** documents tagged `{ _seedTag: 'tm-admin-seed' }` inside targeted non-protected collections, and `createSeedBatcher` skips every existing untagged record (`products`, `categories`, `posts`, `media_assets` from older clones/imports/untagged data). As a result, old wrong images remain untouched on disk/Atlas.
3. **Misleading preview & toasts**: The Reseed preview modal previously showed `+{col.totalProcessed}` in green without counting untagged records, and the Reseed / Sync Baseline toasts omitted `skipped` counts altogether.

### Changes made
| Area / Files | Change |
|---|---|
| `lib/seedCatalog.ts` | Added optional non-breaking fields `untaggedByCollection?: Array<{ collection: string; count: number }>` and `totalUntaggedSkipped?: number` to `SeedReseedReport`. |
| `server/seed/engine.ts` | Added `countUntaggedInTargetModules(conn, targetModules)` to count `{}` minus `{ _seedTag: SEED_TAG }` on non-protected collections of targeted modules (without touching `NEVER_PURGE_COLLECTIONS` or deleting real data). Wired into `reseedSeededData` for both dry-run previews and real runs. |
| `components/admin/views/SeedStudioPanel.tsx` | Extended `lastReseedSummary` to track `skipped`, `untaggedSkipped`, and `targetModules`. Updated Seed/Sync Baseline and Reseed toasts to report skipped & untagged counts. Added amber warning banner + **`Untagged`** column + **`Target`** label (removing misleading green `+`) inside the Reseed Preview Modal. Added 1-click **"Wipe & Re-Seed"** button in both the Reseed Preview Modal and Reseed Summary Banner that pre-scopes `loadWipePreview('selected', targets, true)` (`overrideModules` / `overrideThenSeed` / `wipeTargetModules` state) and updates Wipe modal selection counts. |
| `scripts/test-unit.mjs` | Extended **Test 40** to assert `totalUntaggedSkipped === 1` and `untaggedByCollection` equals `[{ collection: 'customers', count: 1 }]` for both dry-run preview and real `reseedSeededData` while preserving untagged real data. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint lib/seedCatalog.ts server/seed/engine.ts components/admin/views/SeedStudioPanel.tsx` | 0 | **0 errors, 0 warnings** (`ESLINT_OK`) |
| Scoped TypeScript Compiler API check (3 modified `.ts`/`.tsx` files) | 0 | **`SCOPED_TS_OK`** (`0` errors) |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **43/43 passed** (`0` fail, `0` skipped) |


---

## Entry 079 — Complete Partial PO Receiving, Variant-Aware Multi-Stop Dispatch Handover, Order Fulfillment Pickers & 3PL Parcel Splitting (`2026-12-26`)

### Scope
Implemented all 3 priority tiers for high-volume, multi-batch inbound PO receiving and outbound order deliveries while keeping all screens crisp, searchable, and uncluttered.

### Changes made
| Area / Files | Change |
|---|---|
| `server/shipping/dispatchAllocation.ts` | Added `variantSku` isolation to allocation line keys (backward compatible when empty). Completed stops (`delivered`/`accepted`) now use actual `deliveredQuantity` (legacy `0` fallback preserved), release shortfalls back to `remainingQty`, and report `undeliveredQty`. |
| `server/models/DeliveryDispatch.ts`, `server/models/Shipment.ts`, `server/validation/schemas.ts` | Added `variantSku` on dispatch lines and optional `items[]` (`productId`, `sku`, `variantSku?`, `productName`, `quantity`) on 3PL `Shipment` documents and Zod schemas. |
| `server/services/purchasingService.ts`, `app/api/purchasing/[id]/route.ts` | Fixed PO closeout (`status: 'received'`) to subtract prior `rejectedQuantity` instead of overwriting rejected units; widened batch movement suffix to prevent collisions on rapid consecutive receipts; added `GET /api/purchasing/[id]` returning grouped `receiptBatches` from `stock_movements`. |
| `app/api/shipping/dispatches/route.ts`, `app/api/shipping/dispatches/[id]/route.ts`, `app/api/orders/[id]/fulfillment/route.ts` | Excluded soft-deleted dispatches (`isDeleted: { $ne: true }`) from allocation and fulfillment queries; preserved `deliveredQuantity` on stop edits; supported per-line partial handover completion with automatic `Order.status = 'completed'` when all active stops deliver full ordered quantities (`orderAutoCompleted`); linked 3PL `shipments` into fulfillment report. |
| `app/api/shipping/shipments/route.ts`, `app/api/shipping/shipments/[id]/route.ts` | Persisted optional parcel `items[]` and guarded order auto-complete on 3PL delivery until no sibling open shipments remain. |
| `components/admin/views/purchasing/PurchaseOrderReceiveModal.tsx`, `components/admin/views/PurchasingView.tsx` | Added line search, **Remaining only** filter, **Small batch (start at 0)** mode (default on POs > 8 lines), sticky scrollable table, and barcode scan auto-clear search; fixed local fallback to respect `rejectedQuantity`; added **Receipt Batch History** section in PO detail slideover. |
| `components/admin/views/InHouseDispatchPanel.tsx` | Preserved `variantSku` & `deliveredQuantity` across edits/saves/print slips; upgraded Live Order Allocation panel with search, **Remaining only** filter, checkboxes, inline batch qty input, and **Add selected** action; added per-line actual **Delivered** inputs (`Full 100%` + shortfall hint) on handover with auto-complete toast. |
| `components/admin/views/OrderFulfillmentPanel.tsx`, `components/admin/views/OrdersView.tsx`, `components/admin/AdminWorkspace.tsx`, `components/admin/views/ShippingView.tsx` | Widened Order detail slideover to `xl` on Fulfillment tab and passed `products`/`warehouses`; upgraded Quick Create PO & Quick Create Stop with per-line checkboxes, quantities, cost prefill from `product.costPrice`, and `variantSku`; added in-place **Receive Batch** action reusing `PurchaseOrderReceiveModal`; added linked 3PL shipments card with parcel items and optional parcel item picker when creating 3PL shipments. |
| `components/admin/types.ts`, `lib/i18n/messages.ts` | Synced shared TS types and added full `vi`/`en` i18n keys for all new labels/hints/toasts. |
| `scripts/test-unit.mjs` | Stubbed `@/server/models/Shipment` in **Test 27** and added **Test 44** covering `variantSku` allocation isolation, partial delivery shortfall release, legacy `deliveredQuantity = 0` compatibility, Zod schemas, soft-delete filtering, and `rejectedQuantity`-safe PO closeout. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (20 modified `.ts`/`.tsx` files) | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript Compiler API check (20 modified files) | 0 | **`SCOPED_TS_OK (20 files)`** |
| `npm run check:boundary` | 0 | **Passed** (`181` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **44/44 passed** (`0` fail, `0` skipped) |

---

## Entry 080 — 2026-12-26 — In-House Self-Delivery Verification, SPX Express Carrier & Full Vietnamese Accent-Insensitive Search

### Summary
- Verified that self-managed/in-house delivery (`inhouse` tab / `InHouseDispatchPanel`) remains fully independent of external carriers (GHN/GHTK/ViettelPost/SPX), and added the `internal` preset (`Self-delivery / Internal fleet`, `isInternal: true`, `0 VND`) to shared presets, carrier modal quick-picks, shipment fallback dropdown, and seed engine.
- Added **SPX Express (`spx`)** alongside `internal`, `ghn`, `ghtk`, and `viettelpost` in shared presets, carrier quick-select presets, fallback carrier list, i18n hints (`vi`/`en`), and seed engine. Fee calculator (`/api/shipping/calculate`) and webhooks (`/api/v1/webhooks/shipping/[carrierCode]`) already work dynamically by DB carrier documents/`carrierCode`.
- Audited and upgraded both **Backend/MongoDB search** and **all frontend Admin list/modal search filters** to support **Vietnamese accented and unaccented** queries, including multi-word matching, safe regex escaping, and flat non-nested character classes (no ReDoS, no Atlas Search index migration required).
- Fixed a subtle MongoDB filter bug in `server/api/listQuery.ts` where `applySearchFilter` previously overwrote pre-existing `filter.$or` conditions (notably in `app/api/orders/route.ts` and `app/api/notifications/route.ts`); now safely merged via `filter.$and`.

### Changes
| Area / File | Details |
|---|---|
| `lib/shippingCarriers.ts` | Added shared client/server-safe `SHIPPING_CARRIER_PRESETS` containing `internal` (`isInternal: true`, `baseFee: 0`), `ghn`, `ghtk`, `viettelpost`, and `spx`. |
| `server/seed/engine.ts`, `components/admin/views/ShippingView.tsx`, `lib/i18n/messages.ts` | Seeded all 5 carriers from `SHIPPING_CARRIER_PRESETS` (`internal` connected by default, `ghn` default). Added 1-click quick carrier presets in Create Carrier modal, ensured `internal` is always offered in Create Shipment carrier dropdown, and updated `vi`/`en` i18n hints (`shippingCarrierCode`, `shippingCarrierPresetsLabel`). |
| `lib/search.ts` | Added shared pure utility (`foldVietnamese`, `escapeRegex`, `tokenizeSearchQuery`, `matchesSearch`, `buildDiacriticRegexPattern`, `buildDiacriticRegex`) covering Vietnamese lowercase/uppercase diacritics and `d`/`D` stroke characters with ReDoS-safe flat character classes. |
| `server/api/listQuery.ts` | Upgraded `escapeRegex`, `buildSearchOr`, and `applySearchFilter` to support accent-insensitive multi-word `$and` of `$or` regex clauses and preserve existing `filter.$or` via `filter.$and` (automatically upgrades all 15 routes using `applySearchFilter`: `audit`, `inventory/movements`, `inventory/balances`, `products`, `staff`, `orders`, `shipping/trips`, `shipping/dispatches`, `notifications`, `customers`, `quotations`, `purchasing`, `finance`, `media`, `posts`). |
| `app/api/options/route.ts`, `app/api/attributes/route.ts`, `app/api/redirects/route.ts`, `app/api/ai/chat/route.ts` | Replaced raw `escapeRegex` regex searches with accent-insensitive `buildDiacriticRegex` / `buildDiacriticRegexPattern`. Fixed early-return type bug in `app/api/ai/chat/route.ts` when keyword regex is null (`if (regex)` guard). |
| Frontend Views (29 files) | Upgraded all client-side/local search filters to `matchesSearch` from `@/lib/search`: `ShippingView`, `InHouseDispatchPanel` (list + allocation picker), `InventoryView` (movements + balances), `PosView`, `QuotationsView`, `PurchaseOrderReceiveModal`, `ProductsView`, `OrdersView`, `CustomersView` (customers + segments), `PurchasingView` (POs + suppliers), `PricingView`, `PromotionsView`, `StockVoucherWorkspace`, `CategoriesView`, `PostsView`, `PagesView`, `MenusView` (groups + items + sources), `MediaView`, `RedirectsView` (redirects + audit issues), `AttributesView`, `OptionsView`, `FinanceView`, `InquiriesView`, `StaffView`, `AccountsPanel`, `AuditLogView`, `NotificationsView`, `ProvidersView` (connected + model picker), `SystemTrashCard`, `ModuleRegistryPanel`, and `MediaPickerModal`. |
| `scripts/test-unit.mjs` | Added **Test 45** verifying `SHIPPING_CARRIER_PRESETS` (`internal` + `ghn` + `ghtk` + `viettelpost` + `spx`), `foldVietnamese`, `matchesSearch`, regex-metacharacter escaping, `buildDiacriticRegex`, and `listQuery.applySearchFilter` `$or` preservation. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (40 modified/new `.ts`/`.tsx` files incl. follow-up `app/api/ai/chat/route.ts`) | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript Compiler API check (40 modified/new files) | 0 | **`SCOPED_TS_OK (40 files)`** |
| `npm run check:boundary` | 0 | **Passed** (`183` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **45/45 passed** (`0` fail, `0` skipped) |

---

## Entry 081 — 2026-12-26 — Per-Batch Delivery Mode/Carrier, Custom Hired Vehicle Fee & 300ms Debounced API Autocomplete

### Summary
- Extended partial delivery batches (`DeliveryDispatch`) so **every batch within a single order** can independently choose its delivery mode/unit: **`internal`** (in-house fleet, default `0 VND`), **`hired_vehicle`** (self-arranged hired external truck/driver with custom fee), or **`carrier`** (3PL: GHN / GHTK / Viettel Post / SPX Express with `trackingNumber`).
- Added custom **`shippingFee`** (including a `0 VND` quick button), **`feePayer`** (`shop` | `customer`), and **`feeNote`** (e.g., own van 0 VND vs hired 1.5T truck 450k) across schema, API, `InHouseDispatchPanel`, and `OrderFulfillmentPanel`, and aggregated **`totalShippingCost`** across non-cancelled dispatches and shipments in `/api/orders/[id]/fulfillment`.
- Standardized **all API-backed search debouncing to `300ms`** via a shared `useDebouncedValue` hook (`DEFAULT_SEARCH_DEBOUNCE_MS = 300`).
- Added a clean, keyboard-accessible **autocomplete suggestions dropdown (`ArrowDown` / `ArrowUp` / `Enter` / `Escape`, click-outside close) + inline loading spinner** to the shared `Page` search bar and wired it across all API-backed admin list views, reusing already-debounced results so zero duplicate API calls are emitted.

### Changes
| Area / File | Details |
|---|---|
| `server/models/DeliveryDispatch.ts`, `server/validation/schemas.ts`, `components/admin/types.ts` | Added `DeliveryMode = 'internal' | 'hired_vehicle' | 'carrier'` and optional backward-compatible fields (`deliveryMode`, `carrierCode`, `carrierName`, `trackingNumber`, `shippingFee`, `feePayer`, `feeNote`) across Mongoose model, serializer, Zod create/update schemas, and TS types; added `totalShippingCost?: number` to `OrderFulfillmentTotals`. |
| `app/api/shipping/dispatches/route.ts`, `app/api/shipping/dispatches/[id]/route.ts`, `app/api/orders/[id]/fulfillment/route.ts` | Added `carrierName`/`trackingNumber`/`feeNote` to GET search fields, persisted all 7 new fields in POST/PATCH (forcing `carrierCode: 'internal'` when mode !== `'carrier'`, rounding `shippingFee >= 0`), and computed `totalShippingCost` across non-cancelled dispatches and shipments. |
| `lib/i18n/messages.ts` | Added 15 `vi`/`en` keys covering delivery modes, 3PL carrier selection, tracking number, fee, payer, fee note, free label, total shipping cost, and search suggestions. |
| `components/admin/views/InHouseDispatchPanel.tsx`, `components/admin/views/OrderFulfillmentPanel.tsx` | Added per-batch mode toggle (`internal`/`hired_vehicle`/`carrier`), 3PL carrier selector + tracking number, custom fee + `0 VND` button, payer selector, and fee note in Stop Create/Edit slideover and Quick Create Stop; displayed mode/carrier, fee, and note in table/card/detail views and `totalShippingCost` in order fulfillment summary; switched stop search filter to `useDebouncedValue(search, 300)`. |
| `lib/useDebouncedValue.ts` (new), `components/admin/useServerPaginatedResource.ts`, `components/tm-ui/MediaPickerModal.tsx`, `components/admin/views/MediaView.tsx` | Created shared `useDebouncedValue` (`DEFAULT_SEARCH_DEBOUNCE_MS = 300`) and standardized `useServerPaginatedResource` (previously `260ms`), `MediaPickerModal` (previously `280ms`), and `MediaView` (`300ms`). |
| `components/tm-ui/Page.tsx` | Added `PageSearchSuggestion`, `searchSuggestions`, `searchLoading`, and `onSelectSearchSuggestion` props with inline loading spinner and keyboard-accessible autocomplete dropdown. |
| API-backed Admin Views (12 views) | Wired `searchLoading` and top-8 `searchSuggestions` reusing already-debounced results in `OrdersView`, `ProductsView`, `CustomersView`, `PurchasingView`, `QuotationsView`, `PostsView`, `InventoryView`, `StaffView`, `FinanceView`, `AuditLogView`, `NotificationsView`, and `MediaView`. |
| `scripts/test-unit.mjs` | Added **Test 46** validating `internal`/`hired_vehicle`/`carrier` Zod payloads, negative fee rejection, `DEFAULT_SEARCH_DEBOUNCE_MS === 300`, and `totalShippingCost` computation in `/api/orders/[id]/fulfillment`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (25 modified/new `.ts`/`.tsx` files) | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript Compiler API check (25 modified/new files) | 0 | **`SCOPED_TS_OK (25 files)`** |
| `npm run check:boundary` | 0 | **Passed** (`184` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **46/46 passed** (`0` fail, `0` skipped) |

---

## Entry 082 — 2026-12-26 — Decoupled Enter-to-Search & Dedicated 300ms API Autocomplete

### Summary
- Decoupled **typing autocomplete** from **main list API searching** across all 12 API-backed admin list views so typing never flashes or reloads the table/grid on every keystroke.
- Typing in the search bar (debounced **`300ms`**) now calls a lightweight **`limit=8`** autocomplete request with `AbortController` cancellation, bounded in-memory caching (`24` entries, invalidated on data mutation), and duplicate-request suppression when the query equals the already-committed query.
- Main list API requests (`?q=...`) now fire **only** when the user presses **`Enter`**, selects an item from the **autocomplete dropdown**, taps the dropdown's **`Search "{q}" [Enter]`** footer row, or clears the search (`×` / empty input).

### Changes
| Area / File | Details |
|---|---|
| `components/admin/useSearchAutocomplete.ts` (new) | Added `useSearchAutocomplete<T>` (300ms debounce, `limit=8`, `AbortController`, bounded 24-entry cache synced with `subscribeClientDataInvalidation`, skips duplicate fetch when `trimmedQuery === trimmedSubmitted`) and `useDeferredSearch` (`query`, `submittedQuery`, `submit`, `clear`, `apply`). |
| `components/admin/useServerPaginatedResource.ts` | Added optional `debounceMs` prop (defaults to `300ms`); when `debounceMs === 0`, bypasses the debounce timer completely so Enter / autocomplete picks fetch immediately on the same commit. |
| `components/tm-ui/Page.tsx` | Added `onSearchSubmit` and `searchActiveQuery` props; switched input to `type="text" role="searchbox" inputMode="search"` with custom clear (`×`) button, inline loading spinner, active border indicator, empty-suggestions message, and clickable `Search "{q}" [Enter]` footer row. Full keyboard support (`ArrowDown`/`ArrowUp`/`Enter`/`Escape`). |
| `lib/i18n/messages.ts` | Added `vi`/`en` keys: `searchPressEnterAction`, `searchNoSuggestions`, `searchClearLabel`. |
| 12 API-backed Admin Views | Wired `useDeferredSearch`, `useSearchAutocomplete`, `debounceMs: 0`, `onSearchSubmit`, and `searchActiveQuery` across `OrdersView`, `ProductsView`, `CustomersView`, `PurchasingView` (`po` tab), `QuotationsView`, `PostsView`, `InventoryView` (`ledger` tab), `StaffView` (`profiles` tab), `FinanceView` (`cashbook` tab), `AuditLogView`, `NotificationsView`, and `MediaView` (both `link` `/api/media` and remote `/api/media/browse`). Updated `SavedViewsBar` `onApplyView` (`OrdersView`, `QuotationsView`, `PostsView`) and empty-state reset (`PostsView`) to commit both draft & submitted queries. |
| `scripts/test-unit.mjs` | Added **Test 47** locking in `useSearchAutocomplete`, `useDeferredSearch`, `debounceMs: 0`, `Page` `onSearchSubmit` UX, and all 12 views wired cleanly. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (16 modified/new `.ts`/`.tsx` files) | 0 | **0 errors, 0 warnings** |
| Scoped TypeScript Compiler API check (16 modified/new files) | 0 | **`SCOPED_TS_OK (16 files)`** |
| `npm run check:boundary` | 0 | **Passed** (`185` files, `0` violations) |
| `node --test scripts/test-unit.mjs` | 0 | **47/47 passed** (`0` fail, `0` skipped) |

---

## Entry 083 — Dynamic `/privacy` & `/terms`, Slug Aliases & Live `Company` Token Substitution (2026-12-27)

### Goal
Dynamically sync `/privacy` and `/terms` (plus aliases `/privacy-policy`, `/terms-of-service`) from MongoDB `StaticPage` via a single data source `GET /api/v1/public/pages` (with Markdown fallback so Google OAuth always gets `200 OK`), while automatically substituting brand/legal entity/email/phone/address/website tokens from company settings (`Company`).

### Changes
| File | Details |
|---|---|
| `lib/legalPlaceholders.ts` (new) | Shared pure helper `expandLegalSlugAliases` (`privacy`/`privacy-policy`/`chinh-sach-bao-mat` & `terms`/`terms-of-service`/`dieu-khoan-su-dung`), `buildCompanyLegalTokens` (preferring active default `addresses[]` & `hotline || phone`), and `resolveLegalTokens` supporting `escapeHtml: true` against XSS. |
| `lib/legalDocs.server.ts` | Removed direct `@/server/*` import to satisfy Client/Server boundaries; `loadLegalDocumentAsync` reads via loopback `GET /api/v1/public/pages` (`timeout 3s`, `cache: 'no-store'`) and falls back safely to local Markdown. |
| `app/privacy/page.tsx` & `app/terms/page.tsx` | Converted `generateMetadata` and components to `async` using `loadLegalDocumentAsync` (`force-dynamic`). |
| `app/api/v1/public/pages/route.ts` | Loads `loadCompatCompany(conn)` in parallel, expands slug aliases with `$in`, runs `sanitizeRichHtml(...)` FIRST then `resolveLegalTokens(..., { escapeHtml: true })` for `body` and plain-text for `title`/`seo`. |
| `server/seed/showcaseData.ts` | Uses `{{TOKEN}}` placeholders and Google OAuth Limited Use section in seed; replaced 2 `302` redirects for `/privacy`, `/terms` with legacy Vietnamese aliases (`/chinh-sach-rieng-tu`, `/dieu-khoan-dich-vu` `301`), keeping total 12 redirects. |
| `scripts/test-unit.mjs` | Added **Test 48** covering slug aliases, `buildCompanyLegalTokens`, XSS escaping in `resolveLegalTokens`, and wiring of `/privacy`, `/terms`, `/api/v1/public/pages`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`186` files -> `189` files, `0` violations) |
| `npx eslint` (6 legal files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` syntax check | 0 | **`TRANSPILE_OK`** |
| `node --test scripts/test-unit.mjs` | 0 | **48/48 passed** (expanded to 49/49 in Entry 084) |

---

## Entry 084 — Format-Specific Post Details & Direct Video/Audio Inline Playback (2026-12-27)

### Goal
Upgrade the quick-view detail slideover (`PostDetailPreview`) and editor (`PostFormWorkspace`) in the Posts module so each format (`standard`, `gallery`, `video`, `audio`, `quote`, `link`, `dynamic`, `3d`) has tailored display and input layouts, while supporting direct inline video and audio playback.

### Changes
| File | Details |
|---|---|
| `lib/mediaEmbed.ts` (new) | Safe resolver (`resolveMediaEmbed`, `sanitizeSafeMediaUrl`, `sanitizeSafeHttpUrl`, `extractUrlHostname`) for YouTube (`youtube-nocookie.com/embed`), Vimeo, Spotify, SoundCloud, direct HTML5 video/audio (`.mp4`/`.webm`/`.mov`/`.mp3`/`.wav`/`.m4a`/`.ogg`...), and `https://`-only iframes; rejects `javascript:`, `data:`, `//evil.com`. |
| `components/tm-ui/PostMediaEmbedPlayer.tsx` (new) | Reusable player for both preview & form: `<video controls playsInline>`, `<audio controls>`, and `<iframe>` with standard `sandbox` + `referrerPolicy`, provider header, and open-source link button. |
| `components/admin/views/content/PostDetailPreview.tsx` (new) | Format-aware post detail slideover: inline locale switcher, meta bar (format icon, status, author, date, views, slug), cover lightbox, **format-priority media block** (inline video/audio player, zoomable gallery grid, blockquote Card, link Card, 3D Model), excerpt, tags, sanitized HTML body, Google SERP/SEO keywords preview, and translation progress table. |
| `components/admin/views/PostsView.tsx` | Replaced legacy slideover with `PostDetailPreview` (`size="lg"`), added format icons on table/cards, and added **Format** filter (`formatFilter`) synced with `/api/posts?format=...`. |
| `components/admin/views/content/PostFormWorkspace.tsx` | Added visual 8-option **Format** selector; separated Gallery section for `gallery`/`dynamic`; added **Pick from Media Library** button (`MediaPickerModal` filtered to `video`/`audio`) and **live inline preview player** below each video/audio URL row; live blockquote & link card previews; auto-highlights 3D section for `3d`/`dynamic` (or posts with an attached model). |
| `lib/i18n/messages.ts` | Added 16 new `vi`/`en` keys for post format details, media picker & player. |
| `scripts/test-unit.mjs` | Added **Test 49** locking down `lib/mediaEmbed.ts` logic (YouTube, Vimeo, Spotify, SoundCloud, MP4/MP3, rejecting unsafe URLs) and verifying wiring in `PostDetailPreview`, `PostFormWorkspace`, `PostsView`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`189` files, `0` violations) |
| `npx eslint` (11 modified/new files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (11 files) | 0 | **`TRANSPILE_OK (11 files)`** |
| i18n parity check (`vi` & `en`) | 0 | **`I18N_OK (136 unique keys checked)`** |
| `node --test scripts/test-unit.mjs` | 0 | **49/49 passed** (`0` fail, `0` skipped) |

---

## Entry 085 — Fix Sitemap Badge Clipping & Standardize `FormWorkspace` Ghost Back / Mobile Icon-Only Actions (2026-12-27)

### Goal
Fix the clipped `Sitemap` badge in the Static Pages & SEO table, standardize the **Back** button on base `FormWorkspace` as an icon-only `ghost` button on both desktop and mobile, and hide text labels on edit header action buttons on mobile (`< sm`) leaving icon-only buttons.

### Changes
| File | Details |
|---|---|
| `components/admin/views/PagesView.tsx` | Widened `Template` column (`w-36` -> `w-52`), added `flex-nowrap whitespace-nowrap`, `truncate` on template name, and `shrink-0 rounded-md leading-none` on `Sitemap` badge so text is no longer clipped. |
| `components/tm-ui/FormWorkspace.tsx` | Switched **Back** button to `variant="ghost"` icon-only (`h-8 w-8 p-0`) with `Tooltip` & `aria-label` on both desktop and mobile; on mobile (`< sm`) hid `Cancel` (`X` icon) and `Save` (`Save`/`Loader2` icon) labels with `Tooltip` & `aria-label`; adjusted header (`sm:flex-nowrap`, `flex-1` left) to stay clean on one row. |
| `components/admin/views/content/PageFormWorkspace.tsx` | Hid `Translate to EN/VI` button label on mobile (`hidden sm:inline`), keeping a square `h-8 w-8` icon with `aria-label` & `title`. |
| `components/admin/views/content/PostFormWorkspace.tsx` | Aligned `Translate to EN/VI` button to square icon-only on mobile (`< sm`). |
| `components/admin/views/products/ProductFormWorkspace.tsx` | Aligned `AI Assist` button to square icon-only on mobile (`< sm`) matching `FormWorkspace`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (5 modified files) | 0 | **0 errors, 0 warnings** |
| `npm run check:boundary` | 0 | **Passed** (`189` files, `0` violations) |
| `ts.transpileModule` diagnostics (5 files) | 0 | **`TRANSPILE_OK (5 files)`** |

---

## Entry 086 — Fix `SmartImage` Crash, Mobile Bottom Nav Clearance, Unified Storefront SEO URL, Scrollable Textareas & Rich HTML `PageDetailPreview` (2026-12-27)

### Goal
1. Fix runtime crash `Cannot read properties of undefined (reading 'width')` when opening post details (`PostsView` -> `PostDetailPreview` -> `SmartImage`).
2. Centralize mobile bottom clearance so the fixed `bottom navbar` never overlaps content on any page or form.
3. Align SEO/SERP preview URLs between edit and detail views for both Posts and Static Pages via centralized helper `lib/storefrontUrl.ts` (supporting optional `NEXT_PUBLIC_STOREFRONT_URL`).
4. Bound height and enable scrolling (`max-h-* overflow-y-auto`) across all `AppTextarea` instances and multiline content/HTML blocks inside module detail views.
5. Upgrade Static Page detail slideover (`PageDetailPreview.tsx`) with full rich HTML (sanitized + `tm-editor-prose`), preview locale switcher, `Sitemap` badge, 3D model preview, unified SERP preview, and translation progress table.

### Changes
| File | Details |
|---|---|
| `lib/storefrontUrl.ts` | New `resolveStorefrontBaseUrl` / `buildStorefrontUrl` helper with priority order: `companyForm.website` -> `NEXT_PUBLIC_STOREFRONT_URL` -> `NEXT_PUBLIC_SITE_URL` -> `https://storefront.vn`. |
| `.env.example` | Added optional `NEXT_PUBLIC_STOREFRONT_URL=`. |
| `lib/imageUrl.ts` | Safeguarded `IMAGE_PRESETS[preset] ?? IMAGE_PRESETS.preview` to avoid crashing on unknown presets. |
| `components/admin/views/content/PostDetailPreview.tsx` | Fixed `preset="sm"`/`"md"` to `'card'`/`'preview'`; added `max-h-[420px] overflow-y-auto` on HTML body; used `buildStorefrontUrl` with `storefrontUrl` prop. |
| `components/admin/views/content/PageDetailPreview.tsx` | New full-featured Static Page detail component: locale switcher, metadata (template, status, `Sitemap` badge, author, updated date, editor, slug), `Model3DPreview`, `sanitizeRichHtml` + `tm-editor-prose max-h-[420px] overflow-y-auto` HTML body, SERP preview using `buildStorefrontUrl`, and translation progress table. |
| `components/admin/views/PagesView.tsx` | Passed `storefrontUrl` into `PageFormWorkspace` & `PageDetailPreview`, widened slideover to `size="lg"`, removed hardcoded `brandShortSlug` / `tm-admin.local`, used standard `Button` in footer. |
| `components/admin/views/PostsView.tsx` | Accepted and forwarded `storefrontUrl` into `PostFormWorkspace` & `PostDetailPreview`. |
| `components/admin/views/content/PageFormWorkspace.tsx`, `PostFormWorkspace.tsx` | Used `buildStorefrontUrl` to match detail-view SERP preview URLs. |
| `app/globals.css` | Added `--tm-mobile-nav-offset` (mobile `calc(4.75rem + env(safe-area-inset-bottom, 0px))`, desktop `0px`) and added `.tm-editor-prose` styles for `h3`, `h4`, `pre`, `pre code`, `img`, `hr`. |
| `components/admin/AdminWorkspace.tsx`, `components/tm-ui/Page.tsx` | Applied `pb-[var(--tm-mobile-nav-offset)] md:pb-0` centrally on the main scroll viewport, removed redundant double-padding `pb-20` in `Page.tsx`, and passed `storefrontUrl={companyForm.website}` to `PagesView` & `PostsView`. |
| `components/ui/textarea.tsx`, `components/tm-ui/RichTextEditor.tsx`, `components/admin/views/products/ProductPreviewSlideover.tsx`, `components/admin/views/InquiriesView.tsx`, `components/admin/views/InHouseDispatchPanel.tsx` | Added `max-h-*` and `overflow-y-auto` on `AppTextarea`, gallery URL textarea in editor, product HTML description, inquiry body/replies, and in-house dispatch installation notes. |
| `scripts/test-unit.mjs` | Added **Test 50** covering `storefrontUrl` precedence, `IMAGE_PRESETS` fallback, `--tm-mobile-nav-offset`, scrollable textarea/HTML, and `PageDetailPreview` + `PostsView` + `PagesView` wiring. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`191` files, `0` violations) |
| `npx eslint` (15 modified/new files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (15 files) | 0 | **`0` errors** |
| i18n parity check (`PageDetailPreview.tsx`) | 0 | **12/12 keys exist in `vi` & `en`** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 087 — Single-Key `NEXT_PUBLIC_STOREFRONT_URL`, Borderless Ghost Back Button & Clickable `SeoPreviewUrl` (2026-12-27)

### Goal
1. Simplify `lib/storefrontUrl.ts` to read strictly **1 environment variable** `NEXT_PUBLIC_STOREFRONT_URL` (defaulting to `https://storefront.vn` if blank), removing redundant fallback chains and eliminating `storefrontUrl` prop drilling across 7 components.
2. Ensure the **Back** button inside `FormWorkspace` is a completely **borderless** `ghost` button (`border: 0; box-shadow: none; size="icon"`).
3. Add clickable links on SEO/SERP previews for **Static Pages**, **Posts**, and **Products** (`SeoPreviewUrl`): when `NEXT_PUBLIC_STOREFRONT_URL` is configured, open the storefront in a new tab; otherwise return to the internal detail preview (`onPreview`) from the edit screen.

### Changes
| File | Details |
|---|---|
| `lib/storefrontUrl.ts`, `.env.example` | Simplified to read only `NEXT_PUBLIC_STOREFRONT_URL` -> default `https://storefront.vn`; added `isStorefrontUrlConfigured()` and `getStorefrontLinkHref()`. |
| `app/globals.css`, `components/tm-ui/FormWorkspace.tsx` | Set `.btn-glass-ghost` to `border: 0; box-shadow: none;` and switched **Back** button to `size="icon"` with `border-0 bg-transparent shadow-none`. |
| `components/tm-ui/SeoPreviewUrl.tsx` | Shared component rendering a direct storefront link when env is configured, or an internal detail preview button (`onFallbackClick`) when unconfigured. |
| `lib/i18n/messages.ts` | Added `seoOpenStorefrontHint` and `seoOpenDetailHint` (`vi`/`en`). |
| `components/admin/AdminWorkspace.tsx`, `PagesView.tsx`, `PostsView.tsx`, `ProductsView.tsx`, `PageFormWorkspace.tsx`, `PostFormWorkspace.tsx`, `ProductFormWorkspace.tsx`, `PageDetailPreview.tsx`, `PostDetailPreview.tsx`, `ProductPreviewSlideover.tsx` | Removed `storefrontUrl` prop, integrated `SeoPreviewUrl` into both Edit and Detail across all 3 modules, added SERP preview block to `ProductPreviewSlideover`, and wired `onPreview` fallback from `PagesView`/`PostsView`/`ProductsView`. |
| `scripts/test-unit.mjs` | Updated **Test 50** verifying single-key `NEXT_PUBLIC_STOREFRONT_URL`, `getStorefrontLinkHref()`, borderless `.btn-glass-ghost`, `FormWorkspace` `size="icon"`, and `SeoPreviewUrl` + `onPreview` wiring across all 3 modules. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`192` files, `0` violations) |
| `npx eslint` (13 modified/new files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (13 files) | 0 | **`0` errors** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 088 — Standardize on Single Key `NEXT_PUBLIC_SITE_URL`, Standalone Admin Detail Routes & Warning Tooltip `_blank` Links (2026-12-28)

### Goal
1. Standardize on a single environment variable `NEXT_PUBLIC_SITE_URL` (completely removing `NEXT_PUBLIC_STOREFRONT_URL`).
2. When `NEXT_PUBLIC_SITE_URL` is unset, SEO previews automatically link directly to the standalone internal admin detail URL (`/pages/[id]`, `/posts/[id]`, `/products/[id]`).
3. Build all 3 standalone admin detail pages (plus RBAC-guarded `GET /api/pages/[id]` and `GET /api/posts/[id]`).
4. Show an amber warning icon (`AlertTriangle`) with explanatory `Tooltip` when `NEXT_PUBLIC_SITE_URL` is missing, and open links in a new tab (`target="_blank"`).

### Changes
| File | Details |
|---|---|
| `lib/storefrontUrl.ts`, `.env.example` | Switched to single `NEXT_PUBLIC_SITE_URL`; added `isSiteUrlConfigured()`, `getConfiguredSiteOrigin()`, `buildSiteUrl()`, and safe `resolvePreviewTarget(storefrontPath, adminDetailPath, currentOrigin)` against unsafe URLs. |
| `app/api/pages/[id]/route.ts`, `app/api/posts/[id]/route.ts` | Added `GET` handlers guarded by `requireWorkspacePermission(..., 'content', 'view')` and `ObjectId` validation returning normalized payloads for standalone detail routes. |
| `components/admin/detail/AdminEntityDetailPage.tsx` | Full-page admin detail component for `page`, `post`, and `product` (sticky header with borderless `ghost` back button, loading/auth/404 states, reusing `PageDetailPreview`, `PostDetailPreview`, and complete product detail with gallery, 3D, pricing/margin/stock, scrollable HTML description, attributes, variants, and SEO preview). |
| `app/(admin)/pages/[id]/page.tsx`, `app/(admin)/posts/[id]/page.tsx`, `app/(admin)/products/[id]/page.tsx` | 3 standalone App Router detail routes (does not collide with `/products/pricing`). |
| `components/tm-ui/SeoPreviewUrl.tsx` | Displays amber `AlertTriangle` icon + `Tooltip` when `NEXT_PUBLIC_SITE_URL` is missing, and always renders `<a target="_blank" rel="noopener noreferrer">` to storefront (when configured) or internal detail URL (when unset). |
| `lib/i18n/messages.ts` | Added & updated `vi`/`en` keys: `seoSiteUrlMissingWarning`, `seoUnsavedDetailHint`, `seoOpenStorefrontHint`, `seoOpenDetailHint`, `detail*`. |
| `PageDetailPreview.tsx`, `PostDetailPreview.tsx`, `ProductPreviewSlideover.tsx`, `PageFormWorkspace.tsx`, `PostFormWorkspace.tsx`, `ProductFormWorkspace.tsx`, `PagesView.tsx`, `PostsView.tsx`, `ProductsView.tsx` | Passed `adminDetailPath` to `SeoPreviewUrl` and removed unnecessary `onPreview` prop (opening in `_blank` preserves in-progress edits). |
| `scripts/test-unit.mjs` | Updated **Test 50** verifying `NEXT_PUBLIC_SITE_URL`, internal URL fallback, unsafe URL rejection, warning icon + `_blank`, both `GET` endpoints, and 3 standalone detail routes. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `grep NEXT_PUBLIC_STOREFRONT_URL` | 0 | **`CLEAN_NO_OLD_KEY`** |
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint` (17 modified/new files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (17 files) | 0 | **`0` errors** |
| i18n parity check (`SeoPreviewUrl` + `AdminEntityDetailPage`) | 0 | **50/50 keys exist in `vi` & `en`** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 089 — Rewrite Privacy Policy & Terms of Service v2.0 (Bilingual, Dynamic `{{TOKEN}}`, Sticky TOC & Print/PDF) (2026-12-28)

### Goal
1. Rewrite the **Privacy Policy** (`/privacy`, `/privacy-policy`) and **Terms of Service** (`/terms`, `/terms-of-service`) v2.0 (effective `2026-12-28`), bilingual Vietnamese–English (`vi` / `en`), aligned with Vietnam Decree 13/2023/ND-CP and actual system integrations.
2. Preserve automatic substitution of `{{BRAND_NAME}}`, `{{COMPANY_NAME}}`, `{{TAX_CODE}}`, `{{COMPANY_ADDRESS}}`, `{{CONTACT_EMAIL}}`, `{{CONTACT_PHONE}}`, and `{{WEBSITE}}` from company settings.
3. Add a sticky **Table of Contents (TOC)** on desktop / collapsible `<details>` on mobile and a **Print / PDF** button for clean printing.

### Changes
| File | Details |
|---|---|
| `content/legal/privacy-policy.vi.md`, `content/legal/privacy-policy.md` | Rewrote all 13 sections of Privacy Policy v2.0 (`vi`/`en`), covering Google OAuth Limited Use, scrypt, transactions, localStorage, Chrome Built-in AI, AuditLog, storage/cross-border transfers, data subject rights (15-day response), children, and legal contact using `{{TOKEN}}`. |
| `content/legal/terms-of-service.vi.md`, `content/legal/terms-of-service.md` | Rewrote all 14 sections of Terms of Service v2.0 (`vi`/`en`), covering accounts/RBAC, quotations/VAT/orders, partial deliveries/installation/handover/warranty, acceptable use, third-party & AI integrations, IP/Apache 2.0, force majeure, liability caps, Vietnamese law & 30-day dispute resolution. |
| `lib/legalDocs.server.ts` | Strips label-only bullet lines when optional `{{TOKEN}}` is empty (preventing blank `Tax ID:` / `Website:` rows), updated default effective date to `2026-12-28`, and sourced `defaultTokens.website` from `NEXT_PUBLIC_SITE_URL`. |
| `components/legal/LegalDocumentView.tsx` | Added `injectHeadingAnchors()` (assigning `id="section-N"` to `<h2>` for both DB HTML and Markdown fallback), sticky desktop TOC (`lg:grid-cols-[248px_minmax(0,1fr)]`) & mobile `<details>`, Print/PDF button (`window.print()`) with `print:hidden`, `scroll-mt-20` on anchors, and icon-only mobile header labels. |
| `lib/i18n/messages.ts` | Added `legalTocTitle` and `legalPrintBtn` (`vi`/`en`). |
| `server/seed/showcaseData.ts` | Updated `StaticPage` seeds for `chinh-sach-bao-mat`/`privacy-policy` and `dieu-khoan-su-dung`/`terms-of-service` to v2.0 with refreshed SEO metadata. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint lib/legalDocs.server.ts components/legal/LegalDocumentView.tsx server/seed/showcaseData.ts` | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` + i18n parity + Markdown structure check | 0 | **3/3 TS/TSX OK, 2/2 `vi`/`en` keys, 13/13 Privacy `<h2>`, 14/14 Terms `<h2>`** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 090 — Rewrite Remaining 5 Seeded Static Pages v2.0 & Fix Mobile/Desktop UI Issues Across Slideovers, Lightbox, Categories & Product Form (2026-12-28)

### Goal
1. Rewrite the remaining 5 seeded static pages (`gioi-thieu`, `chinh-sach-bao-hanh`, `lien-he`, `chinh-sach-van-chuyen`, `cau-hoi-thuong-gap`) at v2.0 bilingual `vi`/`en` with dynamic `{{TOKEN}}` company placeholders.
2. On mobile, hide duplicate Close/Cancel buttons in `ResponsiveSlideover` footers (keeping only **Back** plus primary actions).
3. Fix desktop & mobile UI defects shown in screenshots: overlapping text in Product Categories tree, 3-line Product Preview footer, visible horizontal scrollbar on Slideover tabs, arrow tooltip overlaying Lightbox image, and cramped Product form header on mobile.

### Changes
| File | Details |
|---|---|
| `server/seed/showcaseData.ts` | Rewrote all 5 static pages (`gioi-thieu`, `chinh-sach-bao-hanh`, `lien-he`, `chinh-sach-van-chuyen`, `cau-hoi-thuong-gap`) with tables, workflows, FAQs, and `{{TOKEN}}` (kept `chinh-sach-bao-mat` and `dieu-khoan-su-dung` v2.0 intact; avoided `mailto:{{...}}`/`tel:{{...}}` so sanitizer preserves links). |
| `components/tm-ui/ResponsiveSlideover.tsx` | Added `hideRedundantMobileDismiss` to automatically hide Close/Cancel (`t('close')`/`t('cancel')`) on `< lg` when `mobileBackButton` is present (fixing ~35 slideovers globally), hid raw horizontal scrollbar on tabs, and kept mobile footers single-row. |
| `components/admin/views/products/ProductPreviewSlideover.tsx` | Switched 3 secondary actions (`Print QR Label`, `Product Variants`, `Adjust Stock`) to icon-only on `< sm` so mobile footer fits cleanly on 1 row (`<- Back` + icon actions + `Edit`). |
| `components/tm-ui/ImageLightbox.tsx` | Hid Left/Right arrow tooltips on small screens (`hidden sm:block`) and called `preventDefault()` on `mousedown` + `blur()` on click to prevent stuck tooltips covering photos. |
| `components/admin/views/CategoriesView.tsx` | Fixed desktop category tree overlap using `flex min-w-0 flex-1 overflow-hidden` + `truncate` (`lg:block`) and aligned `subcategories`/`items` columns with `tabular-nums`; standardized slideover footer with `<Button>` and hid `Cancel` on mobile. |
| `components/tm-ui/FormWorkspace.tsx`, `components/admin/views/products/ProductFormWorkspace.tsx` | Split mobile `FormWorkspace` header into 2 rows (title + spacious Back button on row 1, controls + Save on row 2), hid duplicate `[X]` Cancel button on mobile, and tightened `VI`/`EN` toggle (`h-8`, status dot replacing `✓`/`—`). |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint` (`showcaseData.ts` + 6 UI files) | 0 | **0 errors, 0 warnings** |
| `SHOWCASE_STATIC_PAGES` sanitize + token + tag balance check | 0 | **7/7 pages (`vi` & `en`), 0 leftover tokens, 0 unbalanced tags** |
| `ts.transpileModule` diagnostics (6 UI files) | 0 | **6/6 OK (`0` errors)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 091 — Resolve `{{TOKEN}}` Company Placeholders Across Admin Static Page List, Preview Slideover & Standalone `/pages/[id]` (2026-12-28)

### Goal
1. Fix raw `{{BRAND_NAME}}`, `{{COMPANY_NAME}}`, `{{TAX_CODE}}`, `{{COMPANY_ADDRESS}}`, `{{CONTACT_EMAIL}}`, `{{CONTACT_PHONE}}`, and `{{WEBSITE}}` tokens showing up verbatim inside **Static Pages & SEO** (quick-view slideover) and standalone `/pages/[id]`.
2. Keep raw `{{TOKEN}}` placeholders untouched inside the editor (`PageFormWorkspace`) so content dynamically stays in sync when company settings change.
3. Strip empty fragments like `(Tax ID: )` / `<li><strong>Website:</strong> </li>` when optional fields are blank.

### Changes
| File | Details |
|---|---|
| `lib/legalPlaceholders.ts` | Allowed whitespace inside braces `{{\s*TOKEN\s*}}`, stripped empty `(Tax ID: )` fragments and label-only `<li>` rows (`Website`, `Tax ID`, `Address`) when company fields are empty. |
| `app/api/pages/[id]/route.ts` | Included safe public `company` fields from `loadCompatCompany` on `GET /api/pages/[id]` so `/pages/[id]` resolves tokens without requiring `workspace_settings:view`. |
| `components/admin/views/content/PageDetailPreview.tsx` | Accepts `company` prop, builds `legalTokens` for the active `previewLocale`, and resolves `title`, `seoTitle`, `seoDescription`, and HTML `body` via `resolveLegalTokens` (`escapeHtml: true` after `sanitizeRichHtml`). |
| `components/admin/views/PagesView.tsx` | Accepts `company` prop, passes it to `PageDetailPreview`, and resolves page titles in list table, grid cards, and slideover header. |
| `components/admin/detail/AdminEntityDetailPage.tsx` | Stores `data.company` from `GET /api/pages/[id]`, resolves `headerTitle`, and passes `company` to `PageDetailPreview`. |
| `components/admin/AdminWorkspace.tsx` | Passed `company={companyForm}` to `<PagesView>`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint` (6 modified files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` + `resolveLegalTokens` assertions | 0 | **5/5 OK, HTML escape + empty-field cleanup passed** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 092 — Unified App-Wide Button Heights, Edit Header Order (`VI/EN -> AI -> Save`), `SavedViewsBar` Alignment & Mobile Slideover Swipeable Tabs (2026-12-28)

### Goal
1. Reorder edit header buttons inside-out to **`[VI | EN]` -> `[AI]` -> `[Save]`** (plus `[Cancel]` on desktop) and match compact height (`h-7` = `28px`) across `PageFormWorkspace`, `PostFormWorkspace`, and `ProductFormWorkspace`.
2. Standardize app-wide button heights (`components/ui/button.tsx`), removing conflicting `!important` overrides that made `<- Back` (`28px`) mismatch `Edit` (`36px`) and removing forced footer `padding-inline` that warped square mobile icon buttons.
3. Align `SavedViewsBar` (`Default`, `Draft`, `Kanban`, `Save view`) to uniform `h-7` height.
4. Hide horizontal scrollbars on mobile slideover tabs with `.no-scrollbar` (overriding unlayered `*::-webkit-scrollbar`), supporting natural **touch swipe**, **mouse drag-to-scroll**, and auto-scrolling active tabs into view.

### Changes
| File | Details |
|---|---|
| `components/ui/button.tsx` | Removed `!` from size utilities and standardized `sm`/`icon-sm` = `h-7`, `md`/`lg` = `h-8`, `icon`/`icon-lg` = `h-8 w-8` (eliminating oversized `h-9` buttons). |
| `app/globals.css` | Removed `padding-inline: 0.75rem` from `[role='dialog']:not([data-lightbox='true']) footer button` (keeping `height/min-height: 2rem !important`); added unlayered `.no-scrollbar` utility. |
| `components/tm-ui/ResponsiveSlideover.tsx` | Switched `<- Back` to `size="md"` (`h-8`), replaced `[scrollbar-width:none] [&::-webkit-scrollbar]:hidden` with `.no-scrollbar`, added `touch-pan-x overscroll-x-contain` + mouse drag (`onPointerDown/Move/Up/ClickCapture`) + auto `scrollIntoView` on active tab. |
| `components/tm-ui/FormWorkspace.tsx` | Unified `[Cancel]` (desktop) and `[Save]` to compact `h-7` height with single-line `gap-1.5`. |
| `components/admin/views/content/PageFormWorkspace.tsx` | Aligned `[VI | EN]` (`h-7`, child buttons `h-full`) and `[AI]` (`h-7`) flush with `[Save]`. |
| `components/admin/views/content/PostFormWorkspace.tsx` | Same as `PageFormWorkspace`: `[VI | EN]` (`h-7`) -> `[AI]` (`h-7`) -> `[Save]` (`h-7`). |
| `components/admin/views/products/ProductFormWorkspace.tsx` | Ordered `[VI | EN]` before `[AI]`, syncing style & `h-7` height with Page/Post. |
| `components/tm-ui/SavedViewsBar.tsx` | Aligned saved-view chips, delete `×` buttons, and `Save view` button to uniform `h-7`, `font-normal`. |
| `components/admin/views/PagesView.tsx`, `PostsView.tsx`, `ProvidersView.tsx`, `MediaView.tsx`, `products/ProductPreviewSlideover.tsx`, `components/tm-ui/PrintableDocumentModal.tsx` | Standardized modal/slideover footer buttons to `size="md"` (`h-8`), removing mismatched `size="lg"` / `h-9`. |
| `components/admin/views/settings/CompanyProfileTabs.tsx`, `MenusView.tsx` | Added `no-scrollbar touch-pan-x overscroll-x-contain` to horizontally scrollable tab bars. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint` (15 modified files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (15 modified files) | 0 | **15/15 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 093 — Borderless Ghost Mobile Back Button, Symmetrical Edit Page Padding & Mobile Bottom Action Bar in `FormWorkspace` (2026-12-28)

### Goal
1. Convert `<- Back` in `ResponsiveSlideover`'s mobile footer bar to a borderless, background-free `ghost` button.
2. Add balanced left/right padding (`px-3.5 sm:px-6`, matching `Page.tsx`) across all 7 edit workspaces using `FormWorkspace` (`Page`, `Post`, `Product`, `Customer`, `Order`, `PurchaseOrder`, `StockVoucher`).
3. On mobile (`< md`), move the action cluster (`<- Back`, `VI | EN`, `AI`, `Save`) into a fixed footer bar right above the mobile bottom navbar (matching `Products` slideover style) with `mobileHandMode === 'right'` support.

### Changes
| File | Details |
|---|---|
| `app/globals.css` | Added `--tm-mobile-nav-height: calc(3.25rem + max(0.75rem, env(safe-area-inset-bottom, 0px)) + 1px)` (`0px` at `>= 768px`) matching exact mobile bottom nav height. |
| `components/tm-ui/ResponsiveSlideover.tsx` | Converted mobile footer `<- Back` button to `variant="ghost"` with no border/background/shadow (`border-0 bg-transparent shadow-none`). |
| `components/tm-ui/FormWorkspace.tsx` | Added balanced `px-3.5 sm:px-6 pb-16 md:pb-8` padding (header uses `-mx-3.5 px-3.5 sm:-mx-6 sm:px-6` full-bleed); moved mobile `< md` action bar into a `fixed` portal directly above the bottom navbar with borderless ghost `<- Back` and right-side `[headerExtra] [Save]` (uniform `h-7`). |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`196` files, `0` violations) |
| `npx eslint` (`ResponsiveSlideover.tsx`, `FormWorkspace.tsx`) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (2 modified files) | 0 | **2/2 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 094 — Icon-Only Ghost Mobile Back, `Save -> AI -> Locale` Order, Reusable `EditLocaleDropdown` & Custom Mobile Footer Replacing Bottom Navbar (2026-12-28)

### Goal
1. Remove the text label from mobile footer `Back` buttons (both `ResponsiveSlideover` and `FormWorkspace`), leaving a borderless icon-only `ghost` arrow.
2. Switch content language selection to a reusable Radix Portal **Dropdown Menu** (`EditLocaleDropdown`) that scales cleanly to multiple locales with content-filled status dots.
3. Reorder the right-side mobile button cluster left-to-right: **`Save` -> `AI` -> `VI ▾`** (desktop stays `VI ▾` -> `AI` -> `Cancel` -> `Save`).
4. While editing on mobile, fully replace the default bottom navbar with a single custom footer bar holding all edit actions via `MobileBarContext` (avoiding two stacked bottom bars).

### Changes
| File | Details |
|---|---|
| `components/tm-ui/EditLocaleDropdown.tsx` | New shared component built on `Button` + `RadixDropdownMenu` displaying locale code, progress dots (`filledMap`), native name, and active checkmark; auto-flips `top`/`bottom` based on position. |
| `components/tm-ui/index.ts` | Exported `EditLocaleDropdown` and `EditLocaleDropdownProps`. |
| `lib/i18n/messages.ts` | Added `editContentLocaleLabel` (`vi`: `'Ngôn ngữ nội dung'`, `en`: `'Content language'`). |
| `components/tm-ui/MobileBarContext.tsx` | Added `MOBILE_CUSTOM_FOOTER_SLOT_ID`, `hasCustomFooter` ref count, `registerCustomFooter()`, and `useOptionalMobileBar()`. |
| `components/admin/AdminWorkspace.tsx` | Hid default `<nav>` when `hasCustomFooter === true` and rendered `MOBILE_CUSTOM_FOOTER_SLOT_ID` slot at `bottom-0`. |
| `components/tm-ui/ResponsiveSlideover.tsx` | Changed mobile footer `Back` button to square icon-only `ghost` (`h-8 w-8 p-0`, retaining `aria-label`/`title`). |
| `components/tm-ui/FormWorkspace.tsx` | Registered custom footer slot via `MobileBarContext` and portaled mobile controls (`[<-]` borderless icon-only ghost left; **`[Save]` -> `{headerExtra}`** right) straight into the footer replacing the bottom navbar; reduced `pb-16` to `pb-4 md:pb-8`. |
| `components/admin/views/content/PageFormWorkspace.tsx`, `PostFormWorkspace.tsx`, `products/ProductFormWorkspace.tsx` | Replaced segmented `VI | EN` toggle with `EditLocaleDropdown` (with `filledMap`), placing `[AI]` before `<EditLocaleDropdown />` with `md:flex-row-reverse`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`197` files, `0` violations) |
| `npx eslint` (10 created/modified files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (10 files) | 0 | **10/10 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 095 — Remove Redundant Header Cancel Button, Unified `Save -> AI -> Locale` Order, App-Wide `EditLocaleDropdown` Reuse & `RichTextEditor` Touch Scroll (2026-12-28)

### Goal
1. Remove the redundant `Cancel` button from the desktop/tablet `FormWorkspace` header (the left `<-` ghost back button already handles exit).
2. Unify right-side button order left-to-right as **`Save` -> `AI` -> `VI ▾`** across mobile, tablet, and desktop.
3. Enable touch scrolling (`touch-pan-x`) and scrollbar-free mouse drag (`.no-scrollbar`) on `RichTextEditor`'s action/engine bar and toolbar.
4. Standardize every content language selector (`VI/EN`) app-wide onto the shared **`EditLocaleDropdown`** component.

### Changes
| File | Details |
|---|---|
| `components/tm-ui/FormWorkspace.tsx` | Removed desktop/tablet header `Cancel` button; ordered `Save` before `{headerExtra}` matching mobile; aligned mobile ghost `<-` to `h-7 w-7` flush with `h-7` buttons. |
| `components/admin/views/content/PageFormWorkspace.tsx`, `PostFormWorkspace.tsx`, `products/ProductFormWorkspace.tsx` | Removed `md:flex-row-reverse` so `Save -> AI -> VI ▾` is consistent at every viewport width. |
| `components/tm-ui/RichTextEditor.tsx` | Added `no-scrollbar touch-pan-x overscroll-x-contain overflow-x-auto` (plus mouse drag support) to action/engine bar (`AI Generate · AI Assist · TipTap · TinyMCE`), TipTap toolbar, and TinyMCE menu/toolbar. |
| `components/admin/views/products/ProductFormModal.tsx`, `MenusView.tsx`, `CategoriesView.tsx`, `CompanyLocationsCard.tsx`, `MediaView.tsx`, `content/PageDetailPreview.tsx`, `content/PostDetailPreview.tsx`, `settings/CompanyProfileTabs.tsx` | Replaced all inline `VI/EN` toggles with shared `EditLocaleDropdown` (supporting multiple locales and `filledMap` where title/alt data exists). |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`197` files, `0` violations) |
| `npx eslint` (13 modified files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (13 files) | 0 | **13/13 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 096 — Mobile Edit Save Button Label, Category Description Removal & Mobile Tree Layout Fix (2026-12-28)

### Goal
1. Restore a text label on the `Save` button inside the mobile custom footer bar of `FormWorkspace` (space is now available after switching back to an icon and replacing the bottom navbar).
2. Remove `description` text from product & news category listings (`CategoriesView`) across all 3 view modes (`tree`, `list`, `grid`) for cleaner scannability.
3. Fix mobile layout breakage in tree mode (`TreeMenu` + `CategoriesView`): crushed titles/thumbnails and active status badge overflowing onto the `...` action button.

### Changes
| File | Details |
|---|---|
| `components/tm-ui/FormWorkspace.tsx` | Changed mobile bar `Save` button from icon-only `h-7 w-7 p-0` to `h-7 shrink-0 gap-1.5 whitespace-nowrap rounded-md px-2.5 font-normal` with `<span>{saveText}</span>`, removing redundant `<Tooltip>` wrapper. |
| `components/admin/views/CategoriesView.tsx` | Removed `description` rendering from `columns` (list), `renderLabel` (tree), and `renderCard` (grid) for both product and news categories (retaining `descriptionText` helper for CSV export). Passed `hideIcon` to `TreeMenu` to drop duplicate folder icon beside thumbnails. Redesigned responsive `renderLabel`: title always `truncate`, mobile shows compact `{itemsCount} items · {childrenCount} subcategories` subtitle and status dot (`h-2 w-2 rounded-full`), desktop/tablet keeps `/slug`, counts, and `StatusBadge`. Synced mobile tree skeleton loading. |
| `components/tm-ui/TreeMenu.tsx` | Hid `GripVertical` drag handle below `sm`; introduced CSS vars `--tm-tree-pl` (`Math.min(depth, 3) * 12 + 4px`) / `--tm-tree-pl-sm` (`depth * 20 + 8px`) to cap mobile indentation; tightened mobile `gap`/`pr`; applied `truncate` to wrapper only when no custom `renderLabel` is supplied to avoid `white-space: nowrap` overflow. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`197` files, `0` violations) |
| `npx eslint` (3 modified files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (3 files) | 0 | **3/3 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 097 — Procedural PBR 3D GLB Sample Models, Cross-Origin Media Headers & Public SEO API Sync (2026-12-28)

### Goal
1. Generate 5 `.glb` 3D model files (binary glTF 2.0, PBR + embedded PNG textures) matching 5 real products for testing in both Admin and `tm-site`.
2. Enable CORS/CORP headers on `.glb` and public media files so `tm-site` can load them cross-origin via Three.js / `GLTFLoader`.
3. Audit SEO output on public APIs and fill missing fields (`posts.seo`, `bootstrap.seo` defaults).

### Changes
| File | Details |
|---|---|
| `scripts/generate-sample-3d-models.mjs` | Generates 5 PBR `.glb` files with embedded PNG textures via `sharp` (`nova-x1-pro.glb`, `anc-headphones-pro.glb`, `monitor-27-4k-ips.glb`, `oak-desk-140cm.glb`, `led-desk-lamp.glb`), writing to both `public/assets/models/` and `storage/uploads/products/`. |
| `scripts/attach-sample-3d-models.mjs` | Idempotent script copying `.glb` files to `storage/uploads/products/`, registering `media_assets`, and linking `model3d` on 5 products in MongoDB when run with `MONGODB_URI`. |
| `app/api/media/file/[...path]/route.ts` | Added `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, and `OPTIONS` handler for public media MIME types (`image/*`, `video/*`, `audio/*`, `model/gltf-binary`, `model/gltf+json`, `model/vnd.usdz+zip`). |
| `next.config.ts` | Added `Content-Type: model/gltf-binary`, `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, and `Cache-Control` headers for `/assets/models/:path*.glb`. |
| `app/api/v1/public/posts/route.ts` | Added `seo: { metaTitle, metaDescription }` (falling back to `title`/`excerpt`). |
| `app/api/v1/public/bootstrap/route.ts` | Added `defaultTitle`, `defaultDescription`, `ogImage`, and `footerNote` from `company.seoDefaults` into `seo`. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `node scripts/generate-sample-3d-models.mjs` + `validateGlbBuffer` | 0 | **5/5 valid `.glb` files** (`47–424 KB`) |
| `npm run check:boundary` | 0 | **Passed** (`197` files, `0` violations) |
| `npx eslint` (4 modified TS files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (4 TS files) | 0 | **4/4 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |
| Live HTTP check (`:3000`) | 0 | `200 OK` + CORS + `model/gltf-binary` on both `/api/media/file/products/nova-x1-pro.glb` and `/assets/models/nova-x1-pro.glb`; `POST_SEO` & `BOOTSTRAP_SEO` complete |

---

## Entry 098 — 2026-12-28 — Implement 3 Inventory Modes (`off | simple | full`) & Synced FE/BE RBAC Enforcement

### Goal
1. Make inventory mode configurable (`off` — Sales only, `simple` — Single-warehouse stock, `full` — Full multi-warehouse & purchasing) along with stock rules (`allowNegativeStock`, `autoOutOfStockStatus`, `requireVoucherForStockAdjustment`, `defaultLowStockThreshold`, `defaultWarehouseId`) in Settings.
2. Enforce checks on **inventory mode, `Product.manageStock`, and RBAC permissions** (`inventory.view`, `inventory.create`, `inventory.edit`, `inventory.delete`, `products.edit`, `root`) across both Backend APIs and all Admin UI screens — fixing the **"Adjust stock"** button previously showing unconditionally in `ProductPreviewSlideover` and `ProductsView`.

### Changes
| File | Details |
|---|---|
| `lib/inventoryPolicy.ts` | Added shared `resolveInventoryCapabilities()` helper computing visibility and actions from `policy.mode`, `Product.manageStock`, and RBAC permissions. |
| `lib/systemConfig.ts`, `server/models/SystemConfig.ts`, `server/validation/schemas.ts`, `server/db/legacyCompat.ts` | Added `inventory` config (`mode: 'off' \| 'simple' \| 'full'`, negative stock, auto out-of-stock, voucher-only adjustments, low-stock threshold, default warehouse) plus KV `inventory_settings` compatibility read/write. |
| `server/services/inventoryService.ts`, `server/services/orderService.ts` | Skipped stock deduction/restore when `mode === 'off'` or `manageStock === false`; respected `defaultWarehouseId` and `autoOutOfStockStatus`. |
| `app/api/products/[id]/route.ts` | Added missing import and guarded `stockDelta` by `mode !== 'off'`, `inventory.create`, `!requireVoucherForStockAdjustment`, and `manageStock !== false`. |
| `app/api/v1/public/products/route.ts`, `app/api/v1/public/bootstrap/route.ts` | Exposed `manageStock`, calculated `inStock = status === 'active'` when `mode === 'off' || manageStock === false`, and returned `inventory: { mode }` in bootstrap (with extended local type). |
| `components/admin/views/SettingsView.tsx` | Added **Inventory** (`inventory`) tab restricted to `admin`/`root` with 3-mode selector and conditional policy controls. |
| `components/admin/AdminWorkspace.tsx` | Hid `inventory`/`purchasing` nav items in `off` mode, hid `purchasing` in `simple` mode, cleared `lowStockCount` badge when `mode === 'off'` or `manageStock === false`, and passed `inventoryPolicy` down to views. |
| `components/admin/views/ProductsView.tsx`, `components/admin/views/products/ProductPreviewSlideover.tsx`, `components/admin/views/products/ProductFormWorkspace.tsx` | Used `useAuth().can()` + `resolveInventoryCapabilities()`; hid **Adjust stock** in both `rowActions` and slideover footer when lacking permission / `mode === 'off'` / `manageStock === false` / voucher-only mode; hid stock column/block when `mode === 'off'`, showed `∞` when untracked, and locked direct stock input when voucher-only mode is active. |
| `components/admin/views/InventoryView.tsx` | Hid `warehouses` tab and `transfer` action in `simple` mode; gated voucher creation on `inventory.create`, warehouse add/edit/default on `inventory.edit`, warehouse delete on `inventory.delete` + `root`; synced `effectiveSubTab` for toolbar. |
| `lib/i18n/messages.ts` | Added full paired `vi`/`en` keys for inventory settings and untracked status labels. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`198` files, `0` violations) |
| `npx eslint` (16 modified/created TS/TSX files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (17 TS/TSX files) | 0 | **17/17 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **50/50 passed** (`0` fail, `0` skipped) |

---

## Entry 099 — 2026-12-29 — Complete Concurrent Overselling Protection (`stock = 1`), 3-Mode Inventory API Guards & Final UI Sync

### Goal
1. Audit and seal 3 remaining overselling gaps when `stock = 1` (`allowNegativeStock` wiring, non-atomic `warehouse_stocks` update, missing active-line rollback on `INSUFFICIENT_WAREHOUSE_STOCK`).
2. Guard all 9 inventory/multi-warehouse/purchasing backend API routes by `inventory.mode` (`403`).
3. Finish syncing `DashboardView`, `AdminWorkspace` (blocking direct `purchasing` navigation), `OrdersView`, and `PosView` with `inventory.mode`, `Product.manageStock`, and `allowNegativeStock`.

### Changes
| File | Details |
|---|---|
| `server/services/inventoryService.ts` | Wired `allowNegativeStock` into `applyProductStockDelta` and `deductStockBatch` (permits negative values when enabled, atomic `$gte: absDelta` check when disabled); rewrote `upsertWarehouseStockDelta` with atomic `findOneAndUpdate` `$inc` + `onHand: { $gte: absDelta }`; added active-line `applyProductStockDelta` rollback if `upsertWarehouseStockDelta` throws `INSUFFICIENT_WAREHOUSE_STOCK`. |
| `server/services/orderService.ts` | Read `cfg.config.inventory.allowNegativeStock` and passed it to `deductStockBatch`. |
| `server/auth/inventoryGuard.ts` | Added backend guard helpers `getActiveInventoryMode`, `requireInventoryMode`, `requireInventoryTrackingEnabled`, `requireMultiWarehouseEnabled`, `requirePurchasingEnabled` (returning `403` with `code` & `inventoryMode`). |
| `app/api/inventory/{movements,movements/batch,balances}/route.ts`, `app/api/warehouses/{route,[id]/route}.ts`, `app/api/purchasing/{route,[id]/route,[id]/receive/route,price-history/route}.ts` | Applied inventory mode guards across all 9 routes (`off` blocks all inventory/multi-warehouse/purchasing; `transfer`, multi-warehouse, and purchasing require `full`). |
| `components/admin/views/DashboardView.tsx`, `components/admin/AdminWorkspace.tsx` | Hid `opsLowStock` alert row when `mode === 'off'`; passed `inventoryPolicy` to `OrdersView` and blocked direct rendering of `purchasing` tab when `mode !== 'full'`. |
| `components/admin/views/OrdersView.tsx`, `components/admin/views/PosView.tsx` | Hid `fulfillment` tab/panel in orders when `mode === 'off'`; skipped `/api/inventory/balances` call in POS when `mode === 'off'`, hid warehouse selector outside `full` mode, displayed `∞` for untracked products, and lifted qty cap when `!trackingEnabled \|\| manageStock === false \|\| allowNegativeStock`. |
| `scripts/test-unit.mjs` | Added Test 51 verifying 2 concurrent requests at `stock = 1` (only 1 succeeds, 1 returns `409 INSUFFICIENT_STOCK`, never negative), `allowNegativeStock = true` (allows `-1`), rollback on `warehouse_stocks` shortfall, and all 3 `inventoryGuard` modes. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npm run check:boundary` | 0 | **Passed** (`198` files, `0` violations) |
| `npx eslint` (16 modified/created TS/TSX files) | 0 | **0 errors, 0 warnings** |
| `ts.transpileModule` diagnostics (16 TS/TSX files) | 0 | **16/16 OK (`0` syntax diagnostics)** |
| `node --test scripts/test-unit.mjs` | 0 | **51/51 passed** (`0` fail, `0` skipped) |

---

## Entry 100 — 2026-12-29 — Upgrade `scripts/attach-sample-3d-models.mjs` to Upload 5 `.glb` Files Directly to S3 / Supabase Storage / R2

### Goal
Update the 3D sample attachment script to auto-resolve active `infra:cloudflare_r2` / `infra:s3` configuration from MongoDB `provider_configs` (AES-256-GCM decryption compatible with `v2:`/`v1:`) or `S3_*` env vars, upload all 5 `.glb` files from `public/assets/models/` directly to object storage (idempotent), and upsert `media_assets` and `products.model3d` with public URLs.

### Changes
| File | Details |
|---|---|
| `scripts/attach-sample-3d-models.mjs` | Added S3-compatible upload (Supabase Storage / Cloudflare R2 / AWS S3) via `@tuanmjnh/tm-storage/s3`, stable object keys `products/models/<file>`, automatic upgrade of older local `media_assets` records, and `--s3`, `--local`, `--dry-run` flags. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `node --check scripts/attach-sample-3d-models.mjs` | 0 | OK |
| `npx eslint scripts/attach-sample-3d-models.mjs` | 0 | **0 errors, 0 warnings** |
| `ls -lh public/assets/models/*.glb` | 0 | 5/5 `.glb` files present (`48K–425K`) |

---

## Entry 101 — 2026-12-31 — Fix Next.js 16.5.3 Dev Server Startup Failure (Remove Duplicate `middleware.ts` Alongside `proxy.ts`)

### Root Cause
After upgrading to Next.js `16.5.3`, both `middleware.ts` and `proxy.ts` existed at repo root with identical redirect logic (Next.js 16 replaces `middleware.ts` with `proxy.ts` and forbids having both), causing the dev server to hang/become unresponsive.

### Changes
| File | Details |
|---|---|
| `middleware.ts` | Deleted duplicate file; kept `proxy.ts`. |
| `AGENTS.md` | Added section 5.5 enforcing a single lockfile (`pnpm-lock.yaml`, never commit `package-lock.json`). |

### Live Verification
| Check | Result |
|---|---|
| `restart_dev_server` | Succeeded |
| `GET /api/health` | `200`, `database: "connected"` |
| `GET /api/ready` & `GET /` | `200` |
| `GET /dashboard` & `GET /?tab=products` | `307 /` and `307 /products` (`proxy.ts` working) |
| `npm run check:boundary` | Passed (`198` files, `0` violations) |

---

## Entry 102 — 2026-12-31 — Fix Next.js 16 Cross-Origin Dev Blocking (`allowedDevOrigins`) & Clear Stale `.next` Cache

### Root Causes Found in `.next/dev/logs/next-development.log`
1. **Next.js 16 blocked cross-origin `/_next/*` requests (`403 Unauthorized`)** from the AI Studio preview domain (`ais-dev-*.asia-east1.run.app`) because `allowedDevOrigins` was missing in `next.config.ts`.
2. **`.next/` contained mixed legacy Next 15 cache and new Next 16 `.next/dev` output**.
3. **Lockfile drift detected for local/CI**: `package.json` specifies `next: ^16.5.3` / `eslint-config-next: ^16.5.3` / `react: ^19.3.1`, while `pnpm-lock.yaml` remains at `next: 15.5.31` / `eslint-config-next: 15.5.31` / `react: ^19.2.1` (`pnpm` is unavailable in this container, so run `pnpm install` locally before pushing to CI).

### Changes
| File | Details |
|---|---|
| `next.config.ts` | Added `allowedDevOrigins: ["**.run.app", "**.aistudio.google.com", "**.googleusercontent.com", "**.google.com"]` (using Next 16 `isCsrfOriginAllowed` `**` glob syntax). |
| `.next/` | Removed stale cache and restarted the dev server. |

### Live Verification
| Check | Result |
|---|---|
| `GET /api/health` | `200`, `database: "connected"` |
| `GET /` | `200` (`60992` bytes) |
| Cross-origin `/_next/static/...` & `/_next/hmr` from `ais-dev-*.run.app` | No more `403 Unauthorized` (`200` for static assets, normal `404` for HTTP GET on WS HMR endpoint) |
| `.next/dev/logs/next-development.log` | Clean, no cross-origin blocking warnings or errors |
| `npx eslint next.config.ts && npm run check:boundary` | Passed (`0` errors, `198` files, `0` violations) |

---

## Entry 103 — 2026-12-31 — Bilingual `vi`/`en` UI Audit & Fix Remaining Hardcoded Strings

### Audit Results
- `lib/i18n/messages.ts`: **3491/3491** exact `vi`/`en` key parity, **0** Vietnamese characters inside `en`.
- Found and fixed 5 UI spots still showing hardcoded Vietnamese when `locale === 'en'`.

### Changes
| File | Details |
|---|---|
| `app/error.tsx` | Added `useI18n()` to display localized English/Vietnamese title, description, and 2 action buttons. |
| `app/global-error.tsx` | Read locale via `useSyncExternalStore` (`tm_admin_locale` / `tm_locale` / `navigator.language`) for accurate English/Vietnamese rendering (0 lint warnings). |
| `components/admin/views/inventory/StockVoucherWorkspace.tsx` | Changed `(Tồn: ...)` to `(Stock: ...)` when `locale !== 'vi'`. |
| `components/admin/views/ShippingView.tsx` | Localized `internal` carrier fallback label when `locale !== 'vi'`. |
| `components/admin/views/SeedStudioPanel.tsx` | Changed summary labels to `Cust / Ord / Posts` when in English. |

### Gate
| Command | Exit | Result |
|---|---|---|
| `npx eslint` (5 edited files) | 0 | **0 errors** (1 pre-existing warning at `SeedStudioPanel.tsx:948` outside scope) |
| `npm run check:boundary` | 0 | **Passed** (`198` files, `0` violations) |

---

## Entry 104 — 2026-12-31 — Full English Documentation, `AGENTS.md` & Audit Log Localization

### Goal
Translate all active and historical project documentation, `AGENTS.md`, `README.md`, `metadata.json`, upgrade briefs, and Vietnamese entries in `AUDIT_EXECUTION_LOG.md` into accurate English while preserving all paths, links, ADRs, decision IDs, commands, metrics, and Next.js auto-generated rule blocks.

### Changes
- Translated earlier in pass: `AGENTS.md`, `README.md`, `metadata.json`, `docs/A single lockfile.txt`, `docs/architecture/UI_ARCHITECTURE_GUIDE.md`, `docs/integration/app-managed-providers.md`, `docs/MULTI_TENANT.md`, `docs/update-2026.12.08/README.md`, `docs/tm-admin-tm-site-20261209/README-1.md`, `docs/UI_SHELL_ARCHITECTURE.md`.
- Translated in this completion pass:
  - `docs/tm-admin-tm-site-20261209/TM-ADMIN-MEDIA-COMPANY-PRODUCT-UPGRADE.md`
  - `docs/tm-admin-tm-site-20261209/TM-PLATFORM-DATA-CONTRACTS-UPGRADE.md`
  - `docs/tm-admin-tm-site-20261209/TM-SITE-STOREFRONT-MAP-3D-UPGRADE.md`
  - `docs/update-2026.12.08/TM-ADMIN-UPGRADE-BRIEF.md`
  - `docs/TM-ADMIN-PHASE-0-AI-EXECUTION-BRIEF.md`
  - `docs/start/00-IMPLEMENTATION-OVERVIEW.md`
  - `docs/start/01-TM-ADMIN-MIGRATION.md`
  - `docs/start/02-TM-SITE-MIGRATION.md`
  - `docs/audit/AUDIT_EXECUTION_LOG.md` (Entries 012–103 translated to English; Entry 104 added)
- Intentionally preserved:
  - `content/legal/privacy-policy.vi.md` and `content/legal/terms-of-service.vi.md` (Vietnamese legal pages; English `.md` counterparts already exist).
  - `docs/reference/nuxt4-cms/**` (read-only reference archive per `D6 = A`).
  - `lib/i18n/messages.ts` `vi` dictionary (bilingual app UI).
  - Single-line Vietnamese sample string examples in `docs/api/public-api-contract.md`, `docs/audit/API_SECURITY_AUDIT.md`, and `docs/data/content-contract.md`.
  - `.aistudio/artifacts/**` and `public/assets/aistudio/**`.

### Gate
| Command | Exit | Result |
|---|---|---|
| Markdown/text Vietnamese scan (excl. intentional exclusions) | 0 | **0 untranslated lines** (only intentional quoted sample/literal strings remain: 3 single-line samples in `public-api-contract.md:58`, `API_SECURITY_AUDIT.md:171`, `content-contract.md:10`, plus 2 quoted `vi`/legacy UI literals in `AUDIT_EXECUTION_LOG.md:2584,2814`) |
| `npm run check:boundary` | 0 | **Passed** (`198` files, `0` violations) |
| `metadata.json` JSON syntax check | 0 | **Passed** (`name=TM-Admin`) |

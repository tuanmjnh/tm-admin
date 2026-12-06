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

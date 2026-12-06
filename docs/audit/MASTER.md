# MASTER — TM-Admin Audit and Implementation Entrypoint

> Entry point for every AI agent and engineer working on TM-Admin.
> The whole documentation set is self-contained: see [`../README.md`](../README.md) for the map of every document kept in this repository.
> Read this file first, then the topical documents listed in §3.
> Audit baselines: `tm-admin` A0 baseline @ `f972cf2c0ae9f70c2542079cc504d383e024ce4c` and `nuxt4-cms` @ `fabe4aa4124d91ce03e1d77db9f0da8c71dd5e3f` (2026-12-05). Later A1/A2 code & documentation passes record their own verification commit in each file (`86d4157`, `b9c3f7c`, `9f1ca8e`, `c458bf4`, `58dd58b`, docs sync `615ffc3`+ on 2026-12-06).
> This folder is the single home of the audit set, kept in `tm-admin` for working convenience. The canonical copy of the Nuxt audit used to live in `nuxt4-cms/docs/audit/`; that copy was removed and replaced with a pointer to this folder.

## 1. Two repositories, one product decision

| Repository | Stack | Measured size | Role |
|---|---|---|---|
| `nuxt4-cms` (`D:\Applications\nuxt4-cms`) | Nuxt 4 + Nitro + MongoDB/Mongoose | 369 API handlers, 44 models, 29 services, 94 pages, 67,035 lines | **Read-only reference source**: reference implementation and docs; consulted, never edited |
| `tm-admin` (this repository) | Next.js 15 App Router + React 19 + MongoDB/Mongoose | 99 route handlers, 32 models, no service layer, 9 `page.tsx` | **TM-Admin — the working repository.** All implementation happens here |

**Direction decided: Next-first.** The owner chose `D0 = B` on 2026-12-06, revising the 2026-12-05 choice of A, together with `D6 = A` (see [OWNER_DECISIONS.md](./OWNER_DECISIONS.md)). All feature, schema and API work happens in this repository. `nuxt4-cms` is a read-only reference: its code and documentation are read for domain rules, module behaviour, and the 19 models and 29 services that have no counterpart here, and no commit is made to it. `DIRECTION_COMPARISON.md` §2–§4 keep the measured evidence; its §6 is the 2026-12-05 recommendation, which the decision overrode. `D1` and `D2` were decided on 2026-12-06 — a customer record needs no login, and a supplier may have several contacts as several accounts sharing one code; `D3`–`D5` remain open.

`Verified` (2026-12-06): this repository — the governing gate — passes `tsc --noEmit`, `eslint .`, and `check:boundary`; `nuxt4-cms` passes `pnpm run lint` and `pnpm run typecheck` and has a CI workflow (`.github/workflows/ci.yml`), kept green only so the reference stays readable. Neither repository has automated tests.

## 2. What this application is

An admin workspace for a multi-channel retail business: CMS/website content, catalog and POS, orders, inventory, purchasing, finance, HR, shipping, notifications, system configuration and RBAC, plus a customer portal (`/portal`) and a supplier portal (`/supplier`).

- Runtime: Next.js App Router (Node.js runtime for API routes), React 19, TypeScript strict, Tailwind CSS v4 + shadcn/ui.
- Data: MongoDB/Mongoose (`server/models/`, access via `server/db/mongodb.ts`).
- Auth: standalone and local — HMAC-SHA256 bearer/cookie plus RBAC read from the `roles` collection.
- Deployment: Node server (`next start`), with an optional OpenNext/Cloudflare path that is `Not tested`.

## 3. Document map

| Document | Contents | Status |
|---|---|---|
| [MASTER.md](./MASTER.md) | Entry point, rules, document map, program status | Current |
| [TM_ADMIN_STATE_AUDIT.md](./TM_ADMIN_STATE_AUDIT.md) | This repository: runtime baseline, verified metrics, module inventory, model matrix, quality baseline, findings `F-01`…`F-10` | Current (A0) |
| [NUXT_STATE_AUDIT.md](./NUXT_STATE_AUDIT.md) | `nuxt4-cms`: regenerated metrics, API/model inventory, auth model, findings `N-01`…`N-10` | Current (A0) |
| [API_INVENTORY.md](./API_INVENTORY.md) | 99 route handlers with methods and guards | Current (A0) |
| [DIRECTION_COMPARISON.md](./DIRECTION_COMPARISON.md) | Nuxt-first vs Next-first: measured evidence, model parity, cost, port list, reversal triggers, and the decision record | Current (evidence + decision record) |
| [OWNER_DECISIONS.md](./OWNER_DECISIONS.md) | Decisions `D0`…`D7` with options; `D0 = B` makes `tm-admin` the working repository | `D0`, `D1`, `D2`, `D6`, `D7` decided; `D3`–`D5` open |
| [AUDIT_EXECUTION_LOG.md](./AUDIT_EXECUTION_LOG.md) | Every command run, exit code, and what was deliberately not run | Updated per run |
| [DATABASE_AUDIT.md](./DATABASE_AUDIT.md) | 32 models, collections, indexes, invariants, data risks `R-01`…`R-10` | Current (A1) |
| [API_SECURITY_AUDIT.md](./API_SECURITY_AUDIT.md) | Auth, session, RBAC, rate limits, provider secrets, severity backlog `S-01`…`S-14` (`S-02`, `S-11`, `S-14` fixed) | Current (A1) |
| [../architecture/AUTH_AND_RBAC.md](../architecture/AUTH_AND_RBAC.md) | The implemented auth contract: four routes, token, revocation, roles, guards, rate limits, gaps | Current (A1) |
| [../architecture/MODULE_SPECS.md](../architecture/MODULE_SPECS.md) | Screen inventory: 9 pages, 27 view files, tab↔view↔capability↔API mapping, states, unrouted panels | Current (A1) |
| [../ENVIRONMENT.md](../ENVIRONMENT.md) | Every environment variable: read by code, declared only, and failure modes | Current (A1) |
| [../deployment/RUNBOOK.md](../deployment/RUNBOOK.md) | Install, build/start, probes, seeding, secret rotation, incident playbooks, rollback | Current (A1, `Not tested` runtime) |
| [../TESTING.md](../TESTING.md) | The static gate, the 25-case live smoke test and its coverage gaps, manual pre-ship checks | Current (A1) |
| [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md) | 9 ADRs: Next-first, standalone identity, MongoDB as system of record, client boundary, server-side RBAC, code-string portal binding, encrypted provider secrets, fail-closed auth, Node runtime | Current (A2, partial: `D4` ADR pending) |
| [UPGRADE_ROADMAP.md](./UPGRADE_ROADMAP.md) | A1–A5 tasks with acceptance criteria, decision gates, backlog, verification protocol | Current (A2) |
| [AI_IMPLEMENTATION_RULES.md](./AI_IMPLEMENTATION_RULES.md) | Mandatory rules for agents implementing after A0: read order, forbidden actions, gate, evidence, API/data/UI/portal rules | Current (A2) |

Source material outside this set (read when needed):

- [`../../AGENTS.md`](../../AGENTS.md) — mandatory UI, component, and boundary conventions.
- [`../architecture/UI_ARCHITECTURE_GUIDE.md`](../architecture/UI_ARCHITECTURE_GUIDE.md) — the component inventory and UI conventions actually used by this repository.
- [`../../UI_SHELL_ARCHITECTURE.md`](../../UI_SHELL_ARCHITECTURE.md) — a **design standard written for `tm-studio-gemini`** (desktop/mobile shell, 3-mode sidebar, bottom bar, overlays), kept here as the reference to follow when building a shell. It is not a description of this repository's current shell, and its `src/…` paths belong to that app.
- `../migration/*.md` — older migration set (23 models, TM Hub SSO, first-run setup). **Out of sync with source**; see §4.
- `../api/public-api-contract.md`, `../api/service-api-contract.md` — public and service API contracts.
- `../integration/app-managed-providers.md`, `../integration/tm-platform-packages.md` — providers and platform packages.
- [`../reference/nuxt4-cms/`](../reference/nuxt4-cms/) — in-repository snapshot of the `nuxt4-cms` docs (commit `f2192f9`, copied 2026-12-06): `ARCHITECTURE.md`, `ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` (target architecture), `API_REFERENCE.md`, `AUTH_SESSIONS.md`, `ENVIRONMENT.md`, `PWA.md`, `blueprint/00`…`06` (conversion blueprint, 2026-12-04) and every `modules/*.md`. No sibling checkout is needed to read them; see [`../README.md`](../README.md) for the full map. (The older `../../nuxt4-cms/` folder at the repository root is a pre-consolidation copy superseded by `../reference/nuxt4-cms/`.)
- [`../README.md`](../README.md) — portable documentation map: reading order, status of every document, and portability rules.

## 4. Documentation drift (verified in A0)

Everything below must be treated as historical, not as current behavior.

| Document | What it says | Source reality |
|---|---|---|
| `../migration/04-auth-permission-mapping.md` | `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/hub-callback`; `ADMIN_PASSCODE`, `TM_HUB_*`, `ENFORCE_WORKSPACE_AUTH` | None of these routes or variables exist. Only `/api/auth/{login,logout,me,refresh}`. `server/auth/guard.ts` always fails closed and has no bypass flag. **Fixed 2026-12-06**: rewritten to the verified standalone contract |
| `../migration/03-data-model-inventory.md` | 23 Mongoose models | **32** models in `server/models/*.ts` |
| `../migration/02-api-inventory.md` | Partial domain list | Missing `hr/*`, `quotations/*`, `shipping/*`, `redirects`, `seo/audit`, `ai/assist`, `analytics/dashboard`, `customer-segments`, `providers/*`, `system/{seed,migrate,snapshot}`, `v1/webhooks/shipping/[carrierCode]`, `v1/portal/my-quotations` |
| `../migration/05-env-deployment-inventory.md` | `TM_HUB_*`, `ADMIN_PASSCODE`, `ENFORCE_WORKSPACE_AUTH`, `NEXT_PUBLIC_*` | Not referenced by code. `.env.example` declares 65 keys; code references 28 |
| `../start/00-IMPLEMENTATION-OVERVIEW.md` | Authentication through TM Hub | Auth is internal and local; see `server/auth/session.ts`. **Fixed 2026-12-06**: §5.1, architecture rule 4, Phase 2 and the Definition of Done now describe standalone auth |
| `scripts/verify-core.mjs` | Probes `/api/auth/setup`, `register-portal`, `hub-callback` | **Fixed 2026-12-06**: the probe now only asserts those retired routes stay 404 and that `GET /api/auth/login` is 405; the four real auth routes carry the behavioural tests. The script still needs a running server and MongoDB, so it remains `Not tested` |
| `../migration/03` vs `nuxt4-cms/docs/blueprint/02` | 23 models here, 44 models there | Both describe the predecessor; neither matches this repository |

Rule: when documentation contradicts code, **code is the deployed reality** and documentation is history. Record both; never hide the conflict.

## 5. Immutable rules

1. **Standalone-first**: the application must start, authenticate, authorize, and run its business logic against its own MongoDB without TM Hub.
2. **No mixed UI frameworks**: `@tuanmjnh/tm-ui` is Vue/Nuxt. Never import it into a React app; reuse design tokens and naming only.
3. **Client/server boundary**: client code (`app/`, `components/`) must not import `@/server/*`, `mongoose`, or secrets. Gate: `pnpm run check:boundary`.
4. **No demo data at runtime**: screens read and write through real `/api/*` endpoints and show explicit loading and empty states.
5. **Authorization is enforced on the server**: hiding a menu or a control is not a security boundary.
6. **Do not reintroduce `@tm/flow-server`** in any form as a required dependency.
7. **No unapproved schema, auth, or dependency changes** outside an approved phase.

## 6. Prohibitions for audit phases

- No refactoring; no changes to schema, collection, or index; no changes to auth, session, or permissions.
- No `seed*`, migration, purge, import, or export of the database; no writes of real data.
- No dependency, lockfile, or package manager changes.
- No deletion of files, routes, components, or legacy documents.
- No claim that a feature is "complete" or "production-ready" without runtime evidence.
- No secrets, connection strings, or customer data in documents or logs.

## 7. Starting a task

1. Read `MASTER.md` (this file) → the relevant state audit → the topical document.
2. Read `AGENTS.md` before touching UI.
3. Confirm branch, commit, and working tree; never overwrite uncommitted user changes.
4. Locate the module owner, API, and model in `API_INVENTORY.md` or the state audits.
5. Stay in scope. Out-of-scope findings go into the backlog, not into a drive-by fix.
6. Before reporting completion, run `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary`.
7. Report: files changed, commands run with exit codes, and everything not verified.

## 8. Program status

| Phase | Content | Status |
|---|---|---|
| A0 | Baseline audit: metrics regenerated, gates run, inventories built, direction compared | **Done as an audit** |
| A0+ | Quality gate: fix 34 type errors and 110 lint errors in `nuxt4-cms`, add CI | **Done 2026-12-06** — `pnpm run lint` exit 0, `pnpm run typecheck` exit 0, `.github/workflows/ci.yml` added |
| A1 | Identity and authorization contract | **In progress** — `DATABASE_AUDIT.md`, `API_SECURITY_AUDIT.md`, `architecture/AUTH_AND_RBAC.md`, `ENVIRONMENT.md` written; `F-01`, `F-03`, `F-04`, `S-02` fixed. `D1 = A` and `D2 = B` recorded 2026-12-06; `S-14` (portal email fallback) fixed 2026-12-06 and `linkedEntityCode` indexed 2026-12-06 (no `explain` run); all runtime auth evidence still open |
| A2 | Module registry, ADRs, roadmap, agent rules | **In progress** — 9 ADRs, `UPGRADE_ROADMAP.md`, `AI_IMPLEMENTATION_RULES.md` written; module registry and its ADR wait on `D4`; `F-08`, `F-09`, `F-10` open |
| A3 | Public DTO contracts for TM-Site | Not started |
| A4 | TM-Site BFF and commerce journeys | Not started |
| A5 | Hardening: tests, CI, observability, runbooks | Not started |

The earlier five-phase plan recorded in `../start/` and the conversion blueprint in `nuxt4-cms/docs/blueprint/` predate the direction comparison. They remain readable history; they are not the active plan.

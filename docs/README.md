# TM-Admin documentation — portable set

> Single entry point for every document needed to work on TM-Admin. Everything
> referenced here lives inside `tm-admin/docs/`, so a clone of this repository is
> self-sufficient: no sibling checkout, no absolute drive path, no private notes.
>
> Last consolidated: 2026-12-06 (`tm-admin` code `58dd58b` / docs `615ffc3`+, `nuxt4-cms` snapshot `f2192f9`).

## 1. Read in this order

| # | Document | Why |
|---|---|---|
| 1 | [`../AGENTS.md`](../AGENTS.md) | Mandatory UI, component, form, overlay and client/server boundary rules. |
| 2 | [`audit/MASTER.md`](audit/MASTER.md) | Current direction (`D0 = B`), program status, document map, what not to do. |
| 3 | [`audit/OWNER_DECISIONS.md`](audit/OWNER_DECISIONS.md) | Decisions `D0`…`D7`; `D0 = B` makes `tm-admin` the working repository. |
| 4 | [`reference/nuxt4-cms/ARCHITECTURE.md`](reference/nuxt4-cms/ARCHITECTURE.md) | Runtime, layers, data flows of the reference repository. |
| 5 | The module document for the domain you are implementing, in [`reference/nuxt4-cms/modules/`](reference/nuxt4-cms/modules/). | Domain rules to consult; this repository is where they are implemented. |
| 6 | [`TM-SITE-BUILD-SPEC.md`](TM-SITE-BUILD-SPEC.md) | Target blueprint for the separate TM-Site Next.js storefront, including the API boundary, reusable shadcn/ui architecture, SEO and Light/Dark design system. |

## 2. What each folder holds

| Path | Status | Content |
|---|---|---|
| `audit/` | **Authoritative** | `MASTER.md`, `NUXT_STATE_AUDIT.md`, `TM_ADMIN_STATE_AUDIT.md`, `DIRECTION_COMPARISON.md`, `OWNER_DECISIONS.md`, `API_INVENTORY.md`, `DATABASE_AUDIT.md`, `API_SECURITY_AUDIT.md`, `ARCHITECTURE_DECISIONS.md`, `UPGRADE_ROADMAP.md`, `AI_IMPLEMENTATION_RULES.md`, `AUDIT_EXECUTION_LOG.md` |
| `reference/nuxt4-cms/` | **Snapshot, read-only** | Full documentation of the reference repository (`nuxt4-cms`): architecture, API reference, auth, environment, deployment, PWA, blueprint `00`…`06`, all module docs, its `AGENTS.md` | [`reference/README.md`](reference/README.md) records provenance and how to refresh |
| `architecture/UI_ARCHITECTURE_GUIDE.md` | **Authoritative for `tm-admin`** | Component inventory, `GridList`, desktop/mobile context menus, tokens |
| `architecture/AUTH_AND_RBAC.md` | **Authoritative for `tm-admin`** | The implemented auth contract: four routes, session token, revocation, roles, guards, rate limits, gaps |
| `architecture/MODULE_SPECS.md` | **Authoritative for `tm-admin`** | Every screen: 9 pages, 27 view files, route↔tab↔view mapping, tab capability vs API module, loading/empty states, unrouted panels |
| [`ENVIRONMENT.md`](ENVIRONMENT.md) | **Authoritative for `tm-admin`** | Every environment variable: read by code, declared only, failure modes, secret policy |
| `api/` | Historical | `public-api-contract.md`, `service-api-contract.md` |
| `integration/` | Authoritative | `app-managed-providers.md`, `tm-platform-packages.md` |
| `data/` | Authoritative | `content-contract.md`, `company-brand-contract.md` |
| [`TM-SITE-BUILD-SPEC.md`](TM-SITE-BUILD-SPEC.md) | **Target specification** | Separate TM-Site storefront architecture, Next.js/React/shadcn/ui stack, Linear Flat Glassmorphism + Bento UI, API integration boundary, SEO, phases and AI-agent rules. Not evidence that the Site APIs are implemented. |
| `deployment/` | Authoritative | `tenant-deployment.md`, `RUNBOOK.md` (install, probes, seeding, secret rotation, incidents, rollback) |
| [`TESTING.md`](TESTING.md) | **Authoritative for `tm-admin`** | The static gate, the 25-case live smoke test, what it proves, coverage gaps, manual pre-ship checks |
| `migration/` | **Partly out of sync** | `00`…`06` migration inventory; `04` was rewritten to the verified standalone auth contract on 2026-12-06, the rest still drift — see `audit/MASTER.md` §4 |
| `start/` | Historical | `00`…`02` implementation plan written before the direction comparison |
| `TM-ADMIN-PHASE-0-AI-EXECUTION-BRIEF.md` | Historical | Original Phase 0 assignment for a Next.js build-out of this repository. The direction now matches it again (`D0 = B`), but its deliverable list is out of date and some documents it asks for exist under other names. Use `audit/MASTER.md` §3 and §8 as the active plan |

## 3. Direction in one paragraph

This repository, `tm-admin` (Next.js 15 + React 19), is TM-Admin and the
working repository: all feature, schema and API work happens here (`D0 = B`,
decided 2026-12-06). `nuxt4-cms` (Nuxt 4 + Nitro + MongoDB) is a **read-only
reference source** (`D6 = A`): its code and documentation are read for domain
rules, module behaviour, and the models and services this repository lacks, and
nothing in it is edited. `audit/DIRECTION_COMPARISON.md` §2–§4 keep the measured
comparison, §5 lists what is ported on demand, and §6 is the 2026-12-05
recommendation that the decision overrode.

## 4. Portability rules for these documents

1. Link with relative paths inside `docs/`, so the set survives a clone, an archive or a move.
2. Do not add machine-specific paths (`D:\...`, `C:\Users\...`). Name the repository instead, for example `nuxt4-cms/app/components`.
3. Source references for `nuxt4-cms` code (`app/...`, `server/...`) are valid only where that repository is checked out; the documentation snapshot does not include source.
4. Edit `nuxt4-cms` documents in `nuxt4-cms` and re-copy them here with the command in [`reference/README.md`](reference/README.md); do not edit the snapshot in place.
5. Do not read the pre-consolidation `../nuxt4-cms/` directory at the repository root: it predates the snapshot consolidation (`ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md`, `audit/README.md`, `AGENTS.md` and the `D0 = B` `INDEX.md` are missing there). Use [`reference/nuxt4-cms/`](reference/nuxt4-cms/) as the single in-repo reference copy.
6. Keep secrets out of every file here: no `.env` values, connection strings, tokens or customer records.

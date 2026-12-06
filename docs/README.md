# TM-Admin documentation — portable set

> Single entry point for every document needed to work on TM-Admin. Everything
> referenced here lives inside `tm-admin/docs/`, so a clone of this repository is
> self-sufficient: no sibling checkout, no absolute drive path, no private notes.
>
> Last consolidated: 2026-12-06 (`tm-admin` `b1d933d`, `nuxt4-cms` snapshot `f2192f9`).

## 1. Read in this order

| # | Document | Why |
|---|---|---|
| 1 | [`../AGENTS.md`](../AGENTS.md) | Mandatory UI, component, form, overlay and client/server boundary rules. |
| 2 | [`audit/MASTER.md`](audit/MASTER.md) | Current direction, program status, document map, what not to do. |
| 3 | [`audit/OWNER_DECISIONS.md`](audit/OWNER_DECISIONS.md) | Decisions `D0`…`D7`; `D0 = A` makes `nuxt4-cms` the TM-Admin foundation. |
| 4 | [`reference/nuxt4-cms/ARCHITECTURE.md`](reference/nuxt4-cms/ARCHITECTURE.md) | Runtime, layers, data flows of the foundation repository. |
| 5 | The module document you are touching, in [`reference/nuxt4-cms/modules/`](reference/nuxt4-cms/modules/). | Business rules for that domain. |

## 2. What each folder holds

| Path | Status | Content |
|---|---|---|
| `audit/` | **Authoritative** | `MASTER.md`, `NUXT_STATE_AUDIT.md`, `TM_ADMIN_STATE_AUDIT.md`, `DIRECTION_COMPARISON.md`, `OWNER_DECISIONS.md`, `API_INVENTORY.md`, `AUDIT_EXECUTION_LOG.md` |
| `reference/nuxt4-cms/` | **Snapshot, read-only** | Full documentation of the foundation repository: architecture, API reference, auth, environment, deployment, PWA, blueprint `00`…`06`, all module docs, its `AGENTS.md` | [`reference/README.md`](reference/README.md) records provenance and how to refresh |
| `architecture/UI_ARCHITECTURE_GUIDE.md` | **Authoritative for `tm-admin`** | Component inventory, `GridList`, desktop/mobile context menus, tokens |
| `api/` | Historical | `public-api-contract.md`, `service-api-contract.md` |
| `integration/` | Authoritative | `app-managed-providers.md`, `tm-platform-packages.md` |
| `data/` | Authoritative | `content-contract.md`, `company-brand-contract.md` |
| `deployment/` | Authoritative | `tenant-deployment.md` |
| `migration/` | **Out of sync with source** | `00`…`06` migration inventory; see `audit/MASTER.md` §4 for each discrepancy |
| `start/` | Historical | `00`…`02` implementation plan written before the direction comparison |
| `TM-ADMIN-PHASE-0-AI-EXECUTION-BRIEF.md` | **Superseded** | Original Phase 0 assignment. It assumes a Next.js build-out of `tm-admin`, which `D0 = A` reversed, and asks for documents that now exist under other names. Keep as history; do not follow it without checking `audit/MASTER.md` first |

## 3. Direction in one paragraph

`nuxt4-cms` (Nuxt 4 + Nitro + MongoDB) is TM-Admin and the system of record.
This repository, `tm-admin` (Next.js 15 + React 19), is a read-only donor: only
the four artifacts listed in `audit/DIRECTION_COMPARISON.md` §5 are candidates
to port. Port work into `tm-admin` is frozen; feature work happens in
`nuxt4-cms`. `audit/` remains the home of the shared audit set because both
repositories reference it.

## 4. Portability rules for these documents

1. Link with relative paths inside `docs/`, so the set survives a clone, an archive or a move.
2. Do not add machine-specific paths (`D:\...`, `C:\Users\...`). Name the repository instead, for example `nuxt4-cms/app/components`.
3. Source references for `nuxt4-cms` code (`app/...`, `server/...`) are valid only where that repository is checked out; the documentation snapshot does not include source.
4. Edit `nuxt4-cms` documents in `nuxt4-cms` and re-copy them here with the command in [`reference/README.md`](reference/README.md); do not edit the snapshot in place.
5. Keep secrets out of every file here: no `.env` values, connection strings, tokens or customer records.

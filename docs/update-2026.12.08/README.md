# TM Admin / TM Site / TM Platform — Upgrade Briefs

**Date:** 2026-12-08  
**Purpose:** Instruction set for AI coding agents upgrading all three repositories under a shared-MongoDB, independently operated application architecture.

## Documents

1. [`TM-PLATFORM-UPGRADE-BRIEF.md`](./TM-PLATFORM-UPGRADE-BRIEF.md) — standardize collection schemas/contracts and shared libraries.
2. [`TM-ADMIN-UPGRADE-BRIEF.md`](./TM-ADMIN-UPGRADE-BRIEF.md) — standardize admin roles, models, write permissions, menus, and business data.
3. [`TM-SITE-UPGRADE-BRIEF.md`](./TM-SITE-UPGRADE-BRIEF.md) — complete the storefront with an independent MongoDB connection, repositories, services, and APIs.

## Agreed Architecture

- `tm-admin` and `tm-site` are two independent apps that build, deploy, and operate separately.
- Both can connect directly to the shared MongoDB via `@tuanmjnh/tm-mongo` and `mongoose` (matching installed workspace package APIs), each managing its own connection lifecycle.
- `tm-admin` is the system of record: it manages products, categories, menus, content, configuration, and back-office operations.
- `tm-site` maintains its own repositories, services, loaders, and APIs tailored for the storefront; it is not required to call `tm-admin` HTTP APIs to read data.
- `tm-platform` provides canonical data schema/contract definitions, constants, types, validation, domain helpers, and foundational libraries. It is not a required runtime service and does not share a MongoDB connection across apps.
- Each app keeps its own Mongoose models, repositories, API handlers, and UI. Shared contracts define canonical data shapes without forcing apps to share a runtime Mongoose connection or model instances.

## Dependency Diagram

```text
                         tm-platform
           ┌────────────────────────────────────┐
           │ Collection/data contracts          │
           │ Shared domain rules & utilities    │
           │ tm-mongo connection helpers        │
           │ Optional API contracts             │
           └──────────────────┬─────────────────┘
                              │ npm packages
                 ┌────────────┴────────────┐
                 │                         │
          ┌──────▼──────┐           ┌──────▼──────┐
          │  tm-admin   │           │   tm-site   │
          │             │           │             │
          │ Own models  │           │ Own models  │
          │ Own repos   │           │ Own repos   │
          │ Own APIs    │           │ Own APIs    │
          │ Own UI      │           │ Own UI      │
          └──────┬──────┘           └──────┬──────┘
                 │                         │
                 └──────────┬──────────────┘
                            │
                   ┌────────▼────────┐
                   │ Shared MongoDB  │
                   │ e.g. sen-tuan   │
                   └─────────────────┘
```

## Non-Negotiable Rules

1. **Never guess schemas.** Read existing models, migrations, repositories, validators, API handlers, fixtures, and docs across all three repos before defining collection contracts.
2. **Never rename collections/fields or mutate legacy data unilaterally.** Breaking changes require a migration, compatibility plan, and owner approval.
3. **Never share runtime Mongoose models/connections across apps.** Share neutral schema contracts and test compatibility; each app compiles models on its own connection.
4. **Enforce read/write ownership per collection.** `tm-site` reads storefront data; write operations such as orders, inventory, and payments must follow approved contracts and write permissions.
5. **Never return synthetic success.** Checkout APIs must not return a succeeded order unless a valid record is persisted to the Admin-managed data source.
6. **Never expose secrets to the client.** Mongo URIs, API secrets, signing keys, and credentials stay strictly server-side.
7. **Never leak fixtures/mocks into production paths.** Fixtures must be explicitly gated for dev/test; missing production config must fail loudly.
8. **Do not add a shared UI package merely because both apps use React.** Follow current `tm-platform` ADRs; prioritize schemas/contracts/domain utilities while each app owns its UI/theme.

## Recommended Rollout Order

| Order | Repository | Required Outcome |
|---|---|---|
| 1 | `tm-platform` | Canonical collection contracts and domain helpers derived from real schemas; published version installable by both apps. |
| 2 | `tm-admin` | Models/validators/APIs aligned with contracts; updated ownership, write permissions, and architecture docs; green CI. |
| 3 | `tm-site` | Independent Mongo connection; own models/repos/services/APIs; full menus; catalog/search/SEO/checkout free of fake data. |
| 4 | All three | Integration/contract tests against a test DB; confirm Admin and Site read the exact same document shape; green CI. |

Work may proceed in parallel where independent, but dependent packages should not release until contracts are frozen.

## AI Coding Agent Workflow

- Read this file and the corresponding repository brief before editing code.
- Start with a read-only audit capturing commit SHA, package versions, scripts, env var names only (never values), models, collection names, indexes, and test coverage.
- Compare actual code against docs; label findings `CONFIRMED`, `DRIFT`, or `UNKNOWN`. Never present assumptions as facts.
- Write a phased implementation plan naming files to modify before large changes.
- Make small, tested changes per phase; do not remove legacy paths until proven unused.
- Never push directly to `main`, merge, deploy, run production migrations, or rotate secrets without explicit approval.
- Update docs and report modified files, executed commands, test results, remaining work, and open owner decisions.

## Baseline Repository Commits

Snapshot captured when authoring these briefs; verify latest `main` before executing because commits may have advanced.

- `tm-admin`: `a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22` — <https://github.com/tuanmjnh/tm-admin/commit/a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22>
- `tm-site`: `8e08be0e719136970fef1e3146831857db10e78e` — <https://github.com/tuanmjnh/tm-site/commit/8e08be0e719136970fef1e3146831857db10e78e>
- `tm-platform`: `c7589fa3b315c16e284cc57e1fb24cce0fdeaf7b` — <https://github.com/tuanmjnh/tm-platform/commit/c7589fa3b315c16e284cc57e1fb24cce0fdeaf7b>

## Completion Criteria

- Both apps install and run independently without requiring the other app online.
- Each app opens/closes its Mongo connection properly, handles concurrent requests safely, and avoids duplicate connections/models.
- Both comply with the same published collection/data contracts from `tm-platform`.
- Admin-managed menus render completely on Site with groups, locations, ordering, status, parent-child nesting, and link metadata preserved.
- Product/category/content queries work across the full dataset, not only the first 50 records.
- Order creation and operational mutations enforce write permissions, validation, idempotency, and concurrency safety; zero synthetic success.
- Public APIs leak no internal fields or sensitive data.
- CI has consistent lockfile/package manager, typecheck, lint, tests, and build across all three repos.
- Docs accurately reflect running code with setup, config, local dev, test, and release instructions.

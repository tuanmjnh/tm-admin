# TM-Platform Shared Packages & Extraction Architecture

> Checked against `tm-admin` source and published `@tuanmjnh/*` npm packages on 2026-12-20. See [`../audit/MASTER.md`](../audit/MASTER.md), [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-011`, `ADR-012`), and [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md).

This document defines the clean modular boundaries inside `tm-admin` so `tm-site`, TM-POS, and satellite apps share canonical TypeScript contracts and pure libraries without coupling to Next.js internals, runtime Mongoose singletons, or Vue/Nuxt legacy packages.

## 1. UI Kit Separation Rule

- Legacy `@tuanmjnh/tm-ui` (Vue 3 / Nuxt) is **never imported** into Next.js/React code (`MASTER.md` §5.2).
- `tm-admin` implements a dedicated React 19 + Tailwind CSS v4 + shadcn/ui + `motion` + `lucide-react` kit under `/components/tm-ui/`:
  - `Page`, `GridList`, `BentoGrid` (`BentoCard`), `AppBackdrop`, `KanbanBoard`, `SavedViewsBar`, `ServerPaginationBar`
  - `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`
  - `DropdownMenu`, `RichTextEditor`
  - `ThemeProvider`, `I18nProvider`, `MobileBarContext`

## 2. Package Boundary & Status (`@tuanmjnh/*`)

Packages currently consumed from `package.json`: `@tuanmjnh/tm-data-contracts` (`0.3.0`), `@tuanmjnh/tm-admin-contracts` (`0.2.1`), `@tuanmjnh/tm-core` (`0.6.1`), `@tuanmjnh/tm-mongo` (`0.1.2`), `@tuanmjnh/tm-ai-client` (`0.7.0`), `@tuanmjnh/tm-storage` (`0.2.0`), `@tuanmjnh/tm-auth` (`0.2.0`), `@tuanmjnh/tm-chrome-ai` (`0.3.0`), `@tuanmjnh/tm-utils` (`0.2.0`), `@tuanmjnh/tm-types` (`^0.2.0`).

| Package / Target | Role & Current Reality | Boundary Notes |
| --- | --- | --- |
| `@tuanmjnh/tm-data-contracts` (`0.3.0`) | **Canonical persisted MongoDB collection contract package** shared by `tm-admin` and `tm-site`. Exports `COLLECTION_REGISTRY` (`./registry`), Zod document schemas, enums, and types under `./common`, `./config`, `./navigation`, `./catalog`, `./content`, `./commerce`, and `./types`. | Pure schemas & types only — **never** exports runtime Mongoose models or connections. Verified against `tm-admin` models in `scripts/test-unit.mjs`. See [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md) and `ADR-012`. |
| `@tuanmjnh/tm-admin-contracts` (`0.2.1`) | **Authoritative HTTP v1 API DTO contract package** for `/api/v1/public/*` and `/api/v1/service/*`. Exports Zod schemas, DTOs, `PUBLIC_API_CONTRACT_VERSION`, `FORBIDDEN_PUBLIC_FIELDS`, `assertNoPrivatePublicFields`, `buildPublicMenuTree`, `buildPublicCategoryTree`, `buildLocalizedPath`, and `PublicSitemapEntrySchema`. | Enforced at compile time in all contract-frozen `/api/v1/public/*` and `/api/v1/service/*` routes and verified by `scripts/verify-core.mjs` & `scripts/test-unit.mjs`. See [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md) and `ADR-011`. |
| `@tuanmjnh/tm-core` (`0.6.1`) | Shared pure runtime helpers consumed by both `tm-admin` and `tm-site` (`sanitizePublicHref`, `resolveLocalized`, `normalizeLocalizedRecord`, `clampPagination`, `normalizeRedirectFromPath`, `normalizePhoneDigits`, `calculateOrderLineTotal`, `summarizeOrderLines`, `formatCurrencyAmount`, `formatSeoTitle`). | Pure, framework-agnostic TypeScript helpers; guarantees identical URL sanitization, localization, phone normalization, pagination clamping, and line-total calculation on both sides. |
| `@tuanmjnh/tm-mongo` (`0.1.2`) | Connection manager (`createMongoConnectionManager`) and credential log redactor (`redactMongoUriCredentials`) consumed by `server/db/mongodb.ts`. | **Not** a shared domain model package: all **35** domain Mongoose models live locally in `tm-admin/server/models/*.ts`, and each app owns its own connection lifecycle (`ADR-012`). |
| `@tuanmjnh/tm-ai-client` (`0.7.0`) / `@tuanmjnh/tm-storage` (`0.2.0`) | Shared AI provider & storage adapter clients used inside `tm-admin` server provider runtime. | Configured via encrypted `provider_configs` (`ADR-007`). |
| `@tuanmjnh/tm-utils` (`0.2.0`) / `@tuanmjnh/tm-types` (`^0.2.0`) | Shared pure utilities (Google Maps embed validation/parsing helpers consumed by `lib/mapsEmbed.ts`, AI error parser, origin normalization, and domain constants) and core types. | App-level admin UI DTOs remain in `components/admin/types.ts` and `lib/`. `@tuanmjnh/tm-validators` (incl. `0.4.1` `./cms-schemas` for `nuxt4-cms`) is intentionally excluded as unused by `tm-admin`. |
| `@tuanmjnh/tm-hub-client` | **TM-Hub Control Plane SDK** in `tm-platform`. | **Do not use as the TM-Site → TM-Admin client.** TM-Admin is standalone (`ADR-002`). |

## 3. External TM-Site Integration Rules (Revised `D5`, `ADR-012`, `D3`)

1. `tm-site` is developed and deployed as a **separate repository** with its own independent `@tuanmjnh/tm-mongo` + Mongoose connection lifecycle and local models.
2. Under revised `D5` / `ADR-012`, `tm-site` **may connect directly to the shared MongoDB database** to read allowlisted collections defined in [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md) using canonical contracts from `@tuanmjnh/tm-data-contracts@^0.1.1` and pure helpers from `@tuanmjnh/tm-core@^0.6.1`.
3. `tm-admin`'s versioned HTTP v1 endpoints (`/api/v1/public/*`, `/api/v1/service/*`, validated by `@tuanmjnh/tm-admin-contracts@^0.2.1`) remain preserved as an **optional, independent consumer interface** — never a mandatory runtime dependency for `tm-site`.
4. `tm-site` writes are restricted to the explicit operation allowlist (`inquiries` create-new-ticket; `orders` production checkout remains gated until `D5` order/promotion schema convergence and atomic stock/idempotency invariants pass). Future customer login (`D3`) will use a dedicated identity boundary (`contracts@0.3.0+`) without reading `accounts.passwordHash`. `docs/api/public-api-contract.md` and `docs/api/service-api-contract.md` remain **Historical**.

## 4. App-Managed Providers

- `tm-admin` implements **App-Managed Providers** (stored in MongoDB `provider_configs`, encrypted with AES-256-GCM; on production `TM_PROVIDER_SECRET_KEY` must be configured explicitly — see `ADR-007`, `S-06`).
- [lib/providerCatalog.ts](../../lib/providerCatalog.ts) defines **19 AI Providers** and **16 Infra Providers** (Storage, Stock Media, Google, Email/SMTP, Web Push VAPID; no `infra:tm_hub`).
- See [app-managed-providers.md](./app-managed-providers.md).

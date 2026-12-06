# TM-Platform Shared Packages & Extraction Architecture

> Checked against `tm-admin` source and the `tm-platform/packages/*` directory on 2026-12-06. See [`../audit/MASTER.md`](../audit/MASTER.md) and [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) (Phase A3) for the active TM-Site integration plan.

This document defines the clean modular boundaries inside `tm-admin` so future TM-Site, TM-POS, and satellite apps share pure TypeScript packages without coupling to Next.js internals or Vue/Nuxt legacy packages.

## 1. UI Kit Separation Rule

- Legacy `@tuanmjnh/tm-ui` (Vue 3 / Nuxt) is **never imported** into Next.js/React code (`MASTER.md` §5.2).
- `tm-admin` implements a dedicated React 19 + Tailwind CSS v4 + shadcn/ui + `motion` + `lucide-react` kit under `/components/tm-ui/`:
  - `Page`, `GridList`, `BentoGrid` (`BentoCard`), `AppBackdrop`
  - `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`
  - `DropdownMenu`, `RichTextEditor` (currently custom `contentEditable` + `execCommand` with an `editorPreference` metadata flag; TipTap/TinyMCE packages are not installed yet)
  - `ThemeProvider`, `I18nProvider`, `MobileBarContext`

## 2. Package Boundary & Status (`@tuanmjnh/*`)

Packages currently consumed from `package.json`: `@tuanmjnh/tm-admin-contracts` (`^0.2.0`), `@tuanmjnh/tm-core` (`^0.6.0`), `@tuanmjnh/tm-auth`, `@tuanmjnh/tm-mongo`, `@tuanmjnh/tm-ai-client`, `@tuanmjnh/tm-chrome-ai`, `@tuanmjnh/tm-storage`, `@tuanmjnh/tm-validators`, `@tuanmjnh/tm-utils`, `@tuanmjnh/tm-types`.

| Package / Target | Role & Current Reality | Boundary Notes |
| --- | --- | --- |
| `@tuanmjnh/tm-admin-contracts` (`^0.2.0`) | **Authoritative shared contract package** between `tm-admin` (producer) and external `tm-site` (consumer). Exports Zod schemas, TypeScript DTOs, `PUBLIC_API_CONTRACT_VERSION`, `FORBIDDEN_PUBLIC_FIELDS`, and `assertNoPrivatePublicFields` under `./common`, `./public/v1`, and `./service/v1`. | Enforced at compile time in all 8 contract-frozen `/api/v1/public/*` routes + 3 `/api/v1/service/*` routes and verified at runtime by `scripts/verify-core.mjs`. See [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md) and `ADR-011`. |
| `@tuanmjnh/tm-core` (`^0.6.0`) | Shared pure runtime helpers consumed by both `tm-admin` and `tm-site` (`sanitizePublicHref`, `resolveLocalized`, `clampPagination`, `normalizeRedirectFromPath`). | Pure, framework-agnostic TypeScript helpers; guarantees identical URL sanitization, localization fallback, pagination clamping, and redirect path normalization on both sides. |
| `@tuanmjnh/tm-types` | Shared core types; app-level admin UI DTOs still live locally in `components/admin/types.ts` and `lib/systemConfig.ts`. | Keep public/service DTOs strictly in `@tuanmjnh/tm-admin-contracts`. |
| `@tuanmjnh/tm-utils` | Shared pure utilities; app-specific helpers (`lib/sanitizeHtml.ts`, `lib/barcode.ts`, `lib/csvExport.ts`, `lib/csvImport.ts`) remain in `tm-admin/lib/`. | Pure, browser-safe utilities only. |
| `@tuanmjnh/tm-mongo` | Connection manager (`createMongoConnectionManager`) consumed by `server/db/mongodb.ts`. | **Not** the domain schema package: all **33** domain Mongoose models (including `ModuleSetting`) live locally in `tm-admin/server/models/*.ts` (`DATABASE_AUDIT.md`). |
| `@tuanmjnh/tm-hub-client` | **TM-Hub Control Plane SDK** in `tm-platform`. | **Do not use as the TM-Site → TM-Admin public API client.** TM-Admin is standalone (`ADR-002`); TM-Site talks to TM-Admin, not TM-Hub. |

## 3. External TM-Site Integration Rules (`D3`, `D5`, Phase A3)

1. `tm-site` is developed and deployed as a **separate repository** (Phase A4 lives outside `tm-admin`).
2. `tm-site` consumes `@tuanmjnh/tm-admin-contracts@^0.2.0` and `@tuanmjnh/tm-core@^0.6.0` over HTTP (`TM_ADMIN_PUBLIC_BASE_URL` / server-to-server `X-Service-Key`) — never connect `tm-site` directly to `tm-admin` MongoDB.
3. Future storefront customer login (`D3`) and checkout write endpoints will be versioned in `@tuanmjnh/tm-admin-contracts@0.3.0+` and documented in [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md). `docs/api/public-api-contract.md` and `docs/api/service-api-contract.md` remain **Historical**.

## 4. App-Managed Providers

- `tm-admin` implements **App-Managed Providers** (stored in MongoDB `provider_configs`, encrypted with AES-256-GCM; on production `TM_PROVIDER_SECRET_KEY` must be configured explicitly — see `ADR-007`, `S-06`).
- [lib/providerCatalog.ts](../../lib/providerCatalog.ts) currently defines **19 AI Providers** and **16 Infra Providers** (Storage, Stock Media, Google, Email/SMTP, Web Push VAPID; no `infra:tm_hub`).
- See [app-managed-providers.md](./app-managed-providers.md).

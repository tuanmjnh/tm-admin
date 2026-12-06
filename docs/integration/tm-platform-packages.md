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

Packages currently consumed from `package.json`: `@tuanmjnh/tm-core`, `@tuanmjnh/tm-auth`, `@tuanmjnh/tm-mongo`, `@tuanmjnh/tm-ai-client`, `@tuanmjnh/tm-chrome-ai`, `@tuanmjnh/tm-storage`, `@tuanmjnh/tm-validators`, `@tuanmjnh/tm-utils`, `@tuanmjnh/tm-types`.

| Package / Target | Role & Current Reality | Boundary Notes |
| --- | --- | --- |
| `@tuanmjnh/tm-types` | Shared core types; app-level admin DTOs still live locally in `components/admin/types.ts` and `lib/systemConfig.ts`. | Keep public TM-Site DTOs allowlisted (see Phase A3 `docs/api/TM_SITE_API_CONTRACT.md` once created). |
| `@tuanmjnh/tm-utils` | Shared pure utilities; app-specific helpers (`lib/sanitizeHtml.ts`, `lib/barcode.ts`, `lib/csvExport.ts`, `lib/csvImport.ts`) remain in `tm-admin/lib/`. | Pure, browser-safe utilities only. |
| `@tuanmjnh/tm-mongo` | Connection manager (`createMongoConnectionManager`) consumed by `server/db/mongodb.ts`. | **Not** the domain schema package: all **32** domain Mongoose models live locally in `tm-admin/server/models/*.ts` (`DATABASE_AUDIT.md`). |
| `@tuanmjnh/tm-hub-client` | **TM-Hub Control Plane SDK** in `tm-platform`. | **Do not use as the TM-Site → TM-Admin public API client.** TM-Admin is standalone (`ADR-002`); TM-Site talks to TM-Admin, not TM-Hub. |
| Future TM-Admin Public Client (e.g. `@tuanmjnh/tm-admin-client`, not yet created) | Typed HTTP client for TM-Site BFF to consume TM-Admin `/api/v1/public/*` (and `D3`-approved customer auth) once Phase A3 defines `TM_SITE_API_CONTRACT.md`. | `docs/api/public-api-contract.md` is **Historical**; do not treat it as the final contract. |

## 3. TM-Site Integration Checklist (Blocked until `D3`, `D5` and Phase A3)

1. Decide `D3` (customer authentication between TM-Site and TM-Admin) and `D5` (commerce authority) in [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md).
2. Complete Phase A3 (`docs/api/TM_SITE_API_CONTRACT.md` + allowlist DTO ADR) before building TM-Site BFF callers or extracting a client SDK.
3. TM-Site BFF calls TM-Admin over HTTP (`TM_ADMIN_PUBLIC_BASE_URL` / server-to-server contract) — never connect TM-Site directly to TM-Admin MongoDB.

## 4. App-Managed Providers

- `tm-admin` implements **App-Managed Providers** (stored in MongoDB `provider_configs`, encrypted with AES-256-GCM; on production `TM_PROVIDER_SECRET_KEY` must be configured explicitly — see `ADR-007`, `S-06`).
- [lib/providerCatalog.ts](../../lib/providerCatalog.ts) currently defines **19 AI Providers** and **16 Infra Providers** (Storage, Stock Media, Google, Email/SMTP, Web Push VAPID; no `infra:tm_hub`).
- See [app-managed-providers.md](./app-managed-providers.md).

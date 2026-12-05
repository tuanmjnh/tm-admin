# Nuxt4 CMS → TM-Admin Next.js Conversion & Optimization Blueprint

> **Purpose**: Authoritative technical reference built directly from `d:\Applications\nuxt4-cms` (`v1.3.2`) to guide AI coding agents and engineers converting and optimizing the entire platform into `D:\Applications\tm-admin` (`Next.js 15 App Router + React 19 + TypeScript + MongoDB/Mongoose`).
>
> **How to Use**: Keep this documentation inside `nuxt4-cms/docs/blueprint/`. When working in `tm-admin`, reference these specs alongside `nuxt4-cms` source files to verify business rules, database schemas, cross-module couplings, supporting libraries, components, UI tokens, and interaction flows.
>
> **Last Verified Against Code**: `2026-12-04` (`nuxt4-cms` v1.3.2 & `tm-admin` Next.js 15.4.9)

---

## 1. Document Suite Index

| # | Document | Scope |
|---|---|---|
| 00 | [00-MASTER-BLUEPRINT-INDEX.md](./00-MASTER-BLUEPRINT-INDEX.md) | `nuxt4-cms` verified inventory vs `tm-admin` baseline, bottleneck diagnosis, and 5-phase optimization roadmap |
| 01 | [01-SYSTEM-AND-RUNTIME-ARCHITECTURE.md](./01-SYSTEM-AND-RUNTIME-ARCHITECTURE.md) | `nuxt4-cms` Nitro middleware/plugins/auth/MFA/cache → `tm-admin` Next.js App Router 4-layer server architecture, TM-Hub + TOTP + Passkeys, error contract, and `TM-Site` cache purge |
| 02 | [02-DATABASE-ARCHITECTURE-AND-MODELS.md](./02-DATABASE-ARCHITECTURE-AND-MODELS.md) | Complete 44-model `nuxt4-cms` schema & connection reference → `tm-admin` MongoDB parity (`Inventory`, `ItemSerial`, `Counter`, `Redirect`, `DocumentTemplate`, `Attribute`, `Option`, `Keywords`, `Payment`, `Cart`, `UserSession`, `WebAuthnCredential`, `NotificationTask`, `SystemData`), indexing, and atomic invariants |
| 03 | [03-MODULES-AND-CROSS-MODULE-LINKS.md](./03-MODULES-AND-CROSS-MODULE-LINKS.md) | All 12 business domains (`nuxt4-cms` `server/services/*` & `server/modules/*`), state machines, service extraction plan, and end-to-end cross-module couplings |
| 04 | [04-SUPPORTING-LIBRARIES-AND-TECH-STACK.md](./04-SUPPORTING-LIBRARIES-AND-TECH-STACK.md) | Verified `nuxt4-cms` library usage matrix → `tm-admin` React 19 / Next.js 15 equivalents, `@tuanmjnh/tm-*` platform integration, and bundle hygiene |
| 05 | [05-COMPONENT-AND-STATE-ARCHITECTURE.md](./05-COMPONENT-AND-STATE-ARCHITECTURE.md) | `nuxt4-cms` Composables/Stores/Components reference → decomposing `tm-admin` `AdminWorkspace.tsx` (3,716 lines) and monolithic views into Next.js routes, TanStack Query v5, RHF + Zod, and upgraded `components/tm-ui/` |
| 06 | [06-UI-DESIGN-SYSTEM-AND-INTERACTION-SPEC.md](./06-UI-DESIGN-SYSTEM-AND-INTERACTION-SPEC.md) | Linear Flat Glassmorphism & Bento tokens, strict typography/button rules, desktop & mobile interaction patterns (right-click context menu, long-press `BottomActionSheet`, keyboard shortcuts, `CommandPalette`, POS wedge scanning, optimistic/idempotent UX, WCAG 2.2 AA) |

---

## 2. Verified Baseline Comparison (`nuxt4-cms` Source vs Current `tm-admin`)

| Dimension | `nuxt4-cms` (Verified Source) | Current `tm-admin` (Baseline Snapshot) | Target Optimization |
|---|---|---|---|
| **Runtime & Routing** | Nuxt 4 SPA (`ssr: false`) + Nitro/H3 (`364` handlers in `server/api/**/*.ts`) | Next.js 15.4.9 App Router (`app/(admin)/[section]/page.tsx`) + Route Handlers (`app/api/**/route.ts`) | Keep App Router; split monolithic client workspace into per-route Server/Client segments |
| **Backend Layering** | `server/api` → `server/services` (`29` services) + `server/modules` (`totp`, `webauthn`, `shipping`) → `server/models` (`44` models) | Business logic embedded directly inside `app/api/**/route.ts` (e.g. `orders/route.ts` 362 lines, `purchasing/[id]/receive/route.ts` 320 lines); **no `server/services/` layer** | **Critical refactor**: Extract `server/services/` & shared domain helpers so API routes only parse, validate, authorize, and serialize |
| **Database & Models** | `44` models + `Schemas.ts` + optional History & Notification MongoDBs + Firestore/FCM | `31` models (`Account`, `Order`, `Product`, `StockMovement`, `PurchaseOrder`, `Quotation`, `ShippingCarrier`, `Shipment`, `Warehouse`, `Supplier`, `Customer`, `CustomerSegment`, `FinanceTransaction`, `Staff`, `Attendance`, `Payroll`, `Post`, `StaticPage`, `Category`, `MenuItem`, `MediaAsset`, `Inquiry`, `Notification`, `AuditLog`, `Role`, `SystemConfig`, `Company`, `Language`, `Promotion`, `ProviderConfig`, `RevokedSession`) | **Critical schema parity**: Add `Inventory`, `ItemSerial`, `Counter`, `Attribute`, `Option`, `Keywords`, `DocumentTemplate`, `Redirect`, `Payment`, `Cart`, `UserSession`, `WebAuthnCredential`, `NotificationTask`, `SystemData` |
| **Inventory Accounting** | Materialized `Inventory` (`itemId + variantId + warehouseId`) with `quantityOnHand`, `quantityReserved`, `binLocation`, and `InventoryTransaction` audit trail | Recomputes per-warehouse balances in memory by scanning all `StockMovement` documents (`/api/inventory/balances`); stock lives only on `Product.stock` | **High-priority optimization**: Materialize `Inventory` collection + atomic `$inc` & `quantityReserved` so balance queries are $O(1)$ indexed reads |
| **Code Generation** | Atomic `Counter` collection (`generateCodeCounter('ORD', 'order', 'YYMMDD', 6)`) | Ad-hoc `Date.now().slice(-4)` or random suffixes in route handlers (collision risk under concurrency) | **Must fix**: Port `Counter` atomic sequence generator |
| **Pagination** | Cursor pagination (`mongoService.getPaginationList`) + keyset queries | Hardcoded `.limit(200)` / `.limit(300)` / `.limit(500)` returning full arrays | **Must fix**: Standardize `{ items, nextCursor, totalCount }` cursor pagination |
| **Auth & MFA** | JWT + `UserSession` device tracking + TOTP 2FA (`otplib`) + WebAuthn Passkeys (`@simplewebauthn/server`) + `SystemRoute` RBAC | `scrypt` + HMAC-SHA256 memory Bearer + `RevokedSession` + TM-Hub SSO adapter + 14-module × 5-action RBAC (`server/policies/permissions.ts`) | Keep TM-Hub SSO & memory-only Bearer; **port TOTP 2FA, Passkeys, and `UserSession` device management** |
| **Frontend Workspace** | `94` pages, `193` components, `66` composables, `23` Pinia stores (lazy per-route fetch) | `AdminWorkspace.tsx` (3,716 lines) fires **`Promise.all` across 22 `/api/*` endpoints on mount** and prop-drills all state into monolithic 500–2,420 line `*View.tsx` components | **Critical frontend refactor**: Replace with Next.js per-route layouts, TanStack Query v5, Zustand (POS/UI), and modular `features/*/` components |
| **Rich Text & Media** | Real `@tiptap/vue-3` + `tinymce` + custom image/gallery/YouTube nodes + Cloudinary Admin API | Custom `contentEditable` + `document.execCommand` inside `RichTextEditor.tsx` (715 lines); regex-based `sanitizeRichHtml` | **Upgrade**: Integrate `@tiptap/react` v3 + `isomorphic-dompurify` + real Cloudinary/R2/S3 signed uploads |
| **External Integrations** | `ShippingCarrier` (Viettel Post, VNPost, SPX Express), `Connect` (Google Gmail/Drive/Sheets), `Notification` (Web Push + FCM), `TM-Site` cache purge plugin | `ProviderConfig` (AES-256-GCM, 19 AI + 9 Infra providers), `ShippingCarrier` + webhook HMAC verification, `Company` + `SystemConfig` split, OpenAPI 3.1 + `/api/v1/public/*` + `/api/v1/service/*` | Keep `tm-admin` superior `ProviderConfig` AES-256-GCM & `/api/v1/*` contracts; complete real carrier adapters, Web Push/FCM delivery, and Gmail/Sheets import |

---

## 3. Core Anti-Patterns to Eliminate in `tm-admin`

1. **The 22-Endpoint Boot Waterfall (`AdminWorkspace.tsx` lines 364–414)**: Loading 22 collections simultaneously on initial render causes slow TTI, unnecessary MongoDB scans, and stale cross-tab state.
2. **God Components (`AdminWorkspace.tsx` 3,716 lines, `ProductsView.tsx` 2,420 lines, `InventoryView.tsx` 1,587 lines)**: Mixing layout shell, 20+ modals, CSV import, barcode printing, and raw `apiFetch` calls inside single `.tsx` files blocks code splitting and unit testing.
3. **Fat API Route Handlers (`app/api/**/route.ts`)**: Cross-module side effects (Order → Stock → Customer → Finance → Audit) are duplicated or tightly coupled inside HTTP route handlers instead of reusable `server/services/*.service.ts` modules.
4. **Full-Scan Ledger Aggregation (`/api/inventory/balances`)**: Reading all `StockMovement` documents into Node.js RAM degrades linearly ($O(N)$) as data grows and lacks `quantityReserved`.
5. **Simulated Rich Editor & Regex Sanitization**: `document.execCommand` is deprecated and breaks structured tables/embeds; regex HTML sanitization risks XSS edge cases compared to `isomorphic-dompurify`.
6. **Missing Enterprise Modules from `nuxt4-cms`**: TOTP 2FA, WebAuthn Passkeys, `UserSession` device management, `Inventory` per-warehouse reservation, `ItemSerial` IMEI tracking, `supplierPrices[]`, `Attribute`/`Option`/`Keywords`, `DocumentTemplate`, `Redirect` (301 SEO), and `NotificationTask` (Web Push + FCM).

---

## 4. Phased Conversion & Optimization Roadmap

```mermaid
flowchart LR
  P1["Phase 1: Backend Foundation\nserver/services, Counter, Error Contract, Cache"] --> P2["Phase 2: DB & Core Parity\nInventory, ItemSerial, Variant Order/PO, Redirect, Template"]
  P2 --> P3["Phase 3: Frontend Deconstruction\nSplit AdminWorkspace, TanStack Query, React Hook Form + Zod"]
  P3 --> P4["Phase 4: Advanced Modules & Libs\nTipTap v3, Recharts, dnd-kit, Barcode/QR, TOTP/Passkeys"]
  P4 --> P5["Phase 5: UX Polish & Hardening\nContext Menus, BottomActionSheet, Keyboard/POS, Contract Tests"]
```

- **Phase 1 — Backend Architecture & Foundations**: Introduce `server/services/`, `Counter` atomic codes, unified `ApiError` (`statusMessage` i18n key + `requestId`), RAM TTL caches with invalidation, and cursor pagination utility.
- **Phase 2 — Database & Domain Parity**: Add `Inventory`, `ItemSerial`, `Attribute`, `Option`, `Keywords`, `DocumentTemplate`, `Redirect`, `Payment`, `Cart`, `UserSession`, `WebAuthnCredential`, `NotificationTask`, `SystemData`; upgrade `Order`/`PurchaseOrder`/`Quotation` to support `variantId`/`variantSku` and `warehouseId`.
- **Phase 3 — Frontend Shell & State Refactor**: Decompose `AdminWorkspace.tsx` into `app/(admin)/layout.tsx` + route-level feature modules (`features/*/`), replace the 22-API `Promise.all` with TanStack Query v5 + cursor infinite lists, and standardize forms with React Hook Form + Zod v4.
- **Phase 4 — Supporting Libraries & Security Parity**: Upgrade `RichTextEditor` to `@tiptap/react` v3, HTML sanitization to `isomorphic-dompurify`, charts to Recharts, DnD to `@dnd-kit`, Excel/Print to `exceljs` + `react-to-print`, and port TOTP + WebAuthn Passkeys.
- **Phase 5 — Interaction & Visual Polish**: Enforce all `tm-admin` `AGENTS.md` / `UI_ARCHITECTURE_GUIDE.md` standards (dual `list`/`grid` views, desktop right-click + mobile long-press `BottomActionSheet`, `AppPasswordInput`, `ConfirmModal`, WCAG 2.2 AA, and `pnpm run check:all` verification).

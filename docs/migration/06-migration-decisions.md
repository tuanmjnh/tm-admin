# 06 — Architecture & Migration Decisions (ADR Log)

## ADR-01: React-Native `tm-ui` Shell Replacing `@nuxt/ui`
- **Decision**: Built native React + Tailwind CSS v4 components (`Page`, `BentoGrid`, `ResponsiveSlideover`, `ResponsiveModal`, `DropdownMenu`, `QuickSettingsSlideover`) rather than porting Vue/Nuxt UI abstractions.
- **Rationale**: Eliminates framework impedance, enforces zero-pill metadata & tabular-numeral readability, and supports full dual-theme customization (`light`/`dark`/`system`, 6 accent palettes, density, font scale, glass surface toggle).

## ADR-02: Strict Separation of `Company` and `SystemConfig` Domains
- **Decision**: Kept `companies` (brand/legal/contact profile) and `system_configs` (localization, date/time, multi-currency, website publishing flags) as distinct MongoDB collections and API scopes.
- **Rationale**: Aligns with Spec §6.10 so TM-Site can consume public company identity independently of internal runtime settings.

## ADR-03: Account-Based Routing & Memory-Only Bearer Sessions
- **Decision**: Unified sign-in at `/login` routes users automatically by role (`admin`/`staff` → `/`, `customer` → `/portal`, `supplier` → `/supplier`). Custom session Bearer tokens are kept strictly in React memory with server-side `jti` revocation and `/api/auth/refresh` rotation, alongside the server-only TM-Hub SSO adapter (`/api/auth/hub-callback`).
- **Rationale**: Prevents token theft via browser storage, ensures fail-closed behavior when TM-Hub is unconfigured/unavailable, and removes static portal shortcuts from the Admin sidebar.

## ADR-04: Public vs. Authenticated Service API Separation
- **Decision**: Split external integration APIs into public read-only `/api/v1/public/*` (gated by `publishToWebsite` + rate limiting) and authenticated `/api/v1/service/*` (`summary`, `catalog`, `orders` requiring `X-Service-Key` or an `admin` Bearer session).
- **Rationale**: Enables safe headless TM-Site and ERP synchronization without ever exposing draft content, internal costs, or admin data publicly.

## ADR-05: Idempotent Maintenance & Non-Destructive Operations
- **Decision**: Implemented `/api/system/maintenance` with read-only collection audits, `dry_run_check`, idempotent `recalc_stock_status`, and non-overwriting `ensure_base_docs`, strictly prohibiting destructive seed resets on production data.
- **Rationale**: Aligns with Spec §10 for safe migration rehearsal and operational recovery.

## ADR-06: Atomic Stock Mutations, Order Idempotency & Cross-Module Ledger Sync
- **Decision**: Enforced conditional atomic MongoDB updates (`findOneAndUpdate` with `stock: { $gte: qty }`) across orders, product adjustments, and warehouse stock movements, backed by `X-Idempotency-Key` deduplication on `POST /api/orders`, automatic stock restoration on order cancellation, idempotent cashbook/ledger synchronization on paid orders and received purchase orders, and atomic supplier payable settlement (`pending` → `completed` clamping `Supplier.debtBalance >= 0`) alongside server-side rich HTML sanitization on products, posts, and static pages.
- **Rationale**: Prevents race-condition negative stock, duplicate POS checkouts, double-settled supplier payables, unsafe HTML persistence, and accounting drift between Commerce, Inventory, Purchasing, Promotions, and Finance modules.

## ADR-07: Server-Side Workspace RBAC & Memory-Only Client Auth Propagation
- **Decision**: Enforced `requireWorkspacePermission(req, module, action, requestId)` across 100% of Admin Workspace API routes and routed all client admin `/api/*` requests through `lib/apiClient.ts` (`apiFetch`), which attaches the active Bearer token solely from in-memory state synced with `AuthProvider`.
- **Rationale**: Guarantees fail-closed `401`/`403` module-and-action access control in production (as soon as an administrator is claimed or `ADMIN_PASSCODE` / TM-Hub SSO / `ENFORCE_WORKSPACE_AUTH=true` is configured), always rejects forged or low-privilege Bearer tokens even during first-run setup preview, and eliminates browser-storage token exposure.

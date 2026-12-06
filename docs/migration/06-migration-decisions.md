# 06 — Architecture & Migration Decisions (ADR Log)

> **Historical migration log (partly superseded).** Active architecture decisions live in [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-001`–`ADR-009`) and [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md).

## ADR-01: React-Native `tm-ui` Shell Replacing `@nuxt/ui`
- **Decision**: Built native React + Tailwind CSS v4 components (`Page`, `BentoGrid`, `ResponsiveSlideover`, `ResponsiveModal`, `DropdownMenu`, `QuickSettingsSlideover`) rather than porting Vue/Nuxt UI abstractions.
- **Rationale**: Eliminates framework impedance, enforces zero-pill metadata & tabular-numeral readability, and supports full dual-theme customization (`light`/`dark`/`system`, 6 accent palettes, density, font scale, glass surface toggle).

## ADR-02: Strict Separation of `Company` and `SystemConfig` Domains
- **Decision**: Kept `companies` (brand/legal/contact profile) and `system_configs` (localization, date/time, multi-currency, website publishing flags) as distinct MongoDB collections and API scopes.
- **Rationale**: Aligns with Spec §6.10 so TM-Site can consume public company identity independently of internal runtime settings.

## ADR-03: Account-Based Routing & Memory-Only Bearer Sessions
> **Superseded in part (2026-12-06).** There is no TM-Hub SSO adapter and no `/api/auth/hub-callback` route: authentication is standalone (scrypt + HMAC session over MongoDB `accounts`). The routing half of this decision still holds. See `../audit/API_SECURITY_AUDIT.md` §2 for the implemented behaviour.
- **Decision**: Unified sign-in at `/login` routes users automatically by role (`admin`/`staff` → `/`, `customer` → `/portal`, `supplier` → `/supplier`). Custom session tokens are kept strictly in React memory with server-side `jti` revocation and `/api/auth/refresh` rotation. A `httpOnly` session cookie (`tm_admin_session`) is also set, so the "memory-only" wording describes the client storage rule, not the transport.
- **Rationale**: Prevents token theft via browser storage, keeps the auth boundary fail-closed without any external identity provider, and removes static portal shortcuts from the Admin sidebar.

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
> **Superseded in part (2026-12-06).** `ADMIN_PASSCODE`, TM-Hub SSO and `ENFORCE_WORKSPACE_AUTH` do not exist; the guards deny by default with no bypass flag, so there is no "first-run setup preview" and no configuration switch. `requireWorkspacePermission` guards 68 of the 99 route handlers (121 call sites), not 100% of routes: the unguarded ones are public, health, media, webhook, service-key or portal routes. See `../audit/API_SECURITY_AUDIT.md` §3.3.
- **Decision**: Enforced `requireWorkspacePermission(req, module, action, requestId)` on every Admin Workspace API route and routed all client admin `/api/*` requests through `lib/apiClient.ts` (`apiFetch`), which attaches the active Bearer token from in-memory state synced with `AuthProvider`.
- **Rationale**: Guarantees fail-closed `401`/`403` module-and-action access control, always rejects forged or low-privilege tokens, and eliminates browser-storage token exposure.

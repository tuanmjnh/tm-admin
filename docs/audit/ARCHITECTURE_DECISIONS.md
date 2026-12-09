# Architecture Decision Records

> Scope: the decisions this repository already lives by, written down with the evidence that proves them.
> Basis: source and documents updated through 2026-12-08 (`tm-admin`, 35 Mongoose models, shared service layer, `@tuanmjnh/tm-data-contracts@0.1.1`). Each ADR is `Verified` against source unless it says otherwise.
> Related: [`MASTER.md`](./MASTER.md) §5 (immutable rules), [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) (`D0`…`D7`), [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md), [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md), [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md), [`../architecture/MODULE_REGISTRY.md`](../architecture/MODULE_REGISTRY.md), [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md).
> `D1` (`A`), `D2` (`B`), `D4` (`B`), and `D5` (revised 2026-12-08: shared MongoDB with independent app runtimes) are folded into ADR-006, ADR-010, ADR-011, and ADR-012. `D3` (external `tm-site` storefront customer sign-in) remains deferred to the separate `tm-site` project (`contracts@0.3.0+`).

## How to read this file

| Field | Meaning |
|---|---|
| Status | `Accepted` (in force and implemented), `Accepted with open questions` |
| Context | The situation that forced a choice |
| Decision | The rule a change must obey |
| Consequences | What follows, including the cost accepted |
| Evidence | Files that prove the decision is implemented |
| Open | Decisions elsewhere that would amend it |

Add a new ADR instead of editing an accepted one; when a decision changes, mark the old one `Superseded by ADR-0xx` and keep it.

---

## ADR-001 — `tm-admin` is TM-Admin; `nuxt4-cms` is a read-only reference

**Status**: Accepted (2026-12-06, `D0 = B`, `D6 = A`)

**Context**: Two codebases exist: this one (Next.js 15 + React 19, 99 route handlers, 32 models, no service layer) and `nuxt4-cms` (Nuxt 4 + Nitro, 369 handlers, 44 models, 29 services). The 2026-12-05 comparison recommended Nuxt-first; the owner reversed it on business grounds.

**Decision**: All feature, schema and API work happens here. `nuxt4-cms` is read for domain rules, richer schema and service behaviour, and is ported per module. No commit is made to it.

**Consequences**: Parity is scheduled per module and never gates A1. The 19 Nuxt-only models and 29 services are reference designs. The docs snapshot in [`../reference/nuxt4-cms/`](../reference/nuxt4-cms/) is the readable copy and may drift from the checkout.

**Evidence**: [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) `D0`, `D6`; [`DIRECTION_COMPARISON.md`](./DIRECTION_COMPARISON.md) §2–§4.

**Open**: nothing.

---

## ADR-002 — Identity is standalone: own accounts, own sessions, no external IdP

**Status**: Accepted

**Context**: Earlier documentation described TM-Hub SSO, `/api/auth/hub-callback`, `ADMIN_PASSCODE` and a first-run setup page. None of that exists in the code.

**Decision**: Accounts live in this application's MongoDB `accounts` collection; passwords are scrypt-hashed; a successful sign-in mints an HMAC-SHA256 token returned in the body and set as an HttpOnly cookie. Exactly four auth routes exist: `/api/auth/{login,logout,me,refresh}`. There is no self-registration and no setup route, so an account must be seeded or bootstrapped from `SEED_*`.

**Consequences**: TM-Admin can start and authenticate with its own database alone. Signing requires `AUTH_SESSION_SECRET` ≥ 32 characters in production, and the process fails closed without it. Removing a leaked account is an admin action, not an IdP action.

**Evidence**: [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §2–§4, §8; `server/auth/session.ts`; `app/api/auth/*`.

**Open**: `D3` (how TM-Site authenticates customers) will add a second audience or a shared identity layer; it does not change the workspace contract.

---

## ADR-003 — MongoDB is the single system of record; there is no service layer

**Status**: Accepted

**Context**: 32 Mongoose models and 99 route handlers, no `services/` directory.

**Decision**: Route handlers call model factories (`getXModel(conn)`) directly, on the connection returned by the `getMongoConnection()` singleton in `server/db/mongodb.ts`. No second store, cache or queue is authoritative.

**Consequences**: Business rules live in route handlers and in `server/validation/schemas.ts`, so a rule that two routes share must be extracted deliberately rather than inherited from a service. The singleton caches the connection globally, probes loopback targets with a 400 ms TCP check and a 60 s cooldown, and caps the pool at 10 connections (3 when a serverless detector is set). A MongoDB outage degrades every data route to 503, not to stale data.

**Evidence**: `server/db/mongodb.ts`; `server/models/*.ts` (32 files, each exporting a `getXModel(conn)` factory); `docs/audit/DATABASE_AUDIT.md`.

**Open**: `D5` (commerce authority) confirms this for TM-Site; it does not change it for the admin.

---

## ADR-004 — The client may not reach the server layer

**Status**: Accepted

**Context**: A single Next.js tree contains both React components and Mongoose models, so an accidental import would ship database code or secrets to the browser.

**Decision**: Files under `app/` (excluding `app/api/`), `components/` and `lib/` must not import `@/server/*` or `mongoose`, must not import `node:crypto`, and must not read `process.env.MONGODB_URI`, `TM_HUB_APP_SECRET`, `ADMIN_PASSCODE` or `TM_ADMIN_SERVICE_KEY`. Enforcement is the `check:boundary` script, part of the mandatory gate.

**Consequences**: Every client need goes through an `/api/*` route. The enforced check is a regex scan, so a re-export chain or a dynamic `import()` is not caught; review still matters.

**Evidence**: `scripts/check-client-boundary.mjs`; `AGENTS.md` §5.2; [`../TESTING.md`](../TESTING.md) §2.

**Open**: nothing.

---

## ADR-005 — Authorisation is evaluated on the server from the `roles` collection

**Status**: Accepted

**Context**: Five base roles (`root`, `admin`, `staff`, `customer`, `supplier`) plus dynamic role codes stored in the `roles` collection.

**Decision**: Every protected route calls a guard (`requireWorkspacePermission`, `requirePermission`, `requireRootUser`, `requireAdminOrServiceKey`, `requireAuthenticatedUser`). The matrix is derived from the account's `role` + `roleCodes` and the `roles` collection, cached 15 s, and only `root` may permanently delete. A `customer` or `supplier` account has no workspace module access and is redirected to `/portal` or `/supplier`.

**Consequences**: Sidebar visibility (`lib/adminRbac.ts`) and API enforcement read the same module/action constants, so they can be compared — and where they disagree, the API is authoritative and the UI is the bug. Hiding a control is never a security boundary. An RBAC role write must invalidate the cache; skipping that leaves a 15 s window.

**Evidence**: `server/policies/permissions.ts`; `server/auth/guard.ts`; `server/models/Role.ts`; `lib/adminRbac.ts`; [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §5, §7.

**Resolved 2026-12-06 (`F-09`)**: `requireAdminUser` (`root` or `admin` only) now guards `/api/accounts`, `/api/accounts/[id]` (`PATCH`; `DELETE` remains `requireRootUser`), `/api/system/maintenance`, `/api/system/migrate` (preserving root-only `mode === 'apply'`), and `PATCH /api/settings/modules` so a `staff` user holding the `settings` permission can no longer access account or system control-plane routes.

---

## ADR-006 — Portal identities bind to business records by code string

**Status**: Accepted 2026-12-06 (`D1 = A`, `D2 = B`)

**Context**: A portal account must resolve to exactly one customer or supplier. The models offer no foreign key between `accounts` and `customers`/`suppliers`.

**Decision**: `Account.linkedEntityCode` (a plain string, uppercased on write) is matched against `Customer.customerCode` or `Supplier.supplierCode`. The three portal `my-*` routes resolve the business record from the session account id or this code only; the account email is not a lookup key (`S-14`, removed 2026-12-06).

**Consequences**:

- Referential integrity is not enforced: an account can point at a code that does not exist, and `linkedEntityCode` has no index although every portal query filters on it.
- Multiple accounts may share one code, which is what makes several supplier contacts possible without a `SupplierContact` collection (confirmed by `D2 = B`, 2026-12-06).
- An early email fallback let an account whose email equalled a customer's or supplier's email read that party's documents. Removed on 2026-12-06 (`S-14`, A1-T9); the removal is `Partially verified` — read from source, not exercised against a running app.

**Evidence**: `server/models/Account.ts`; `server/models/Customer.ts`; `server/models/Supplier.ts`; `app/api/v1/portal/my-{orders,quotations,purchase-orders}/route.ts`.

**Resolved 2026-12-06**: `D1 = A` — a customer record needs no login, and no `Customer.userId` is introduced (the field does not exist; `hubUserId` is the optional link). `D2 = B` — several supplier contacts are several `Account` rows sharing one `linkedEntityCode`, with no `SupplierContact` collection.

**Nothing is open under this ADR**: the email fallback was removed (`S-14`, A1-T9) and `accounts.linkedEntityCode` is indexed (`A1-T10`) as of 2026-12-06. Both changes are `Verified` in source and `Not tested` at runtime; the index was not confirmed with `explain()` on a live database.

---

## ADR-007 — Provider credentials are encrypted at rest, not stored in the environment

**Status**: Accepted

**Context**: AI, storage, email and push providers each need a secret; the admin configures them in Settings → Providers at runtime.

**Decision**: Provider credentials are stored in `provider_configs` encrypted with AES-256-GCM (`v1:iv:tag:data`), keyed by `TM_PROVIDER_SECRET_KEY`. Provider *lists* in `.env.example` are fallbacks, not requirements; `CLOUDINARY_URL` is the one provider variable the code reads directly.

**Consequences**: Rotating `TM_PROVIDER_SECRET_KEY` without re-encrypting makes stored credentials unreadable. If the key is unset the code falls back to `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI`, so rotating whichever was in effect has the same effect. The environment never needs to hold provider secrets for the app to work.

**Evidence**: `server/providers/runtime.ts`; `server/models/ProviderConfig.ts`; [`../ENVIRONMENT.md`](../ENVIRONMENT.md) §2–§4; [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) §6.

**Open**: nothing.

---

## ADR-008 — Auth fails closed; a broken configuration must not authenticate anyone

**Status**: Accepted (2026-12-06)

**Context**: Two failure modes were open: a signing key derived from `MONGODB_URI` (rotating the database password silently invalidated or weakened sessions), and a revocation lookup that treated a database error as "not revoked".

**Decision**: In production, a missing or short `AUTH_SESSION_SECRET` throws instead of falling back. If the persistent revocation lookup throws, the session is treated as revoked.

**Consequences**: During a MongoDB outage every authenticated request returns 401 rather than accepting a possibly revoked token; the availability cost is accepted for the security gain. Development keeps a stable per-checkout derived key so restarts do not log a developer out.

**Evidence**: `server/auth/session.ts` (`getSigningKey`, `isJtiRevokedPersistent`); [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §3.1, §4; findings `F-03`, `F-04`, `S-02` in [`API_SECURITY_AUDIT.md`](./API_SECURITY_AUDIT.md).

**Open**: nothing. Runtime behaviour of the fail-closed paths is `Not tested` — no live sign-in has been performed.

---

## ADR-009 — API routes run on the Node.js runtime

**Status**: Accepted

**Context**: The app depends on Mongoose, `node:crypto` (scrypt, HMAC, AES-GCM), `node:net` (loopback probe) and `server-only`.

**Decision**: Route handlers declare `export const runtime = 'nodejs'`. No handler depends on the edge runtime.

**Consequences**: Deployment must provide a Node process (`next start`, Netlify's Next plugin, or OpenNext on Workers with Node compatibility). The OpenNext path is configured (`open-next.config.ts`, `pages:build`/`preview`/`deploy` scripts) but has never been exercised, so Workers compatibility is `Not tested`, not assumed.

**Evidence**: `app/api/health/route.ts`, `app/api/ready/route.ts` (`runtime = 'nodejs'`); `server/db/mongodb.ts` (`node:net`); `server/auth/session.ts` (`node:crypto`); [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) §9.

**Open**: a future Workers deployment needs its own verification before it is claimed to work.

---

## ADR-010 — Tenant-scoped Module Registry enforces module availability on the server

**Status**: Accepted (2026-12-06, `D4 = B`)

**Context**: Workspaces need to enable or disable optional business modules (POS, shipping, purchasing, finance, CMS, HR, etc.) without deleting data or maintaining per-client code forks. Sidebar visibility alone is not a security boundary (`MASTER.md` §5.5).

**Decision**: Store module enablement in an additive, migration-free `module_settings` collection (`server/models/ModuleSetting.ts`, model #33) scoped by `(tenantCode, moduleKey)` with a unique compound index. Resolve per-tenant maps in `server/modules/registry.ts` (15 s TTL cache keyed by `tenantCode`, defaulting missing keys to enabled), permanently lock core modules (`dashboard`, `settings`, `workspace_settings`) ON, and enforce `isModuleEnabledForTenant(moduleName)` inside both `requireWorkspacePermission` and `requirePermission` in `server/auth/guard.ts` (returning HTTP `403` with `code: 'MODULE_DISABLED'`). Expose management via `GET/PATCH /api/settings/modules` (`PATCH` gated by `requireAdminUser`) and sync the admin navigation shell (sidebar, rail flyouts, mobile drawer, `⌘K` Command Palette).

**Consequences**: Disabling a module blocks all API calls for that module across every role until re-enabled from `Settings → Modules`. Core settings and dashboard routes cannot be disabled, preventing admin lockout. Multi-instance deployments inherit the same 15 s cache convergence window as RBAC (`S-12`).

**Evidence**: `lib/moduleRegistry.ts`; `server/models/ModuleSetting.ts`; `server/modules/registry.ts`; `server/auth/guard.ts`; `app/api/settings/modules/route.ts`; `components/admin/views/ModuleRegistryPanel.tsx`; [`../architecture/MODULE_REGISTRY.md`](../architecture/MODULE_REGISTRY.md).

**Open**: nothing.

---

## ADR-011 — Public and Service v1 APIs use explicit DTO allowlists validated by shared npm contracts

**Status**: Accepted (2026-12-06; **amended by ADR-012 on 2026-12-08** — HTTP v1 API remains active and allowlisted as an optional consumer interface, no longer the sole allowed transport for `tm-site`)

**Context**: Public and service HTTP consumers must never receive raw Mongoose documents or ad-hoc JSON shapes that risk leaking internal cost, margin, supplier, or secret fields or causing silent schema drift between producer and consumer.

**Decision**: Every `/api/v1/public/*` and `/api/v1/service/*` route handler builds its response from an explicit field allowlist typed against `@tuanmjnh/tm-admin-contracts@^0.2.1` (`./public/v1`, `./service/v1`) and normalized with shared helpers from `@tuanmjnh/tm-core@^0.6.1` (`sanitizePublicHref`, `resolveLocalized`, `clampPagination`, `normalizeRedirectFromPath`, `normalizePhoneDigits`). No raw Mongoose document is ever returned, and automated contract tests in `scripts/verify-core.mjs` and `scripts/test-unit.mjs` assert both Zod schema conformance and `assertNoPrivatePublicFields` (`FORBIDDEN_PUBLIC_FIELDS`).

**Consequences**: Any breaking change to a public or service v1 payload requires a coordinated version bump in `@tuanmjnh/tm-admin-contracts`. Under `ADR-012`, `tm-site` is no longer forced to call these HTTP routes for every storefront read, but these endpoints remain preserved and backward-compatible for external consumers and diagnostics. Two special lookup routes (`/api/v1/public/orders/lookup`, `/api/v1/public/supplier/orders`) follow the documented `S-08` interim risk posture until `contracts@0.3.0+`.

**Evidence**: `app/api/v1/public/{bootstrap,branding,push-config,products,pages,posts,redirects,inquiries}/route.ts`; `app/api/v1/service/{summary,catalog,orders}/route.ts`; `scripts/verify-core.mjs`; `scripts/test-unit.mjs`; [`../api/TM_SITE_API_CONTRACT.md`](../api/TM_SITE_API_CONTRACT.md).

**Open**: `D3` (storefront customer sign-in) will extend `@tuanmjnh/tm-admin-contracts` in `0.3.0+` when the separate `tm-site` project requires it.

---

## ADR-012 — Shared MongoDB with independent app runtimes and canonical `@tuanmjnh/tm-data-contracts`

**Status**: Accepted (2026-12-08; supersedes the HTTP-only MongoDB restriction in 2026-12-06 `D5`)

**Context**: Requiring `tm-site` to fetch every storefront catalog, content, and navigation payload over HTTP from `tm-admin` coupled storefront availability and latency to the admin deployment. At the same time, sharing MongoDB without formal collection schemas, ownership boundaries, and privacy allowlists risks schema drift and accidental exposure of sensitive admin data.

**Decision**:
1. `tm-admin` and `tm-site` operate as independent applications that may connect directly to the same MongoDB database, each managing its own `@tuanmjnh/tm-mongo` / Mongoose connection lifecycle, local models, repositories, services, and API routes.
2. `@tuanmjnh/tm-data-contracts` (`^0.1.1`) is the canonical contract package for all shared MongoDB collection document shapes, enums, and `COLLECTION_REGISTRY` metadata. Shared packages never export runtime Mongoose models or shared connection singletons.
3. Collection read/write authority and sensitive-field exclusions are strictly governed by [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md): `tm-admin` is the primary administrative owner of catalog, content, navigation, config, inventory, and internal backoffice collections; `tm-site` reads only allowlisted shared collections via public-safe projections and writes only permitted operations (`inquiries` create-new-ticket; `orders` checkout gated behind `D5` schema convergence and atomic stock/idempotency controls).
4. `tm-admin` preserves all `/api/v1/public/*` and `/api/v1/service/*` endpoints (`ADR-011`) as an independent consumer interface and ensures order readers (`server/services/orderService.ts`, `/api/v1/public/orders/lookup`, `/api/v1/service/orders`) accept both `OrderAdminDoc` and `OrderSiteCompatDoc` shapes.
5. MongoDB URIs and credentials stay strictly server-side (`ADR-004`, `check:boundary`) and are redacted from logs via `redactMongoUriCredentials` (`@tuanmjnh/tm-mongo@^0.1.2`).

**Consequences**: Every change to a shared collection schema must remain backward-compatible with `@tuanmjnh/tm-data-contracts` and pass automated model↔contract parity tests in `scripts/test-unit.mjs`. Production direct-checkout writes from `tm-site` remain disabled until the open `D5` sub-decision on canonical `orders` & `promotions` write fields and transactional stock reservation is resolved.

**Evidence**: [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) (`D5` revised 2026-12-08); [`../architecture/DATA_OWNERSHIP_MATRIX.md`](../architecture/DATA_OWNERSHIP_MATRIX.md); `server/models/MenuItem.ts`; `server/services/orderService.ts`; `server/db/mongodb.ts`; `app/api/v1/public/bootstrap/route.ts`; `scripts/test-unit.mjs`.

**Open**: Final owner sign-off on `orders` field convergence (`OrderAdminDoc` vs `OrderSiteCompatDoc`) and `promotions` DB lookup before enabling `tm-site` production checkout writes.

---

## Amendments waiting on owner decisions

| Decision | Would amend | Effect |
|---|---|---|
| `D3` | ADR-002 / ADR-011 | Deferred to external `tm-site` project (`contracts@0.3.0+`): storefront customer sign-in audience/token propagation when `tm-site` adds customer login |
| `D5` (checkout sub-decision) | ADR-012 | Converge `tm-site` checkout write fields (`orders` & `promotions`) and prove transactional stock/idempotency before enabling `tm-site` production checkout |

`D1` (`A`), `D2` (`B`), `D4` (`B`), and `D5` (shared MongoDB with independent app runtimes, revised 2026-12-08) have been answered and folded into ADR-006, ADR-010, ADR-011, and ADR-012.

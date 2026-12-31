# TM-Admin --- Nuxt 4 to Next.js Migration & Product Build Specification

> **Historical document (`MASTER.md` §8).** Do not use this file as a direct implementation checklist: the active roadmap is [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) (`A1`–`A5`), and the current screen/module specs live in [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) and [`../audit/MASTER.md`](../audit/MASTER.md).
>
> **Priority #1 implementation document --- complete TM-Admin before TM-Site**
>
> Version: 1.0\
> Date: 2026-11-24\
> Source repository: https://github.com/tuanmjnh/nuxt4-cms\
> Shared packages: https://github.com/tuanmjnh/tm-platform\
> IAM/infrastructure reference: https://github.com/tuanmjnh/tm-hub

------------------------------------------------------------------------

## 1. Product goals

TM-Admin is an independent comprehensive administration app migrated from `nuxt4-cms` to Next.js/React.

TM-Admin must: - Provide a client-heavy Admin UI with SPA-like navigation. - Provide its own server runtime and API/backend; not a static SPA. - Use MongoDB Atlas + Mongoose server-side. - Integrate admin authentication via TM-Hub. - Manage existing CMS/commerce/operations modules. - Manage Company and Config domains. - Run and deploy without requiring TM-Site. - Expose stable API contracts consumable by TM-Site or other apps. - Not turn TM-Admin into a duplicate IAM or provider-management plane competing with TM-Hub.

## 2. Source of truth and audit requirements

### 2.1 Mandatory repository to read

`https://github.com/tuanmjnh/nuxt4-cms`

Read at minimum: - `README.md` - `package.json`, lockfile, `nuxt.config.ts`, `tsconfig`, ESLint config - `.env.example` and `docs/ENVIRONMENT.md` - `docs/ARCHITECTURE.md` - `docs/API_REFERENCE.md` - `docs/AUTH_SESSIONS.md` - `docs/DEPLOYMENT.md` - `docs/QUICK_REFERENCE.md` - `docs/PWA.md` - `docs/CONNECT_PROVIDERS.md` - `docs/modules/*` - All of `app/`, `server/`, `shared/`, `i18n/`, `scripts/`, `public/`, `images/` - Tests, seed data, CI workflows, Dockerfile, and deploy config.

### 2.2 Confirmed reference snapshot

The source README describes: - Nuxt 4 + Vue 3 + Nuxt UI 4 + Tailwind CSS 4. - Nitro API, Mongoose 9, MongoDB. - Existing JWT/bcrypt auth, middleware checking session/RBAC. - Content, products, commerce, POS, inventory, purchasing, finance, HR. - Customer portal and supplier portal. - Notifications: in-app, Web Push, optional FCM. - System: users, roles, routes, configs, dynamic menu, seed/recalc. - Settings: company profile, Google/Cloudinary Connect, mail, media library. - PWA, i18n en/vi, TipTap/TinyMCE. - README reported 87 pages, 189 components, 62 composables, 22 Pinia stores, ~40 Mongoose models, and 27 services. Re-verify exact numbers against live source.

`package.json` additionally declares dependencies such as WebAuthn, OTP, Cloudinary, Vercel Blob, Firebase, ExcelJS, Mongoose, Zod, and TipTap/TinyMCE. Do not remove any dependency before proving it has no remaining consumer.

### 2.3 Audit phase deliverables

Create in the target repo: - `docs/migration/00-source-audit.md` - `docs/migration/01-feature-parity-matrix.md` - `docs/migration/02-api-inventory.md` - `docs/migration/03-data-model-inventory.md` - `docs/migration/04-auth-permission-mapping.md` - `docs/migration/05-env-deployment-inventory.md` - `docs/migration/06-migration-decisions.md`

Mark every feature with status: `existing`, `partial`, `missing`, `deprecated`, or `needs-confirmation`. Cite exact source file paths. Do not conclude a module is missing without searching the entire repo.

## 3. Target application architecture

### 3.1 Stack baseline

-   Next.js App Router.
-   React + TypeScript strict.
-   Node.js runtime for server routes, APIs, Mongoose, and auth.
-   Tailwind CSS; select a compatible React component system.
-   TanStack Query or SWR for client-side server state only when actually needed.
-   Zod, preferring shared schemas from TM-Platform when compatible.
-   Mongoose only in server-only modules.
-   pnpm.
-   Production Node server; `output: "standalone"` may be used if appropriate for the deployment target.
-   Do not configure `output: "export"`.

Do not port `@nuxt/ui`, Vue components, Pinia, or Vue composables into React. Replace them with React-native equivalents and migrate behavior rather than copying framework implementations.

### 3.2 Layering

``` text
src/
  app/
    (auth)/
    (admin)/
    api/
  components/
  features/
    content/
    catalog/
    commerce/
    inventory/
    purchasing/
    finance/
    hr/
    customers/
    suppliers/
    notifications/
    system/
    company/
    config/
  lib/
    client/
    server/
  server/
    auth/
    db/
    models/
    repositories/
    services/
    policies/
    api/
  shared/
    contracts/
    constants/
```

This is a suggestion; adjust after auditing. Keep domain boundaries clear. Do not create a giant `utils` folder or arbitrary cross-imports.

### 3.3 Server/API separation

-   Admin UI and backend may live in the same repository.
-   Organize APIs under `/api/v1/...` or the versioning convention finalized after audit.
-   API layer only parses/validates/authenticates/authorizes/serializes; business logic belongs in services.
-   Services must not depend on React/Next request objects.
-   Database access goes through the repository/model layer.
-   Design so APIs can scale/deploy separately if needed without requiring a separate repo.
-   Use `server-only` or an equivalent boundary to block server modules from being imported into client bundles.
-   Return public DTOs only; never return raw Mongoose documents or internal fields directly.

## 4. Authentication & Authorization via TM-Hub

### 4.1 Requirements

TM-Admin uses TM-Hub as the admin authentication and authorization authority. Do not retain a separate login/password/JWT issuer as the primary IAM system if Hub already provides the equivalent flow.

### 4.2 Audit before coding

Read: - `https://github.com/tuanmjnh/tm-hub` - `https://github.com/tuanmjnh/tm-platform` - Package `@tuanmjnh/tm-hub-client` - IAM/RBAC, multi-app, app credentials, auth/session, and permission catalog docs. - Existing integrations in other apps if needed to verify contracts.

Document clearly: - Login flow and callbacks. - Client/app registration. - App ID/secret usage (server-side only). - Token/session format and lifetime. - Refresh/logout/revocation behavior. - User identity mapping. - Role/permission retrieval. - Tenant/app scoping. - Error handling and Hub-unavailable behavior.

Do not invent endpoints, headers, token claims, or permission semantics that are not verified in Hub.

### 4.3 Implementation rules

-   Hub credentials stay in server env only.
-   Never send app secrets to the browser.
-   If the browser must call Hub, use only public-safe client capabilities; privileged calls go through the TM-Admin server.
-   Enforce permissions on every API mutation and data access.
-   UI hide/show gating is UX only; the server is the enforcement authority.
-   Handle Hub-unavailable states gracefully; never bypass auth.
-   Audit log sensitive operations as supported.

## 5. MongoDB / Mongoose

-   MongoDB Atlas + Mongoose server-only.
-   Review the current implementation in `server/middleware/0.mongodb.ts`, models, services, and connection helpers.
-   Reuse or upgrade `@tuanmjnh/tm-mongo` where appropriate; read README/source/tests first.
-   Do not create a new connection per request.
-   Connection helper must prevent concurrent duplicate connects and handle reconnect/fail-fast, pooling, and timeouts properly.
-   Do not copy Mongoose model instances across hot-reload contexts; avoid `OverwriteModelError`.
-   Maintain an index audit and query performance baseline.
-   Never expose URIs, credentials, model internals, or raw Mongo errors to clients.
-   Support database name/config via server env; tenant isolation follows the strategy confirmed after audit.
-   Do not alter collection schemas during migration without mapping/backup/rollback.

### 5.1 Database configuration

Proposed variable names are baseline only; verify against source `.env.example`:

``` env
MONGODB_URI=
MONGODB_NAME=
```

If multiple environments/tenants use separate databases, define explicit config resolution. Never allow clients to pass arbitrary MongoDB URIs or database names.

## 6. Domain modules and feature parity

Preserve all domains present in the source. Migration order may follow dependencies, but do not drop modules.

### 6.1 System & Access

-   Users / staff identity mapping (distinguish Hub identities from local business staff records).
-   Roles/permissions/routes if still used in the local domain.
-   Dynamic menu/navigation.
-   System configs.
-   Root/system operations, seed/recalc.
-   Audit trail and session-related screens if still applicable.

Do not build duplicate local admin IAM overlapping TM-Hub. If the source has user/role models, audit and classify them: - Hub-managed identity/authorization. - Local business staff/customer/supplier records. - App-specific preferences/profiles.

### 6.2 Content

-   Posts, pages, categories, attributes, keywords.
-   Draft/publish lifecycle.
-   SEO metadata, slug, locale.
-   Media references.
-   Public read API contracts for TM-Site.
-   Rich text/editor behavior.

### 6.3 Catalog / Products

-   Products, variants, options, attributes, categories.
-   Pricing, barcode/QR.
-   Bulk import/export.
-   Product media and SEO.
-   Inventory integration boundaries.

### 6.4 Commerce / POS

-   Customers, customer segments.
-   Orders and lifecycle.
-   Cart/checkout public endpoints if present.
-   POS counter sales.
-   Payment/transaction integration.
-   Idempotency and concurrency for order/stock mutations.

### 6.5 Inventory / Purchasing

-   Stock levels and adjustments.
-   Warehouses, transfers.
-   Suppliers.
-   Purchase orders, goods receipts.
-   Stock ledger/audit.
-   Prevent negative/incorrect stock per existing business rules.

### 6.6 Finance

-   Transactions, payments, debts, financial center, reports.
-   Decimal/money precision; avoid uncontrolled floating-point math.
-   Permissions and audit trails for financial actions.
-   Do not change business calculations without regression tests.

### 6.7 HR

-   Staff, attendance, payroll.
-   Sensitive data access control.
-   Audit and export safeguards.

### 6.8 Customer/Supplier portals

-   Route boundaries and data ownership.
-   Portal auth strategy must be verified; do not use Hub admin identities for end-customer login.
-   API scope restricts access to records belonging to the authenticated user/organization.

### 6.9 Notifications

-   In-app notifications.
-   Web Push/VAPID.
-   Firebase Cloud Messaging if in use.
-   Email/provider integrations.
-   Secrets server-side only.
-   Unsubscribe/preferences and permission handling.

### 6.10 Company & Config (mandatory completion)

**Company domain** - Company profile. - Brand profile. - Business/legal information. - Contact details. - Addresses/locations. - Social links. - Company introduction/about text. - Logo/media references if metadata is also managed in DB.

**Config domain** - System configuration. - Website configuration. - Branding display/theme values. - SEO defaults. - PWA metadata/configuration. - Feature flags. - Integration settings. - Runtime/application settings.

Principles: - Company holds business/brand data. - Config controls how the app behaves/renders. - Do not merge both domains into one arbitrary document. - Store text and metadata in DB. - TM-Site static image assets live in tenant folders/storage; TM-Admin may store metadata/references and deployment instructions, without assuming write access to the Website deployment filesystem. - TM-Admin must operate normally even if TM-Site is not installed.

## 7. API contracts for TM-Site and other consumers

TM-Admin must distinguish: - Private admin APIs. - Authenticated internal/service APIs. - Public read-only APIs.

Public API baseline: - Published content/pages. - Categories/taxonomies. - Published product/catalog data when enabled. - Company/brand public profile. - Public navigation/menu. - SEO/public metadata. - Media references.

Requirements: - Versioned APIs. - DTO contracts and Zod validation. - Pagination/filter/sort allowlists. - Cache headers/ETag or caching strategy. - Rate limiting and abuse protection. - CORS allowlists where needed; CORS does not replace auth. - Never return draft/private/internal fields. - Tenant context resolved server-side; never trust tenant ID from request body. - Public APIs may be disabled by feature/config when a customer uses only TM-Admin. - API docs/OpenAPI if appropriate. - Contract tests so consumers are not broken by updates.

## 8. TM-Platform integration

Read existing package sources: - `@tuanmjnh/tm-types` - `@tuanmjnh/tm-validators` - `@tuanmjnh/tm-utils` - `@tuanmjnh/tm-hub-client` - `@tuanmjnh/tm-mongo` - `@tuanmjnh/tm-ai-client` - `@tuanmjnh/tm-ui`

Specifically: - `tm-ui` is a Nuxt UI/Vue package per README; do not import into Next.js. - Do not recreate `tm-types`, `tm-validators`, `tm-utils`, or `tm-mongo` if existing capabilities suffice. - Add contracts/API clients or Next server helpers to TM-Platform only once use cases are confirmed. - Keep server-only exports separated from browser exports. - Never let browser package entrypoints import Mongoose, `node:crypto`, filesystem APIs, or secrets. - Packages require tests, typecheck, build, exports maps, and release versions.

## 9. Frontend / UX migration

-   Use React App Router.
-   Admin shell: sidebar, header, breadcrumbs, navigation, command/search if present in source.
-   Client-side navigation, table/filter/form interactions.
-   Server components by default; client components only for interactive UI.
-   Choose a type-safe form/validation strategy.
-   Tables, editors, drag/drop, charts, import/export, and print workflows must preserve parity.
-   Do not build just a pretty dashboard while dropping real workflows.
-   Use design tokens and a centralized theme.
-   Responsive across desktop/tablet/mobile; prioritize desktop admin workflows.
-   Accessibility and keyboard behavior.

## 10. Data migration & backward compatibility

-   Do not arbitrarily drop collections or rename fields.
-   Inventory fields/collections/indexes.
-   When only switching frameworks, prefer keeping the original MongoDB schema intact.
-   Write idempotent scripts with dry-run mode, logs, checkpoints, and rollback plans.
-   Back up before real migrations.
-   Test migrations on a DB copy/staging.
-   Compare record counts and representative documents.
-   Never run seed reset on production.
-   Dev seeding must use safe credentials, never public default passwords.

## 11. Environment & deployment

Create a new `.env.example` documenting every variable. Group at minimum: - App URL/Node runtime. - MongoDB URI/database. - TM-Hub integration settings per verified contract. - Storage/media providers. - Mail/notification providers. - VAPID/FCM if used. - OAuth provider settings if needed by domain. - Logging/observability.

Do not commit `.env`, secrets, or production configs.

Deployment: - Next.js Node server, no static export. - Support standalone output where suitable. - Health/readiness endpoints must not leak secrets. - Graceful shutdown and DB disconnect. - Structured logs, request ID/correlation ID. - Migrations/seed run as separate controlled steps. - Document staging, production, and rollback notes. - Test the actual deploy target; do not assume all Vercel/serverless behavior matches long-lived Node.

## 12. Testing strategy

### Unit

-   Validators, services, permission policies, money calculations, business rules.

### Integration

-   Mongo models/repositories.
-   API handlers.
-   TM-Hub adapter mocked per verified contract.
-   Storage/email/notification adapters.

### E2E

-   Admin login via Hub.
-   Permission denied/allowed.
-   CRUD per domain.
-   Content publish.
-   Product/order/POS/inventory flows.
-   Finance/HR permission boundaries.
-   Company/Config update.
-   Import/export.
-   Notifications.
-   API public/private access.

### Regression

-   Compare API behavior and business calculations with source.
-   Verify data integrity.
-   Verify browser bundle contains no Mongoose/secrets.

## 13. Phases and acceptance criteria

### A0 --- Source audit

-   [ ] Inventory all pages/routes/components/composables/stores.
-   [ ] Inventory API endpoints and middleware.
-   [ ] Inventory models, indexes, services, and seed data.
-   [ ] Feature parity matrix.
-   [ ] Auth/RBAC mapping.
-   [ ] Env/deploy inventory.
-   [ ] Do not modify/remove behavior prior to mapping.

### A1 --- Foundation

-   [ ] Next.js App Router + React + TypeScript strict.
-   [ ] UI shell and design tokens.
-   [ ] Server/client boundary.
-   [ ] Error handling/logging.
-   [ ] Test/lint/typecheck/build CI.
-   [ ] MongoDB connection utility.
-   [ ] TM-Platform dependencies pinned/versioned.

### A2 --- Hub authentication

-   [ ] Auth flow reconciled with TM-Hub.
-   [ ] Login/callback/logout/refresh per Hub contract.
-   [ ] Secure session.
-   [ ] Server-side permission enforcement.
-   [ ] Safe Hub-unavailable behavior.

### A3 --- Core backend

-   [ ] Models/repositories/services.
-   [ ] API validation/versioning.
-   [ ] Seed/migration tooling.
-   [ ] Audit/logging.
-   [ ] API contract docs.

### A4 --- Admin UI & domains

-   [ ] System/navigation.
-   [ ] Company/Config.
-   [ ] Content.
-   [ ] Catalog/products.
-   [ ] Commerce/POS.
-   [ ] Inventory/purchasing.
-   [ ] Finance.
-   [ ] HR.
-   [ ] Customer/supplier portals.
-   [ ] Notifications/settings.
-   [ ] Every domain has tests and permissions.

### A5 --- API for external consumers

-   [ ] Public read APIs.
-   [ ] Authenticated service APIs.
-   [ ] DTO/schema versioning.
-   [ ] Rate limiting/cache.
-   [ ] Contract tests.
-   [ ] API documentation.

### A6 --- Production readiness

-   [ ] Full build/typecheck/lint/test pass.
-   [ ] E2E critical paths pass.
-   [ ] Data migration rehearsal.
-   [ ] Security review.
-   [ ] Deployment/rollback docs.
-   [ ] TM-Admin runs without TM-Site.

### TM-Admin Definition of Done

Do not declare completion with only a dashboard or partial CRUD. Must achieve: - All source modules mapped and status tracked. - Critical business workflows have parity and tests. - Hub auth/RBAC actually work per contract. - Safe MongoDB persistence and migration. - Complete Company/Config management. - Documented and tested public API contracts. - Standalone deployment works. - No dependency on TM-Site.

## 14. Handover to TM-Site

Before starting TM-Site, create/complete: - `docs/api/public-api-contract.md` - `docs/api/service-api-contract.md` - `docs/data/company-brand-contract.md` - `docs/data/content-contract.md` - `docs/deployment/tenant-deployment.md` - `docs/integration/tm-platform-packages.md`

Mark APIs stable only once version, DTO, auth, tenant rules, error format, pagination, caching, and contract tests exist.

# TM-Admin & TM-Site --- Implementation Overview

> **Historical document (`MASTER.md` §8).** The pre-audit 5-phase plan in `docs/start/` has been superseded by the current audit and roadmap documentation: read [`../audit/MASTER.md`](../audit/MASTER.md), [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md), and [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) before making any changes.
>
> **Master orchestration brief for AI coding agents**
>
> Version: 1.0\
> Date: 2026-11-24\
> Status: Architecture baseline --- source audit required before implementation\
> Mandatory order: **TM-Admin first → complete and stabilize → TM-Site second**

------------------------------------------------------------------------

## 1. Objectives

Migrate the two current Nuxt 4 repositories to Next.js/React as independent, multi-customer deployable products:

-   **TM-Admin**: comprehensive administration app with admin UI, backend/API server, MongoDB/Mongoose, system configuration, company/brand profile management, and business modules.
-   **TM-Site**: independent website app with SSR/SEO, its own backend/API, Google sign-in for end users, per-customer branding assets, and content data loaded via API.
-   **TM-Platform**: shared libraries within the existing repository; expand deliberately to provide shared contracts, validators, utilities, SDKs, and shared models/services.
-   **TM-Hub**: remains the shared ecosystem infrastructure platform; do not change its scope or turn it into a dedicated backend solely for TM-Admin/TM-Site.

Do not create new repositories. Do not merge the four repositories into a single application monorepo. Do not implement TM-Site before TM-Admin.

## 2. Source repositories to read

AI agents must read the source repositories before modifying code. Do not rely solely on this document or READMEs.

  -------------------------------------------------------------------------------------------
  Role                    Repository                                  Purpose
  ----------------------- ------------------------------------------- -----------------------
  Reference (read-only)   https://github.com/tuanmjnh/nuxt4-cms       Reference source: richer
                                                                      domain rules, schemas,
                                                                      and services; do not edit

  Source website          https://github.com/tuanmjnh/nuxt4-website   Reference/migration source
                                                                      for TM-Site; audit actual
                                                                      code before concluding

  Shared platform         https://github.com/tuanmjnh/tm-platform     Reuse and extend packages

  IAM infrastructure      https://github.com/tuanmjnh/tm-hub          Read contracts/integration
                                                                      docs; keep scope intact
  -------------------------------------------------------------------------------------------

By default, the URLs above point to the `main` branch at the time of writing. Before starting work, check the default branch, latest commit, and working tree. If a repository has moved ahead, trust the live source code over snapshot descriptions in this document.

### 2.1 Snapshot confirmed from README/package.json

**nuxt4-cms** - README describes a Nuxt 4 app with a SPA-style frontend + Nitro API. - Described domains: Content, Products/Catalog, Commerce/Customers/Orders/POS, Inventory, Purchasing, Finance, HR, Customer/Supplier portals, Notifications, System, Settings, PWA, i18n. - README reported 87 route pages, 189 components, 62 composables, 22 Pinia stores, ~40 Mongoose models, and 27 services at the time it was written. Treat these numbers as reference only and re-inventory from source. - Declared stack: Nuxt 4, Vue 3, Nuxt UI 4, Tailwind CSS 4, Pinia, Mongoose 9, Zod 4, JWT/bcrypt, Cloudinary, Web Push/FCM, TipTap/TinyMCE. - Docs live under `docs/`: ARCHITECTURE, API_REFERENCE, ENVIRONMENT, AUTH_SESSIONS, DEPLOYMENT, PWA, and per-module docs. AI agents must read them.

**nuxt4-website** - README currently describes the Nuxt UI starter template rather than the full Website product. - `package.json` declares Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, Mongoose 9, SQLite dependency, i18n, sitemap/robots, PWA, and several other packages. - Do not assume Website features already exist. Inventory all source, routes, components, composables, server handlers, models, config, assets, and uncommitted changes before building a migration checklist.

**tm-platform** - README describes versioned shared libraries under the `@tuanmjnh` npm scope. - Listed packages: `tm-types`, `tm-validators`, `tm-utils`, `tm-ai-client`, `tm-hub-client`, `tm-cut-core`, `tm-mongo`, `tm-ui`. - `tm-ui` is currently a Nuxt UI/Vue package; do not assume it can be used directly in React/Next.js. - README describes building with pnpm workspaces, tsup, TypeScript declarations, tests, and independent per-package releases. - Read each package README, `package.json`, exports, source, tests, build scripts, and release scripts before extending. Do not create duplicate packages.

**tm-hub** - README describes a centralized multi-tenant control plane, IAM, authorization, dynamic configuration, media/storage gateway, notifications, and AI provider domain. - README describes Nuxt 4 + Supabase/PostgreSQL for TM-Hub itself. That applies internally to Hub only; it does not mean CMS/Website must share Hub's database. - Includes architecture, IAM/RBAC, provider connections, storage gateway, and multi-app docs. Read actual contracts before integrating. - TM-Hub serves multiple apps across the ecosystem; do not narrow it down to a private backend for TM-Admin/TM-Site.

## 3. Non-negotiable architectural rules

1.  TM-Hub retains its current scope and role.
2.  TM-Admin is an independent product; it must run without TM-Site.
3.  TM-Site is an independent product; it may fetch data from the CMS API or another data source.
4.  TM-Admin uses standalone local admin authentication and enforces permissions server-side. Any future TM-Hub integration must extend the standalone layer using only protocols Hub actually supports; it must not replace local authorization.
5.  TM-Site provides end-user sign-in with Google OAuth/OIDC; app accounts and end-user permissions live in TM-Site's database or designated account service.
6.  Do not use TM-Hub IAM as a substitute for website user/customer accounts.
7.  Never ship credentials, refresh tokens, provider secrets, or private keys in the browser bundle.
8.  Mongoose and MongoDB run server-side only.
9.  TM-Admin and TM-Site have separate server/backend/API boundaries. They may share a repository with their frontend, but layers must stay separated so the API can deploy/scale independently.
10. Do not use Next.js static export. A Node.js server runtime is required for SSR/API/auth/database.
11. TM-Platform contains only genuinely shared logic/contracts/integrations—no customer-specific screens or business rules.
12. Do not create new repositories. Keep the existing four repositories; rename repos only if the project owner explicitly requests it.

## 4. Target architecture

``` text
TM-Hub
  └── IAM / RBAC / App identity / Provider services / Shared infrastructure
          ▲
          │ Hub SDK / Auth integration
          │
TM-Platform
  ├── tm-types
  ├── tm-validators
  ├── tm-utils
  ├── tm-hub-client
  ├── tm-ai-client
  ├── tm-mongo
  ├── shared domain contracts / API clients / server utilities
  └── React/Next integrations (only when justified)
          ▲                         ▲
          │                         │
      TM-Admin                  TM-Site
      Next.js                   Next.js
      Admin UI                  SSR Website
      Admin API                 Website API
      Mongoose                  Google OAuth/OIDC
      Company/Config            Customer accounts
      Business modules          CMS/API content consumer
```

TM-Admin and TM-Site must not import source code directly from the other repository. Communicate through versioned API contracts or published TM-Platform packages.

## 5. Authentication split

### 5.1 TM-Admin

> Verified 2026-12-06 against source. TM-Admin authenticates locally (standalone). It does not call TM-Hub to sign in, and no TM-Hub auth route or variable exists in this repository.

-   `POST /api/auth/login` verifies email/username + scrypt password against the `accounts` collection in TM-Admin's own MongoDB.
-   `POST /api/auth/refresh` rotates the session, `POST /api/auth/logout` revokes it, `GET /api/auth/me` reports the current session.
-   Sessions are HMAC-SHA256 signed tokens (`AUTH_SESSION_SECRET`, 12h TTL, `jti`) carried as a Bearer header or the HttpOnly `tm_admin_session` cookie. Production requires a 32+ char secret and fails closed without it.
-   Every admin API must authenticate and authorize server-side via `requireWorkspacePermission`; permissions are read from `role`, `roleCodes`, and the `roles` collection—never trust roles/permissions sent from the browser.
-   TM-Hub remains the shared ecosystem IAM/control plane for other applications. Integrating TM-Admin with Hub is future work, not current behavior; if added later, it must extend this standalone layer rather than replace it.

    Details: [AUTH_AND_RBAC.md](../architecture/AUTH_AND_RBAC.md).

### 5.2 TM-Site

-   Google sign-in uses OAuth 2.0 Authorization Code Flow with OIDC, `state`, `nonce`, and PKCE where appropriate.
-   Server verifies the ID token: issuer, audience, signature, expiry, nonce, and required claims.
-   Use Google `sub` paired with provider as the linked identity key; do not use email as the unique identifier.
-   Store user profile, status, tenant association, roles, consent/audit/session in TM-Site's database.
-   Do not request Gmail API scopes if only Google login is required.
-   Maintain an explicit account linking policy; do not auto-merge two accounts solely because email matches.
-   Session cookies must use `HttpOnly`, `Secure` in production, appropriate `SameSite`, rotation/revocation, and CSRF protection matching the auth model.

## 6. Tenant code and branding assets

Each TM-Site deployment is built/deployed for a single customer code by default.

Example:

``` env
TM_TENANT_CODE=sen-tuan
```

Layout:

``` text
public/
  tenants/
    default/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
    sen-tuan/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
```

Rules: - Tenant code is only an identifier selecting deployment assets/config, not an authentication or authorization mechanism. - Validate tenant code against an allowlist pattern, e.g. `^[a-z0-9]+(?:-[a-z0-9]+)*$`. - Prevent path traversal; never concatenate raw ENV strings into filesystem paths without validation. - Resolve each asset independently: tenant file if present → default file → built-in fallback asset. - If a tenant folder is missing, log a warning and fall back to default; do not fail the entire build. - With Next.js `public/`, asset URLs must remain stable and reachable after deploy. Assets can be selected/copied into build output or resolved tenant-aware. Verify behavior in the actual deployment environment. - For per-customer builds, `TM_TENANT_CODE` can be a build arg or runtime env depending on packaging. Define it explicitly in the pipeline; do not assume every platform exposes build env identically. - A single multi-tenant build serving multiple domains is a separate future mode, not part of the default MVP.

## 7. Company and Config

TM-Admin is structured around two domains:

**Company** - Company profile - Brand profile - Legal/business information - Address, phone, email, contact details - Social links - Company introduction/about - Business locations/branches as needed

**Config** - System configuration - Website configuration - Branding display/theme configuration - SEO defaults - PWA settings (metadata, not replacing static icons) - Feature flags - Integration settings - API/runtime behavior settings

Do not mix Company and Config into one giant JSON collection. Choose collections/schemas per domain and access them through a service layer. Text/SEO/brand metadata is stored in the DB; logo/favicon/PWA image files are managed through the tenant folder or storage asset strategy.

## 8. Database and data

-   TM-Admin uses MongoDB Atlas + Mongoose server-side.
-   TM-Site has its own database/config or deployment-specific data source.
-   Do not assume the two apps access the same database/collection.
-   Website prefers fetching content from TM-Admin/CMS public APIs because APIs form a more stable boundary than MongoDB schemas.
-   TM-Site may still use Mongoose for website-specific data: users, OAuth identities, sessions, consent, local settings, and cache/projections as needed.
-   If direct DB mode is enabled, enforce schema/version compatibility, access control, tenant isolation, and server-side execution only.
-   Add indexes for tenant keys, unique provider identities, slug/locale, and critical query paths.
-   Avoid N+1 queries and never open a new connection per request; use connection pooling suitable for serverless or long-lived Node runtimes.
-   Do not copy Mongoose models between applications. Shared model factories/types belong in TM-Platform only when multiple consumers exist without leaking server-only dependencies.

## 9. TM-Platform --- extension principles

Audit existing packages first. Potentially needed groups:

-   Shared contracts/types and DTOs
-   Zod schemas
-   Pure utilities
-   API client/fetch abstractions
-   TM-Hub SDK adapters
-   Auth/permission integration helpers
-   Server-only Mongoose connection utilities and model factories
-   CMS public API client
-   React/Next adapters when multiple real consumers exist

Do not create every package just because it appears on this list. Prefer small packages with clear APIs, tests, browser/server export maps, and independent versions. Keep `tm-ui` (Vue/Nuxt) separate; build a React UI package only when confirmed.

## 10. Mandatory implementation order

### Phase 0 --- Audit

-   Audit all 4 repos and docs.
-   Identify modules, routes, APIs, models, services, permissions, seed data, and environment variables.
-   Map Nuxt/Vue → Next/React.
-   Record existing, missing, buggy, and tech-debt items.
-   Do not delete legacy code before mapping and confirming parity.

### Phase 1 --- TM-Platform readiness

-   Inspect existing packages.
-   Add only contracts/utilities needed for TM-Admin integration.
-   Define package versioning/release process.
-   Do not refactor TM-Hub.

### Phase 2 --- TM-Admin migration

-   Set up Next.js App Router, React, TypeScript, and UI foundation.
-   Preserve standalone auth and server-side permission enforcement.
-   Migrate database/models/services/APIs.
-   Migrate business modules in priority and dependency order.
-   Migrate Company/Config.
-   Test APIs, RBAC, data migration, and deployment.
-   Complete the TM-Admin acceptance checklist before entering Phase 3.

### Phase 3 --- TM-Site audit & design

-   Audit the actual Website source.
-   Identify public routes, SEO, content model, i18n, PWA, and integrations.
-   Finalize API contracts with TM-Admin.
-   Finalize Google OAuth and the website account model.
-   Finalize the tenant branding asset resolver.

### Phase 4 --- TM-Site migration

-   Next.js App Router SSR.
-   Website API server.
-   Google OAuth/OIDC and customer account DB.
-   Public CMS API client.
-   Tenant assets + fallback.
-   SEO/i18n/PWA.
-   E2E, performance, security, and per-tenant deployment.

## 11. Working rules for AI coding agents

1.  Start with an audit; do not jump straight into coding.
2.  Read READMEs, package manifests, docs, source, tests, CI, deployment config, and git status.
3.  Create `docs/migration/` or an equivalent docs folder in the target repo to record audits, mappings, and decision records.
4.  Preserve business behavior unless a change is explicitly approved and recorded.
5.  Do not skip modules simply because migration is complex.
6.  Do not modify TM-Hub.
7.  Do not create new repos.
8.  Do not assume TM-Hub APIs; verify against source/docs.
9.  Do not put Mongoose, secrets, or Node APIs into client bundles.
10. Do not use static export.
11. Every phase requires tests and a completion report.
12. Do not start TM-Site implementation before TM-Admin API contracts are stable.
13. Every schema change requires a migration/compatibility plan.
14. Do not automatically run destructive DB operations, seed resets, or collection drops in live environments.
15. Do not hardcode sample credentials into source code.
16. When docs contradict source code, source code is the technical truth; update docs to reflect reality.

## 12. Ecosystem-level Definition of Done

-   [ ] TM-Hub scope and architecture remain unchanged.
-   [ ] TM-Platform packages have clear versions, tests, builds, and exports.
-   [ ] TM-Admin runs independently with its own API server and database.
-   [ ] TM-Admin login (standalone) and server-side permission enforcement work.
-   [ ] Company and Config are manageable through TM-Admin.
-   [ ] TM-Site runs independently against its configured data source.
-   [ ] TM-Site SSR/SEO runs on the Node runtime.
-   [ ] TM-Site Google login and customer accounts are managed server-side.
-   [ ] Branding assets resolve by `TM_TENANT_CODE` with per-file fallback.
-   [ ] No secrets or MongoDB/Mongoose appear in browser bundles.
-   [ ] Tests cover tenant isolation, auth, permissions, APIs, and deployment.
-   [ ] Build/deploy and rollback docs exist for each application.

------------------------------------------------------------------------

## 13. Per-application implementation docs

1.  [01-TM-ADMIN-MIGRATION.md](./01-TM-ADMIN-MIGRATION.md) --- must be completed first.
2.  [02-TM-SITE-MIGRATION.md](./02-TM-SITE-MIGRATION.md) --- implement only after TM-Admin API contracts stabilize.
3.  [app-managed-providers.md](../integration/app-managed-providers.md) --- App-Managed Providers architecture (19 AI + 9 Infra) aligned with `tm-hub` & `tm-platform`.
4.  [UI_ARCHITECTURE_GUIDE.md](../architecture/UI_ARCHITECTURE_GUIDE.md) & [AGENTS.md](../../AGENTS.md) --- component reuse standards, `GridList` (`list`/`grid`), Dropdown Actions & Mobile Context Menu.

# TM-Site --- Next.js Website Platform & Multi-Customer Deployment Specification

> **Historical document (`MASTER.md` §8).** TM-Site implementation is gated by decisions `D3` and `D5` in [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) and Phases `A3`–`A4` in [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md).
>
> **Priority #2 implementation document --- begin only after TM-Admin stabilizes required API contracts**
>
> Version: 1.0\
> Date: 2026-11-24\
> Source repository: https://github.com/tuanmjnh/nuxt4-website\
> CMS/API consumer: https://github.com/tuanmjnh/nuxt4-cms (migrating to TM-Admin)\
> Shared packages: https://github.com/tuanmjnh/tm-platform

------------------------------------------------------------------------

## 1. Product goals

TM-Site is an independent multi-customer website platform built with Next.js/React.

Each customer may have: - Its own TM-Site build/deployment. - Its own API/backend server. - Its own API endpoint configuration. - A customer code selecting its branding assets. - Text/company/SEO content fetched from database/API. - Google sign-in for end users. - Its own website database for customer accounts, OAuth identities, sessions, and site-specific data.

TM-Site is not strictly coupled to TM-Admin. When TM-Admin is present, the Website prefers fetching public data through TM-Admin APIs. Without the CMS, the Website can use another compatible API or data source.

## 2. Mandatory source audit

Source repository: `https://github.com/tuanmjnh/nuxt4-website`

The current README only describes the Nuxt UI starter template. `package.json` includes Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, Mongoose, SQLite dependency, i18n, sitemap/robots, PWA, and related packages.

Do not conclude it is only a starter or already a finished website before reading all source code. Audit: - Git status, branches, latest commit. - `package.json`, lockfile, `nuxt.config.ts`, app config. - `app/`, `pages/`, `components/`, `layouts/`, `composables/`, `stores/`. - `server/`, API handlers, middleware, models, services. - `content/`, `i18n/`, `public/`, `assets/`, `images/`. - SEO metadata, sitemap, robots, PWA/service worker. - Tests, CI, deploy config, environment files. - Existing docs and TODOs.

Create: - `docs/migration/00-source-audit.md` - `docs/migration/01-route-and-page-inventory.md` - `docs/migration/02-api-and-data-source-inventory.md` - `docs/migration/03-seo-i18n-pwa-audit.md` - `docs/migration/04-tenant-branding-design.md` - `docs/migration/05-auth-account-design.md` - `docs/migration/06-migration-decisions.md`

Cite exact file paths; do not guess functionality.

## 3. Target Next.js architecture

### 3.1 Baseline

-   Next.js App Router.
-   React + TypeScript strict.
-   Server Components by default for public pages.
-   Client Components for interactivity.
-   Node.js runtime for SSR, Website APIs, OAuth callbacks, and Mongoose.
-   No static export.
-   `output: "standalone"` may be used when deploying a suitable Node server.
-   SEO via Metadata API, dynamic metadata, sitemap, robots, and canonical URLs.
-   i18n per audit and product requirements.
-   Per-data-group cache/revalidation; never cache private customer data.
-   Clean boundary between Website API/backend and page rendering.

### 3.2 Logical components

``` text
TM-Site
  ├── Web SSR Server
  │     ├── Public pages
  │     ├── SEO metadata
  │     ├── Tenant runtime context
  │     └── Data fetching
  │
  ├── Website API Server
  │     ├── Google OAuth callbacks
  │     ├── Customer account APIs
  │     ├── Session APIs
  │     ├── Public website APIs
  │     └── CMS/source adapters
  │
  ├── Data layer
  │     ├── TM-Site MongoDB (accounts/sessions/local data)
  │     └── External CMS/API clients
  │
  └── Branding resolver
        ├── Tenant assets
        └── Default fallback
```

Server and API may share a repository while maintaining separate deployment boundaries, env config, health checks, auth boundaries, and scaling strategies. No new repository is needed.

## 4. Tenant code and per-customer branding assets

### 4.1 Deployment parameter

Example:

``` env
TM_TENANT_CODE=sen-tuan
```

This customer code selects the corresponding asset folder. In the initial deployment model, one build/deploy serves one tenant.

### 4.2 Folder layout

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
    customer-b/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
```

Asset slots can be extended as needed: - Light/dark brand logos. - Header/footer logos. - Favicon sizes. - PWA icons. - Apple touch icon. - Open Graph/social share image. - Login illustration/background. - Brand-specific static illustrations.

Do not store static company copy, slogans, or SEO descriptions inside the asset folder; those belong in the database/API.

### 4.3 Fallback algorithm

Independent fallback per asset:

1.  Resolve the validated tenant code.
2.  Check if the asset exists in `tenants/{tenantCode}/`.
3.  If missing, check `tenants/default/`.
4.  If default is also missing, use a built-in fallback or omit depending on asset type.
5.  Log a warning for missing tenant assets; never log secrets.
6.  Return a stable URL that Next.js can render in SSR/metadata/manifest.

Do not fall back the entire folder simply because one file is missing. Each file must fall back independently.

### 4.4 Safety

-   Validate code against `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
-   Block `..`, slashes, backslashes, null bytes, and path traversal.
-   Do not let arbitrary request query params switch tenants on a single-tenant deployment.
-   Do not use `TM_TENANT_CODE` as authentication/permission proof.
-   Never expose absolute filesystem paths.
-   Check file allowlists/manifests; avoid reading arbitrary paths.
-   Asset URLs must never contain secrets.

### 4.5 Build-time vs runtime

MVP: one tenant per deployment. - ENV may be supplied in the build pipeline or at runtime depending on how the resolver is implemented. - Explicitly decide whether asset selection happens at build time or server startup. - If assets live in `public/` and are copied during build, verify the Next build/deploy artifact includes the right files. - If runtime env changes after build, do not assume folder assets update automatically; design runtime resolution or rebuild. - Do not build a domain-based multi-tenant bundle in the MVP. - Runtime domain-based multi-tenant is a separate future phase requiring a tenant resolver, domain mapping, cache isolation, and asset hosting strategy.

## 5. Config and Company data

TM-Admin manages the Company and Config domains in the database. TM-Site reads public data via API.

### 5.1 Company data

-   Company name/legal name.
-   Brand display name.
-   About/introduction.
-   Address/location.
-   Phone/email/contact.
-   Social links.
-   Publicly allowed business information.
-   Company/brand metadata.

### 5.2 Website config

-   Site title/name.
-   Tagline.
-   Theme colors/design tokens.
-   Header/footer configuration.
-   Navigation.
-   SEO defaults.
-   Default locale/language.
-   Feature flags.
-   Contact/social display options.
-   Website integrations (public-safe config only).

### 5.3 SEO config

-   Default title/description.
-   Per-page title/description.
-   Canonical URL.
-   Open Graph metadata.
-   Robots directives.
-   Sitemap inclusion/priority/frequency as needed.
-   Structured data.

### 5.4 Data sources

Priority: 1. TM-Site server reads TM-Admin public APIs. 2. May use another API/data provider through an adapter. 3. Direct MongoDB mode is a special deployment option only: server-only, schema compatibility managed, and not the default.

TM-Site must not depend directly on TM-Admin's MongoDB schema in default mode.

## 6. TM-Admin API integration

Before coding, read the handover contracts from TM-Admin: - Public API contract. - Company/brand data contract. - Content/page/category contracts. - Product/catalog contract if the website has a catalog. - Media URL/asset contract. - Error/pagination/cache behavior. - Tenant identification and authorization.

Requirements: - API base URL configured via server env. - Do not hardcode CMS domains. - Use an API client package from TM-Platform if available. - Server-side API credentials if needed; never expose private tokens. - Public read APIs must never grant write permissions. - Reasonable timeout/retry/backoff. - Cache by tag/path with revalidation webhook when CMS publishes/updates. - Do not cache auth errors or private data as public. - Show fallback/error page when CMS API is unavailable; do not synthesize fake content as if loaded successfully. - If the website uses another source, implement an adapter adhering to the same domain contract.

Proposed ENV (final names to be agreed during implementation):

``` env
TM_TENANT_CODE=sen-tuan
TM_SITE_API_BASE_URL=https://site-api.example.com
TM_CMS_API_BASE_URL=https://admin-api.example.com
TM_SITE_DATABASE_URI=
TM_SITE_DATABASE_NAME=
```

Both API base URLs are not required if the API topology differs. Secrets stay server-side only.

## 7. Google OAuth/OIDC and customer accounts

TM-Site is a public-facing website. Google login is for customers/end users, not TM-Hub admin login.

### 7.1 OAuth flow

-   Authorization Code Flow + OIDC.
-   `state`, `nonce`, and PKCE per library and flow.
-   Exact redirect URI matching the domain.
-   Validate issuer, audience, signature, expiry, and nonce.
-   Store Google `sub` as the stable provider subject.
-   Minimum scope: `openid email profile`.
-   Do not request Gmail mailbox access when only login is needed.
-   Credentials and token exchange stay server-side only.

### 7.2 Account database

Minimum domains: - `users` --- local website user profile/status. - `user_identities` --- provider, providerSubject, userId, email snapshot, verified status. - `user_sessions` --- session lifecycle/revocation/expiry. - `user_consents` --- consent/legal acceptance if needed. - `user_activity` or audit records --- store only necessary data.

Verify collection names and schemas against TM-Platform/current source before creating. Do not create a duplicate model package if an equivalent already exists.

### 7.3 Identity rules

-   Unique key: `(tenantId, provider, providerSubject)` or `(provider, providerSubject)` when the database is isolated per tenant.
-   Do not identify users solely by email.
-   Do not auto-merge a Google identity with a local account solely because emails match.
-   Verify `email_verified` when email trust is required.
-   Maintain an explicit account linking flow.
-   Disabled/blocked accounts must not create sessions.
-   Enforce tenant isolation across login, session lookup, and account APIs.

### 7.4 Session security

-   Cookie `HttpOnly`, `Secure` in production, appropriate `SameSite`.
-   CSRF protection for state-changing requests.
-   Rotate session ID after login/privilege change.
-   Logout revokes session.
-   Expiry/cleanup.
-   Rate limit login/callback/account endpoints.
-   Do not return access/refresh tokens to the browser unless required.
-   Do not store Google client secret in client config.

## 8. TM-Site database

MongoDB/Mongoose server-side is used only for website-specific data: - Customer accounts/identities/sessions. - Consent/preferences. - Website-specific interactions (if any). - Local configuration/cache/projections when needed.

Do not store all CMS content in TM-Site's database by default. If a local cache/read model is needed, define explicit ownership, TTL/revalidation, and source of truth.

Each deployment may configure its own database:

``` env
TM_SITE_DATABASE_URI=
TM_SITE_DATABASE_NAME=
```

Never access the database from the React client.

## 9. PWA, favicon, and metadata

-   PWA manifest must use tenant-aware name/short_name/theme colors and icon URLs.
-   Icon URLs resolve via the tenant asset resolver.
-   Favicon/Apple icon per tenant.
-   Metadata API reads company/site config from the server data layer.
-   Prevent static metadata from importing the wrong tenant.
-   Service worker cache must distinguish versioned assets from tenant data.
-   Do not cache private account APIs in the service worker.
-   Test install/update/uninstall and icons on real browsers/mobile devices.

## 10. SEO, SSR, performance

-   Server Components by default for public content.
-   Dynamic metadata from Company/Config and page records.
-   Canonical URL per deployment domain.
-   Sitemap contains published public pages only.
-   Robots config per environment; staging must not be indexed.
-   Structured data matching content type.
-   Locale/hreflang per actual configuration.
-   Image optimization and dimensions.
-   Cache/revalidation by tag or path.
-   Never cache tenant A data for tenant B.
-   Optimize TTFB, LCP, CLS; avoid client-side fetching for SEO-critical data.
-   API timeout and graceful degradation.

## 11. TM-Platform packages

Audit existing packages first before using: - `tm-types` - `tm-validators` - `tm-utils` - `tm-api-client` (if present or added) - `tm-mongo` - `tm-hub-client` (not for public Google customer auth unless a specific use case exists) - `tm-ai-client` if the website has AI features.

Add a CMS public API client or generic content API client in TM-Platform when multiple consumers exist. Do not create `tm-site-client` if only TM-Site uses it without reuse justification. Do not use the `tm-ui` Vue package in React.

## 12. Build/deploy for multiple customers

### 12.1 Each customer gets one deployment

Example:

``` text
Deployment: sen-tuan
  TM_TENANT_CODE=sen-tuan
  TM_CMS_API_BASE_URL=https://admin-api.sen-tuan.example
  TM_SITE_DATABASE_NAME=site_sen_tuan
  Branding folder: public/tenants/sen-tuan/

Deployment: customer-b
  TM_TENANT_CODE=customer-b
  TM_CMS_API_BASE_URL=https://admin-api.customer-b.example
  TM_SITE_DATABASE_NAME=site_customer_b
  Branding folder: public/tenants/customer-b/
```

Some customers may use the default branding folder if they do not have a dedicated one yet, but database/API tenant identity must still use the real customer code.

### 12.2 Build pipeline

-   Input tenant code.
-   Validate format.
-   Resolve tenant assets.
-   Check asset manifest.
-   Build Next.js Node server.
-   Run typecheck/tests.
-   Package correct runtime assets.
-   Deploy API and SSR service with matching tenant env.
-   Verify health, domain, OAuth redirect URI, CMS API connectivity, branding assets, and PWA manifest.

### 12.3 Example scripts (illustrative)

``` bash
TM_TENANT_CODE=sen-tuan pnpm build
```

Do not add scripts that merely change ENV if the resolver does not actually read ENV at that point. Verify build-time/runtime semantics with tests.

### 12.4 Runtime config vs build config

-   `TM_TENANT_CODE`: tenant deployment identity.
-   `TM_CMS_API_BASE_URL`: server-only upstream.
-   `TM_SITE_DATABASE_URI`: server-only secret.
-   Google OAuth client ID/secret: server-side config; expose public client ID only when the implementation actually needs it.
-   Branding text: database/API, never hardcoded in build env.
-   Static assets: tenant folder + default fallback.

## 13. Testing strategy

-   Tenant code validation and path traversal tests.
-   Asset resolution per-file fallback tests.
-   Missing tenant folder fallback tests.
-   Missing default asset behavior.
-   Build artifact contains correct assets.
-   SSR metadata correct per tenant.
-   PWA manifest and icons correct.
-   CMS API adapter contract tests.
-   CMS unavailable timeout/fallback.
-   Google OAuth state/nonce/issuer/audience/signature tests.
-   Account creation and provider identity uniqueness.
-   Account linking collision tests.
-   Session rotation/revocation/CSRF tests.
-   Tenant isolation tests.
-   SEO canonical/sitemap/robots tests.
-   No secret/Mongoose in browser bundle.
-   E2E critical public pages and login.

## 14. Phases and acceptance criteria

### S0 --- Audit

-   [ ] Full source inventory.
-   [ ] Existing page/routes/API/models/assets documented.
-   [ ] SEO/i18n/PWA audit.
-   [ ] Confirm what must be preserved.
-   [ ] Review TM-Admin API contracts.

### S1 --- Foundation

-   [ ] Next.js App Router.
-   [ ] SSR Node runtime.
-   [ ] Server/API boundaries.
-   [ ] Error/logging/health.
-   [ ] Environment schema validation.
-   [ ] Build/deploy pipeline.

### S2 --- Tenant branding

-   [ ] `TM_TENANT_CODE`.
-   [ ] Tenant folder mapping.
-   [ ] Per-file fallback to default.
-   [ ] Path traversal prevention.
-   [ ] Logo/favicon/PWA/OG assets.
-   [ ] Build artifact verification.

### S3 --- Data integration

-   [ ] CMS API client.
-   [ ] Company/brand config.
-   [ ] Content/page/category.
-   [ ] Catalog if required.
-   [ ] Cache/revalidation.
-   [ ] Alternative data-source adapter.

### S4 --- Website features

-   [ ] Public pages/routes from audit.
-   [ ] Responsive layouts.
-   [ ] i18n.
-   [ ] SEO metadata/sitemap/robots.
-   [ ] PWA.
-   [ ] Forms/contact and integrations from source audit.

### S5 --- Customer authentication

-   [ ] Google OAuth/OIDC.
-   [ ] Local user records.
-   [ ] Provider identity linking.
-   [ ] Session management.
-   [ ] Customer account APIs/UI.
-   [ ] Tenant isolation and abuse protection.

### S6 --- Production readiness

-   [ ] SSR/API deploy independently.
-   [ ] Per-customer build tested.
-   [ ] Branding fallback tested.
-   [ ] Google OAuth production callback tested.
-   [ ] SEO/PWA verified.
-   [ ] Performance/security tests.
-   [ ] Runbook and rollback docs.

## 15. TM-Site Definition of Done

-   [ ] Website runs independently on Node server, with SSR.
-   [ ] API/backend is separate and can deploy/scale independently.
-   [ ] Does not require TM-Admin to build or boot; if no CMS is available, it uses a configured data adapter instead.
-   [ ] CMS integration uses API contracts, not direct Mongo schema coupling.
-   [ ] `TM_TENANT_CODE` selects the right assets.
-   [ ] Missing individual tenant files fall back to default.
-   [ ] Company/brand text comes from DB/API.
-   [ ] Google sign-in works safely.
-   [ ] Customer accounts are managed in the database.
-   [ ] Tenant isolation is tested.
-   [ ] SEO, sitemap, robots, PWA, and metadata match the tenant.
-   [ ] No secrets or Mongoose appear in browser bundles.
-   [ ] Per-customer build/deploy documentation exists.

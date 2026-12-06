# TM-Admin / TM-Site Architecture Consolidation Plan

> Status: Architecture proposal for owner review; this document does not claim that proposed Module Registry, public DTO contracts, or cross-system integration are already implemented.
> Repository reviewed: `tuanmjnh/nuxt4-cms`, branch baseline `main`.
> Scope: preserve and evolve the existing integrated management platform; define a safe contract for the customer-facing TM-Site.

## 1. Executive decision

Keep `nuxt4-cms` as the foundation of **TM-Admin**, a modular business-management platform. It is not only a CMS. The existing repository describes content, products, commerce, POS, inventory, purchasing, finance, HR, portals, notifications, providers/settings, users, roles, routes, and dynamic menus.

TM-Admin remains the system of record for business data and the authority for user identity, roles, CRM customers, suppliers, catalog, content, inventory, pricing, and orders.

TM-Site is a separate customer-facing storefront and experience layer. It owns its frontend and server API (BFF), but it must not connect directly to TM-Admin MongoDB or copy entire Admin documents. It consumes explicitly designed, versioned API responses containing only the fields required for storefront rendering, search, SEO, and customer actions.

**Do not rewrite the project or split every module into a separate service now.** Consolidate architecture and contracts first, then refactor incrementally behind existing APIs.

## 2. What the repository currently establishes

The following points are source-derived observations, not future-state assumptions:

- `README.md` describes one Nuxt 4 SPA + Nitro API application with MongoDB/Mongoose and modules for CMS content, products, commerce, POS, inventory, purchasing, finance, HR, customer/supplier portals, notifications, and system administration.
- The README describes 87 pages, 189 components, 62 composables, 22 Pinia stores, 40 Mongoose models, and 27 services. `docs/ARCHITECTURE.md` describes a later/different inventory (94 pages, 193 components, 66 composables, 23 stores, 43 models, 29 services). Treat these counts as documentation drift, not as a verified current count.
- Existing API namespaces include authentication and versioned route groups such as `admin`, `customer`, `supplier`, `public`, `notify`, `system`, and `root`.
- Existing authentication uses JWT, refresh tokens, persisted `UserSession` records, and server-side RBAC. The documented permission convention is `METHOD:/api/path`, sourced from role route permissions and `SystemRoute`.
- `User` already has a `type` classification (default `system`), embedded `profile`, `roleId`, `supplierId`, root/status/security fields, and a virtual `customerId` relationship.
- `Customer.userId` is currently required and unique. `StaffProfile.userId` is currently required and unique.
- `Supplier` is currently a supplier/company record and does not itself declare a `userId` field. The current association is represented from `User.supplierId`.
- The auth documentation says public registration creates a customer-type user. This is evidence that the current code already uses the User collection for more than internal staff/admin identities.
- The docs describe dynamic menus and a system route registry. The reviewed docs do not establish that a complete module installation/enablement registry already exists.

### Documentation discrepancy to resolve

Before claiming exact current implementation status, reconcile the README and architecture inventory, and re-run counts against the current tree. Keep documentation verification dates and counts generated from source. Do not copy stale counts into new docs.

## 3. Target system boundaries

### 3.1 TM-Admin — business control and data authority

TM-Admin owns:
- Internal/admin/staff identities and customer/supplier account identities, using the existing central User model unless a later migration decision explicitly changes this.
- Roles, permissions, system routes, sessions, authentication policy, and audit history.
- StaffProfile and HR data.
- Customer CRM records, customer segments, addresses, loyalty/metrics, and customer status.
- Supplier/company records, supplier relationships, purchasing, and supplier portal permissions.
- Product catalog, variants, SKU/barcode, categories, attributes, pricing, media references, and product publication status.
- CMS posts/pages/categories/tags/navigation/SEO publication data.
- Orders, quotations, inventory, warehouses, POS, purchasing, finance, and other enabled business domains.
- Provider credentials and integrations that are configured centrally.

TM-Admin APIs remain the only supported way for other applications to read or mutate authoritative Admin data.

### 3.2 TM-Site — customer experience and storefront BFF

TM-Site owns:
- Public storefront UI, navigation, product discovery, search UX, content rendering, SEO metadata, structured data, and SSR.
- Its own server API/BFF, which calls TM-Admin APIs and shapes responses for its pages.
- Short-lived cache and optional search index projections derived from TM-Admin public APIs/events.
- Non-authoritative storefront interaction state where needed (for example anonymous cart state or analytics), provided order/customer truth remains in TM-Admin.
- Customer-facing presentation and accessibility/performance concerns.

TM-Site must not:
- Connect to the TM-Admin MongoDB.
- Import Mongoose models from TM-Admin or query its collections.
- Receive full Admin model documents and filter them only in the browser.
- Expose internal supplier cost, margin, stock adjustment, staff, audit, private notes, unpublished content, credentials, or admin-only fields.
- Become a second source of truth for product, price, inventory, customer CRM, or order status.

### 3.3 Data flow

```mermaid
flowchart LR
  AdminUI[TM-Admin UI] --> AdminAPI[TM-Admin Nitro APIs]
  AdminAPI --> AdminDB[(TM-Admin MongoDB)]
  SiteUI[TM-Site SSR UI] --> SiteBFF[TM-Site Server API / BFF]
  SiteBFF -->|Versioned public DTO APIs| AdminAPI
  AdminAPI -->|Allowlisted data| SiteBFF
  SiteBFF --> SiteCache[(Optional Site cache / search projection)]
  SiteBFF --> SiteUI
  Customer[Customer browser] --> SiteUI
  SiteBFF -->|Customer auth / commerce actions| AdminAPI
```

TM-Site may have its own database for cache metadata, search projections, anonymous sessions, or local telemetry. It must not maintain a competing master copy of Admin business entities.

## 4. Identity, User, Profile, StaffProfile, Customer, Supplier

### 4.1 Keep User as the central identity principal

The existing code already has a shared `User` collection with a `type` discriminator, embedded `profile`, role association, session/security fields, and links to customer/supplier/warehouse records. Preserve this as the baseline rather than introducing a second password store in TM-Site.

Recommended conceptual responsibilities:

| Entity | Responsibility | Relationship |
|---|---|---|
| `User` | Login identity, credentials, account status, security, session ownership, identity classification | One identity may be associated with business profiles |
| `User.profile` | Common identity/contact/presentation profile | Embedded in User as today unless there is a proven need to normalize |
| `StaffProfile` | Employment-specific data: position, work status, HR lifecycle | `userId` required; one staff profile per staff identity in the current model |
| `Customer` | CRM/business customer record: code, segments, addresses, loyalty, metrics, notes/status | Current `userId` required + unique; keep for registered customer accounts |
| `Supplier` | Supplier organization/business partner record | Current association is `User.supplierId`; do not force supplier organization to be a login identity |
| `SupplierContact` (future, if required) | One or more people/accounts representing a supplier | Links supplier organization to one or more User identities |

A person may have more than one business relationship over time. Do not encode every business relationship only in `User.type` if the product later needs a person to be both staff and customer. Treat `type` as account classification / primary portal context, while business profiles and explicit permissions determine what the account can do.

### 4.2 Account types and authorization boundaries

Define and document stable account types, based on actual supported flows:
- `system` / internal: root, admin, manager, staff accounts.
- `customer`: customer-facing account for TM-Site/customer portal.
- `supplier`: supplier portal account associated with a Supplier organization.
- Additional types only when a real use case and route policy exist.

Important: `type` is not a substitute for authorization. Every protected API must still check active session, account status, role/permission, resource ownership, and portal boundary. A customer token must never gain admin access merely because it is a valid JWT.

For token/session design, add or verify:
- Explicit token audience / application context (e.g. admin, customer-site, supplier-portal).
- Issuer and expiry validation.
- Session revocation and account-disable checks.
- Server-side resource ownership checks for customer orders, addresses, and supplier purchase orders.
- Separate cookie names and secure cookie scope where applications share a parent domain.
- CSRF protection for cookie-authenticated state-changing requests.
- Rate limits and abuse protection on public login/register/recovery endpoints.

Do not share a broad admin bearer token with browser JavaScript on TM-Site. Prefer HttpOnly secure cookies on the Site origin and server-to-server token validation/exchange. If TM-Site and TM-Admin are deployed on different origins, define a deliberate auth integration contract rather than copying JWT secrets casually.

### 4.3 Customer model decision

The current `Customer.userId` is required and unique. This is coherent if every Customer record represents a registered account.

If the business needs walk-in, imported, phone-only, POS, or guest customers before account registration, introduce a separate CRM identity state without breaking existing records:
- Option A (preferred for future CRM breadth): make `Customer.userId` optional and sparse-unique; registered customers link to User, while walk-in/guest/imported CRM records can exist without login.
- Option B: keep Customer strictly account-backed and introduce a separate `CustomerLead` / `GuestCustomer` record for non-account CRM identities.

Choose one option only after checking all code paths that assume `Customer.userId` is mandatory, including POS, order creation, portal registration, imports, reports, and customer lookup. Do not simply remove `required: true` without a migration and duplicate-link audit.

### 4.4 Supplier model decision

Keep `Supplier` as the organization/business partner. Current `User.supplierId` supports linking an account to a supplier. This is adequate if each supplier organization has one portal login.

If suppliers need multiple contacts or accounts, add a join model such as `SupplierContact`:
- `supplierId`
- `userId`
- `contactRole` / permission scope
- `isPrimary`, status, timestamps

Avoid adding a single mandatory `Supplier.userId` if multiple supplier contacts are expected. Ensure supplier users can only access records belonging to their linked supplier organization.

### 4.5 Profile data and sensitive fields

Keep common profile attributes in `User.profile` if that is the established contract. Keep HR-only information in StaffProfile and CRM-only information in Customer. Do not put payroll, identity documents, private customer notes, supplier commercial terms, or privileged fields into the public profile object.

Never serialize password hashes, TOTP secrets, recovery codes, internal notes, or other sensitive properties. Existing `User.toJSON()` removes several security fields; verify all API serializers and populated nested documents as well.

## 5. Modular platform architecture

### 5.1 Three separate concepts

Do not confuse:
1. **Installed** — module code exists in the deployment/build.
2. **Enabled** — module is activated for this TM-Admin deployment/tenant/business profile.
3. **Authorized** — the current user has permission to use a route/action/resource inside an enabled module.

A hidden menu is not module disablement. A disabled module must reject its APIs and background jobs as well as hide its navigation.

### 5.2 Proposed module registry

This is a target design proposal; do not assume it exists today.

Use a code-owned manifest as the source of module identity and dependencies, plus database configuration for enablement and settings.

Example manifest:

```ts
export interface ModuleManifest {
  id: string
  name: string
  version: string
  category: 'system' | 'cms' | 'catalog' | 'commerce' | 'operations' | 'business' | 'integration'
  dependencies: string[]
  capabilities: string[]
  routeGroups: string[]
  permissionKeys: string[]
  defaultEnabled: boolean
  configurable: boolean
}
```

Suggested module groups (final IDs must be reconciled with current folders/routes):
- `system`: users, roles, routes, sessions, system config, audit, module settings.
- `media`: media library and media-provider integration.
- `cms`: posts, pages, content categories, tags, menus, SEO.
- `catalog`: products, variants, attributes, categories, pricing, product media.
- `customer`: CRM, customer segments, customer portal account profile.
- `supplier`: supplier organizations, contacts, supplier portal.
- `commerce`: cart/checkout/order lifecycle, quotations if present.
- `pos`: counter sales.
- `inventory`: stock, warehouses, adjustments, transfers, reservations.
- `purchasing`: suppliers, purchase orders, goods receipt.
- `shipping`: carriers, rates, shipments and tracking if present.
- `finance`: payments, transactions, debts, reports.
- `hr`: staff, attendance, payroll.
- `notifications`: in-app, Web Push, FCM.
- `integrations`: Google, Cloudinary, mail, and other provider connections.

Potential dependency rules (verify against actual workflows before enforcing):
- `system` is mandatory and cannot be disabled.
- `cms` may depend on `system` and `media`.
- `catalog` may depend on `system` and `media`.
- `commerce` depends on `catalog` and `customer`; shipping is optional.
- `pos` depends on `catalog`, `customer`, and usually `inventory`.
- `purchasing` depends on `supplier` and `inventory`.
- `finance` integrates with commerce/purchasing but should not be assumed to require every upstream module.
- `hr` depends on `system`, not on CMS/catalog.
- `notifications` and `integrations` are shared capabilities with explicit dependencies.

### 5.3 Module state model

Persist configuration separately from manifests:

```ts
interface ModuleSetting {
  moduleId: string
  enabled: boolean
  settings: Record<string, unknown>
  updatedAt: number
  updatedBy: string
}
```

For a multi-tenant deployment, scope this record by tenant/app/site. If the current deployment is single-tenant, do not add tenant complexity prematurely; preserve a scope field or repository abstraction only if a real multi-tenant requirement exists.

### 5.4 Module enforcement points

A module gate must be applied consistently:
- Admin navigation generation.
- Frontend route middleware and page entry.
- Nitro API middleware / route-group guards.
- Service entry points and cross-module workflows.
- Scheduled jobs, webhooks, event consumers, and notification handlers.
- Seed and migration commands.

Rules:
- Disabled module => APIs return a stable `MODULE_DISABLED` response (or documented 404 policy), jobs do not run, and UI routes are unavailable.
- Enabled module + missing permission => `403`.
- Missing/invalid session => `401`.
- Unknown module ID in config => fail closed and log a configuration warning.
- Mandatory System module cannot be disabled.
- Dependency validation prevents disabling a required module while dependent modules remain enabled.

### 5.5 Module profile presets

Provide presets as convenience templates, not hard-coded product editions:
- **CMS + Website**: System, Media, CMS, Catalog, Customer (only if customer account/CRM flows are needed), Notifications, Integrations.
- **Commerce**: System, Media, Catalog, Customer, Commerce, Inventory, Supplier, Purchasing, Shipping (if used), Notifications, Integrations.
- **Full Business**: all supported modules including POS, Finance, HR, and portals.

A preset applies a proposed enabled-module set; an administrator can adjust it afterward. Module availability and user permissions remain separate.

## 6. TM-Admin API contracts for TM-Site

### 6.1 API ownership

TM-Admin exposes versioned business APIs. TM-Site exposes its own BFF endpoints to its frontend and calls TM-Admin server-to-server.

Do not let the Site browser call privileged Admin APIs directly. TM-Site BFF is responsible for:
- Validating the incoming Site session.
- Calling the appropriate Admin API with a narrowly scoped credential/token.
- Validating and mapping the response.
- Returning a stable Site-facing response.
- Applying cache policy and error normalization.

### 6.2 Public API surface to define

Start with read-only APIs that power SEO and discovery:

| Capability | Suggested contract | Required behavior |
|---|---|---|
| Storefront bootstrap | `GET /api/v1/public/site-config` | Public brand, locale, currency, navigation refs, feature flags only |
| Navigation | `GET /api/v1/public/navigation` | Published menu items only; no internal route permissions |
| Home page | `GET /api/v1/public/home` | Curated sections and public content/product references |
| Product listing | `GET /api/v1/public/products` | Pagination, query, category, brand, attributes, availability, sort |
| Product detail | `GET /api/v1/public/products/:slug` | Published product detail DTO, variants and public media |
| Categories | `GET /api/v1/public/categories` | Published hierarchy and SEO fields |
| Search | `GET /api/v1/public/search` | Normalized query, filters, sort, pagination, facets |
| Content resolver | `GET /api/v1/public/resolve/:slug` | Resolve only published public page/post/category/product routes |
| Related products | `GET /api/v1/public/products/:id/related` | Public related-product cards |
| Sitemap feed | `GET /api/v1/public/seo/sitemap` | Canonical public URLs and last-modified timestamps |

Exact route names should be aligned with existing handlers before implementation. Do not create duplicate endpoints if equivalent safe endpoints already exist.

Customer and commerce APIs are separate authenticated contracts:
- Register/login/logout/refresh/profile.
- Customer addresses and preferences.
- Cart validation.
- Checkout/order creation.
- Order history and order tracking.
- Wishlist only if the feature is required.

### 6.3 DTO allowlist examples

Never return raw Mongoose documents. Define DTO schemas in a shared contract package or a dedicated API-contract folder.

Example card:

```ts
export interface PublicProductCard {
  id: string
  slug: string
  name: string
  sku?: string
  shortDescription?: string
  thumbnail?: PublicMedia
  price?: PublicPrice
  brand?: PublicTaxonomyRef
  category?: PublicTaxonomyRef
  badges?: string[]
  availability?: 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown'
  canonicalUrl: string
}
```

Example detail:

```ts
export interface PublicProductDetail extends PublicProductCard {
  description?: string
  gallery: PublicMedia[]
  variants: PublicProductVariant[]
  attributes: PublicAttribute[]
  seo: PublicSeo
  breadcrumbs: PublicBreadcrumb[]
  relatedProductIds?: string[]
  updatedAt: string
}
```

Do not expose by default:
- Internal Mongo fields and raw populated documents.
- Cost price, supplier price, margin, profit, internal discounts.
- Warehouse-level quantities, reserved stock details, serial/IMEI data.
- Internal notes, audit history, deleted records, staff/user IDs.
- Draft/unpublished content or private media URLs.
- Provider credentials, integration secrets, internal feature flags.

Expose price and availability only according to the business's publication and pricing rules. Do not assume every product has a public price.

### 6.4 Search and SEO requirements

TM-Site's primary product experience should be designed around:
- Search by product name, SKU/code, brand, category, and supported attributes.
- Vietnamese accent-insensitive matching, while preserving original display text.
- Autocomplete with bounded result count and request debounce.
- Facets derived from the active result set.
- Sort options that are explicitly supported by Admin data.
- Stable pagination/cursor behavior.
- Canonical category/product URLs and meaningful metadata.
- SSR for indexable pages.
- Sitemap generation from published records only.
- Noindex/canonical policy for arbitrary filter combinations and search query URLs.
- Cache invalidation when product/content publication, slug, price, or availability changes.

Do not build a search index by copying every MongoDB field. Build a minimal projection from public DTOs or domain events.

### 6.5 Caching and invalidation

Define caching per resource:
- Public site config/navigation: moderate TTL; invalidate on menu/config publish.
- Product/category/content pages: cache by slug/ID + locale + site/channel; invalidate on publish/update/unpublish.
- Search: short TTL; include normalized query and filter signature in the cache key.
- Customer-specific/cart/order responses: private, never shared-cache.
- Auth/session endpoints: no shared cache.

Prefer event/webhook invalidation from TM-Admin to TM-Site. If event delivery is not implemented, use bounded TTL plus a documented manual purge path. Events must be idempotent and versioned.

## 7. Database ownership and consistency

| Data | Source of truth | TM-Site copy |
|---|---|---|
| User credentials and sessions | TM-Admin identity/auth | No password copy; Site session/token reference only |
| StaffProfile | TM-Admin | None |
| Customer CRM | TM-Admin | Minimal transient display/cache data only |
| Supplier and contacts | TM-Admin | None |
| Product/catalog/pricing | TM-Admin | Public search/cache projection only |
| Content/pages/SEO | TM-Admin | Render cache/projection only |
| Inventory/availability | TM-Admin | Public availability projection only |
| Orders/payments | TM-Admin designated commerce API | Read-only customer order view cache only if safe |
| Anonymous browsing/cart state | TM-Site may own | Yes, non-authoritative until validated at checkout |
| Analytics events | TM-Site may own or send to analytics provider | Yes, according to privacy policy |

Cross-system writes must be commands to TM-Admin APIs, not direct writes to a replicated Site database. Checkout must revalidate price, stock, customer status, and shipping rules at the authoritative Admin/commerce boundary.

## 8. Migration and implementation phases

This is a staged plan. Do not combine all phases into one large refactor.

### Phase 0 — Baseline and safety audit

Deliver:
- Current route/model/service inventory generated from source.
- Reconciled README/architecture counts.
- Existing module boundaries and cross-import map.
- Existing public endpoints and response field audit.
- User type / Customer / Supplier / StaffProfile creation-flow map.
- Existing tests and baseline typecheck/build results.

Exit criteria:
- No architectural assumption is treated as implemented without code evidence.
- Existing APIs and workflows are mapped before changing schemas.

### Phase 1 — Domain boundaries and identity contract

Deliver:
- Identity/account-type specification.
- Profile vs StaffProfile vs Customer vs Supplier responsibilities.
- Explicit admin/customer/supplier token audiences or equivalent application-context validation.
- Ownership checks for customer and supplier resources.
- Backward-compatible serialization and migration plan.

Exit criteria:
- Customer sessions cannot access admin endpoints.
- Supplier sessions are scoped to their supplier organization.
- Existing accounts remain able to log in during migration.

### Phase 2 — Module Registry

Deliver:
- Code-owned module manifests.
- Persisted enabled-module configuration.
- Dependency validation.
- Server-side module guard.
- Menu and frontend route integration.
- Tests for disabled module API behavior and dependency conflicts.

Exit criteria:
- Turning a module off blocks its APIs and jobs, not just its menu.
- System remains available and cannot be disabled.
- RBAC still applies independently within enabled modules.

### Phase 3 — Public API and DTO contracts

Deliver:
- Zod schemas/types for public product, category, content, navigation, search, and site config DTOs.
- Field allowlist serializers.
- Pagination/filter/sort contract.
- API versioning and error contract.
- Integration tests asserting private fields never appear.

Exit criteria:
- TM-Site can render required pages without importing Admin models or accessing Admin DB.
- Public responses contain only allowlisted fields.

### Phase 4 — TM-Site BFF and SSR integration

Deliver:
- Server-side Admin API client with scoped credentials.
- Site BFF endpoints.
- SSR pages for home, category, search, product detail, content.
- SEO metadata, canonical URLs, sitemap and robots policy.
- Cache policy and invalidation mechanism.

Exit criteria:
- Public pages render with SSR.
- No Admin secrets or privileged tokens are shipped to the browser.
- Search and product detail remain functional during safe cache fallback behavior.

### Phase 5 — Customer and commerce journeys

Deliver:
- Site customer login/register integration with central User identity.
- Customer profile/address flows.
- Cart and checkout command contract.
- Order history and tracking.
- Account disable/revoke behavior propagated to Site.

Exit criteria:
- No duplicated password store.
- Checkout revalidates authoritative business data.
- Customers can access only their own records.

### Phase 6 — Operational hardening and documentation

Deliver:
- Contract tests, security tests, load tests for search/list endpoints.
- Structured logs, trace IDs, API latency/error metrics.
- Cache invalidation replay/retry handling.
- Updated docs and deployment runbooks.

Exit criteria:
- Build/typecheck/lint/tests pass.
- Failure modes and rollback procedures are documented.
- API contract changes are versioned and tested.

## 9. Required test matrix

| Area | Test |
|---|---|
| Module state | Disabled module rejects API calls and scheduled jobs |
| Dependencies | Cannot disable a required dependency while dependent module is enabled |
| RBAC | Enabled module still requires route/action permission |
| Identity | Customer token rejected by admin-only route |
| Identity | Supplier account can access only its linked supplier resources |
| Customer ownership | Customer A cannot read/update Customer B's order/address |
| Public DTO | Response contains only allowlisted public fields |
| Publication | Draft/unpublished/deleted products and pages are not public |
| Search | Accent-insensitive Vietnamese query and pagination are stable |
| SEO | Canonical URL, metadata, sitemap and robots behavior are correct |
| Cache | Publish/update/unpublish invalidates relevant public cache |
| Checkout | Price/availability are revalidated by the authoritative API |
| Resilience | TM-Admin timeout produces controlled Site error/fallback, not stale private data |

## 10. Repository documentation updates required

After Phase 0 verifies the code, update:
- `README.md`: TM-Admin positioning, actual module inventory, current counts.
- `docs/ARCHITECTURE.md`: boundaries, module registry status, data ownership, TM-Site integration.
- `docs/AUTH_SESSIONS.md`: account types, token audiences/application context, customer/supplier isolation.
- `docs/modules/SYSTEM_MODULE.md`: module manifests, enablement, RBAC distinction.
- `docs/modules/CATALOG_MODULE.md`: public product DTO and publication rules.
- `docs/modules/CONTENT_MODULE.md`: public content resolver, canonical/SEO behavior.
- `docs/API_REFERENCE.md`: public API contracts and response schemas.
- New `docs/TM_SITE_API_CONTRACT.md`: API consumer contract, DTOs, caching, errors, auth, and invalidation.
- New `docs/MODULE_REGISTRY.md`: manifest schema, enablement, dependencies, guards, and tests.

Documentation must clearly label each feature as **implemented**, **partially implemented**, **planned**, or **not verified**.

## 11. Explicit non-goals

- Do not rewrite the application into microservices now.
- Do not split every module into a separate repository/package.
- Do not copy Admin Mongoose models into TM-Site.
- Do not make TM-Site connect directly to Admin MongoDB.
- Do not create a second customer password database.
- Do not treat dynamic menus as a complete module registry.
- Do not claim HR, finance, shipping, quotations, or other workflows are production-complete solely because docs or routes exist.
- Do not remove or rename existing APIs until usage and migration compatibility are audited.

## 12. Owner decisions still required

These decisions affect schema/API implementation and should be confirmed before destructive migrations:

1. **Customer records without login:** Should POS/import/phone-only/guest customers exist before a User account? If yes, choose optional sparse-unique `Customer.userId` or a separate lead/guest entity.
2. **Supplier account cardinality:** Is one login per supplier organization sufficient, or can a supplier have multiple staff/contact accounts? If multiple, introduce `SupplierContact`.
3. **TM-Site authentication deployment:** Will TM-Site delegate customer authentication to TM-Admin over a server-to-server contract, or will both be behind a shared identity service? In either case, keep one credential authority and enforce distinct audiences/scopes.
4. **Module enablement scope:** Is each deployment a single business, or must module enablement vary by tenant/site inside one deployment? Start with the simplest scope that matches actual deployment.
5. **Commerce authority:** Confirm TM-Admin's commerce API remains authoritative for price validation, stock validation, checkout, orders, and order status.

## 13. Source references

Repository files reviewed for this proposal:
- [README.md](../README.md)
- [docs/INDEX.md](INDEX.md)
- [docs/ARCHITECTURE.md](ARCHITECTURE.md)
- [docs/API_REFERENCE.md](API_REFERENCE.md)
- [docs/AUTH_SESSIONS.md](AUTH_SESSIONS.md)
- [server/models/User.ts](../server/models/User.ts)
- [server/models/Customer.ts](../server/models/Customer.ts)
- [server/models/StaffProfile.ts](../server/models/StaffProfile.ts)
- [server/models/Supplier.ts](../server/models/Supplier.ts)

External application contract target:
- TM-Site is a consumer of TM-Admin APIs; it is not a second CMS database or a direct MongoDB client.

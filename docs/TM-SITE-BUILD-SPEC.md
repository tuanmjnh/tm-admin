# TM-Site — Product, Architecture & UI Build Specification

> **Status:** Target specification for a separate TM-Site application. This document does not claim that TM-Site or the proposed APIs already exist.
> **Date:** 2026-12-06
> **Stack:** Next.js App Router + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui
> **Visual direction:** Linear Flat Glassmorphism + Bento UI, with Light / Dark / System themes
> **System boundary:** TM-Admin owns business data and rules; TM-Site owns the customer experience and its BFF.

---

## 1. Purpose and product definition

TM-Site is the customer-facing website/storefront for products, categories, content and company information managed through TM-Admin. It is a separate, independently deployable Next.js application. It owns its frontend, server rendering, SEO and a server-side Backend-for-Frontend (BFF).

TM-Site is a consumer of TM-Admin APIs, not a second CMS or business-management database. It must consume explicit, versioned, allowlisted DTOs. It must never connect directly to TM-Admin MongoDB, import TM-Admin Mongoose models, or expose privileged Admin credentials in browser code.

### Product outcomes

1. Fast, useful product browsing, category navigation, search and product detail experiences.
2. Strong technical SEO through SSR, metadata, canonical URLs, structured data, sitemap and robots policy.
3. A consistent responsive experience across desktop, tablet and mobile.
4. A reusable component and page-section system that can support additional brands and storefronts without duplicating the UI.
5. First-class Light and Dark themes, not a dark theme added as an afterthought.
6. Safe integration with TM-Admin through a typed API client, BFF and explicit data contracts.
7. A foundation for customer accounts, cart and checkout after the relevant owner decisions and API contracts are approved.

### Non-goals

- No second CMS or administration dashboard.
- No duplicate master copy of products, prices, inventory, customers, suppliers or orders.
- No direct database access to TM-Admin.
- No independent customer password store.
- No microservice split or plugin framework without a demonstrated requirement.
- No assumed API endpoints merely because a route is proposed in this document.

---

## 2. Architecture and system boundaries

### 2.1 Responsibility matrix

| Capability | TM-Admin | TM-Site |
|---|---|---|
| Product/catalog records | Authoritative owner | Public DTO consumption and presentation |
| Product publication and source SEO fields | Authoritative owner | Renders published content |
| Price and pricing rules | Authoritative owner | Displays public values returned by API |
| Inventory and availability | Authoritative owner | Displays public availability returned by API |
| Customer CRM | Authoritative owner | Customer-facing presentation only |
| Credentials and identity | Credential authority, subject to D3 | No independent password database |
| Orders and commerce state | Authoritative owner, subject to D5 | Customer-facing actions through approved APIs |
| Content and navigation | Public source of truth | Public rendering |
| Public frontend and SEO | Not the storefront renderer | Owner |
| Site BFF and server-side adapter | Publishes API contracts | Owner |
| Theme and presentation | Supplies public brand/configuration values | Applies design tokens and components |

### 2.2 Runtime flow

~~~mermaid
flowchart TB
  Browser[Customer browser]
  Site[TM-Site Next.js UI]
  BFF[TM-Site server BFF]
  API[TM-Admin versioned API]
  DB[(TM-Admin MongoDB)]
  Cache[(Optional derived Site cache)]

  Browser --> Site
  Site --> BFF
  BFF -->|Server-to-server, scoped access| API
  API --> DB
  API -->|Allowlisted DTOs| BFF
  BFF <--> Cache
  BFF --> Site
  Site --> Browser
~~~

Rules:

- The browser calls TM-Site routes and components. It never receives TM-Admin service credentials.
- TM-Site server code calls TM-Admin through a dedicated, server-only client.
- TM-Admin remains the authority for business mutations.
- Any Site cache or search projection is derived and disposable, not authoritative.
- Cross-system writes use documented TM-Admin commands only.
- Do not place MongoDB URIs, Admin session secrets or broad service credentials in the Site environment.

### 2.3 TM-Platform and TM-Hub boundaries

- TM-Site must run independently from TM-Hub.
- Do not require tm-hub-client for ordinary public catalog rendering.
- tm-hub-client is the SDK for TM-Hub control-plane features. It is not the TM-Admin public API client.
- tm-platform packages may be used only when they are provider-neutral, React/Next-compatible and do not force a TM-Hub dependency.
- Do not import Vue/Nuxt components or the Vue-based tm-platform UI package into this React application.
- Do not assume an @tuanmjnh/tm-admin-client package already exists. Until an API SDK is approved and published, keep the Site API adapter inside TM-Site.
- A future shared contract package may contain DTO schemas, types and client contracts, but never TM-Admin server models or secrets.

---

## 3. Required technology stack

| Layer | Required choice | Implementation rule |
|---|---|---|
| Framework | Next.js App Router | Server rendering and route-level loading/error boundaries |
| UI runtime | React 19 | Prefer Server Components; add Client Components only for interaction |
| Language | TypeScript | Strict mode; no untyped external API payloads |
| Styling | Tailwind CSS v4 | Central semantic tokens, not scattered one-off CSS |
| Components | shadcn/ui for Next.js | Source-owned components that may be customized |
| Primitives | Radix UI through shadcn/ui | Accessible primitives and portal-based overlays |
| Variants | class-variance-authority | Standardized variants |
| Class helper | cn() | Consistent Tailwind class merging |
| Icons | lucide-react | Consistent size and stroke style |
| Forms | React Hook Form + Zod where needed | Server validation remains mandatory |
| Theme | next-themes or equivalent SSR-safe provider | Light, Dark and System |
| API validation | Zod | Validate every external response at the server boundary |
| Tests | Vitest, React Testing Library, Playwright | Unit, component, contract and browser coverage |

Version policy:

- Choose currently supported stable versions compatible with the deployment environment at repository initialization.
- React 19 is the intended baseline to align with the current TM-Admin direction, subject to the selected Next.js release compatibility.
- Pin dependencies and commit the lockfile. Do not perform major upgrades as incidental work.
- Record exact versions in the Site README.
- Install only dependencies needed by TM-Site; do not clone the entire TM-Admin package list.

### Next.js implementation rules

1. Use App Router and route groups to organize public, account and commerce experiences.
2. Prefer Server Components for pages, layout, data loading and SEO-critical content.
3. Use Client Components for controls such as search input, variant selection, gallery navigation, filter drawer, cart interaction and theme selection.
4. Keep Admin credentials and server-only modules behind server boundaries.
5. Do not add MongoDB or Mongoose unless an independently approved Site-owned data requirement exists.
6. Use route-level metadata, loading, error and not-found handling.
7. Avoid turning every page into a Client Component.
8. Use next/image with an explicit allowlist of approved media hosts.
9. Use route handlers as the BFF when browser-facing session or mutation operations are required.
10. Keep the Admin API client independent from React components.

### Suggested project structure

Adapt this structure to the actual repository. Inspect existing files before creating duplicates.

~~~text
src/
  app/
    (public)/
      page.tsx
      products/page.tsx
      products/[slug]/page.tsx
      categories/[slug]/page.tsx
      search/page.tsx
      content/[slug]/page.tsx
      about/page.tsx
      contact/page.tsx
    (account)/
      account/page.tsx
      account/profile/page.tsx
      account/orders/page.tsx
    (commerce)/
      cart/page.tsx
      checkout/page.tsx
    api/v1/
      public/
      account/
      cart/
      checkout/
    layout.tsx
    loading.tsx
    error.tsx
    not-found.tsx

  components/
    ui/             # shadcn/ui primitives
    site/           # reusable site composites
    layout/         # header, footer, navigation, shell
    storefront/     # product, category, price, availability
    content/        # CMS block renderer and rich content
    sections/       # reusable landing-page sections
    account/        # customer account UI
    commerce/       # cart and checkout UI

  lib/
    api/            # Admin API client, DTO schemas and errors
    cache/
    config/
    seo/
    i18n/
    utils/
    design-tokens/

  server/
    auth/
    services/
    loaders/

  styles/
    globals.css
    themes.css

  types/

tests/
  unit/
  components/
  contract/
  e2e/
~~~

Names may change, but preserve the separation between primitives, composites, domain UI, page sections, server services and contracts.

---

## 4. Visual system — Linear Flat Glassmorphism + Bento UI

### 4.1 Design intent

The site should feel modern, calm, precise and premium. Combine the clarity of Linear-style interfaces with restrained glass surfaces and Bento composition. Since this is a public storefront, product understanding, trust, readability and conversion take priority over decoration.

Core principles:

- Flat before dimensional: clear surfaces, thin borders and restrained shadows.
- Glass is an accent for selected navigation, floating controls and overlays, not a treatment applied to every surface.
- Bento composition groups related content into modular blocks with intentional size variation and consistent spacing.
- Maintain strong hierarchy for page title, product name, price, availability and primary action.
- Use generous whitespace without wasting screen area.
- Keep radii, spacing, icon sizes, motion and typography consistent.
- Avoid excessive glow, heavy blur, strong gradients, deep shadows and noisy backgrounds.
- Do not use oversized admin-style statistic cards on public pages unless the content genuinely benefits from them.

### 4.2 Theme architecture

Create semantic CSS variables. Components must consume tokens rather than hardcoded colors.

Required token groups:

| Group | Semantic purpose |
|---|---|
| Background | page, elevated page, subtle section |
| Surface | card, glass, popover, modal |
| Text | primary, secondary, muted, inverse |
| Border | hairline, strong, focus |
| Accent | primary action, hover, selected |
| Status | success, warning, danger, info |
| Product | price, old price, promotion, availability |
| Overlay | scrim, glass overlay, floating control |
| Focus | visible keyboard focus ring |

Theme requirements:

- Support Light, Dark and System.
- System preference is the default unless the owner chooses another default.
- Persist explicit user choice without hydration mismatch or theme flash.
- Theme all shadcn/ui primitives and all composite components.
- Verify text, control, border and focus contrast in both themes.
- Backplates, captions and overlays around images must adapt to the active theme.
- Switching themes must not shift layout or cause visible content jumps.

### 4.3 Responsive layout

- Mobile-first, then tablet and desktop.
- Centralize content max-width, gutters, breakpoints and spacing scale.
- Avoid horizontal overflow at 320px and above.
- Use desktop mega-menu only where the catalog hierarchy needs it.
- Use an accessible sheet/drawer for mobile navigation.
- Move product filters into a mobile drawer on narrow screens.
- Product gallery must support touch, not hover alone.
- All dialogs, drawers, popovers and menus must manage focus and render through accessible portals.
- Define sticky header behavior carefully so it does not consume too much mobile viewport.

### 4.4 Typography, imagery and motion

- Choose a legible Vietnamese/Latin font with correct Vietnamese glyph coverage.
- Define a consistent scale for display, page title, section title, body, label and metadata.
- Product names and prices must remain readable at mobile widths.
- Use locale-aware currency/date formatting and tabular numerals where useful.
- Preserve image aspect ratios where appropriate and use deliberate crops for cards/banners.
- Reserve image space to prevent layout shift.
- Provide alt text and neutral fallbacks for missing media.
- Never create synthetic products or fake product photography as production data.
- Use subtle transitions and respect prefers-reduced-motion.
- Do not delay navigation or purchase actions for decorative animations.

---

## 5. Reusable component architecture

### 5.1 Three UI layers

**Layer 1 — shadcn/ui primitives in components/ui**

Typical primitives: Button, Input, Textarea, Label, Checkbox, RadioGroup, Switch, Card, Badge, Separator, Skeleton, Avatar, Dialog, Sheet, Drawer, Popover, Tooltip, DropdownMenu, Tabs, Accordion, Select, Command, Breadcrumb, Pagination and Sonner.

Use accessible primitives as the foundation. Do not repeat primitive markup inside every feature.

**Layer 2 — reusable Site composites**

Keep cross-page composites in components/site or an equivalent shared folder:

- SiteContainer and SectionContainer.
- PageHeading and SectionHeading.
- GlassPanel and BentoPanel.
- ResponsiveModal and ResponsiveDrawer.
- SearchField and SearchOverlay.
- ThemeToggle and Breadcrumbs.
- EmptyState, ErrorState and LoadingState.
- SectionHeader and SectionActions.
- ResponsiveImage.
- PriceDisplay and AvailabilityBadge.

These components compose shadcn/ui primitives and own consistent behavior.

**Layer 3 — domain and page-section components**

Store domain presentation components in their relevant folders:

- ProductCard, ProductCardCompact, ProductGrid and ProductList.
- ProductGallery, ProductVariantSelector and ProductAttributeList.
- ProductPrice and ProductAvailability.
- CategoryCard and CategoryNavigation.
- ProductFilterPanel and ProductSortSelect.
- SearchSuggestions and ContentCard.
- ArticleHeader and RichContentRenderer.
- HeroSection and FeaturedProductsSection.
- CategoryBentoSection and PromotionalBanner.
- TrustHighlights, BrandStorySection and NewsletterSection.
- FooterColumns.

Create a component only when it has one clear reusable responsibility. Avoid giant components with many unrelated boolean flags.

### 5.2 Component implementation standard

Every reusable component should have:

- One clear responsibility.
- Explicit TypeScript props and sensible defaults.
- Composition slots/children where layout flexibility is needed.
- CVA variants only for real design variants.
- Semantic HTML and accessible labels.
- Responsive behavior defined centrally.
- Light and Dark token support.
- No direct dependency on Admin API calls.
- No hardcoded brand content where configuration or props should be used.
- Tests for non-trivial behavior.

Data fetching belongs in server loaders or domain services, not in low-level UI primitives.

### 5.3 Content-driven page sections

Support reusable sections that can be composed into a home page or CMS landing page. A section registry may map a safe, versioned block type to a known React component.

Rules:

- Render only explicitly supported block types.
- Validate block payloads with Zod before rendering.
- Unknown blocks must fail safely and be observable.
- Never evaluate arbitrary code from CMS data.
- Rich HTML must be sanitized and rendered through a controlled renderer.
- Do not accept arbitrary CSS, scripts, inline event handlers or executable templates from Admin data.
- Admin owns published block data; TM-Site owns presentation and supported React renderers.

---

## 6. Site shell and initial page experience

### 6.1 Global shell

Build a consistent shell with:

- Optional announcement bar controlled by public configuration.
- Header with logo, primary navigation, search, account entry and cart entry when enabled.
- Desktop mega-menu only where appropriate.
- Mobile navigation sheet with clear close/back behavior.
- Main content container.
- Footer with company data, navigation, contact/support and legal links.
- Utility controls only when they improve usability.

Navigation must work by keyboard, touch and pointer. Hover must not be the only way to open a menu.

### 6.2 Initial route map

The routes below are a recommended baseline. Reconcile them with first-release business requirements before implementation.

| Route | Purpose | Rendering |
|---|---|---|
| / | Home and curated discovery | Server-rendered |
| /products | Product discovery | Server-rendered |
| /products/[slug] | Product detail | Server-rendered |
| /categories/[slug] | Category listing/landing | Server-rendered |
| /search | Search results and filters | Server-rendered initial state |
| /content/[slug] | Public page/article | Server-rendered |
| /about | Company information | Server-rendered |
| /contact | Public contact information/form | Server-rendered shell |
| /account/* | Customer account | Blocked by D3 |
| /cart | Cart review | Requires D5-compatible validation |
| /checkout | Checkout/order creation | Blocked by D3 and D5 |
| /orders/* | Customer orders | Blocked by D3 and Admin ownership APIs |

Do not create many empty routes. Implement only the agreed release scope.

### 6.3 Home page composition

Build the home page from reusable sections rather than one large component. Possible sections:

1. Hero with a clear value proposition and primary action.
2. Featured categories in a Bento composition.
3. Featured, new or trending product collections.
4. Active campaign/promotion banner when data exists.
5. Brand story or trust highlights.
6. Published article/content section.
7. Contact/support/newsletter section when required.

Render a section only when valid public data exists. Do not show empty promotional containers.

### 6.4 Product listing and search

Required capabilities, only where supported by the Admin contract:

- Search by name and approved public identifiers such as SKU.
- Category and brand navigation.
- Supported attributes and facets.
- API-defined sorting.
- Stable pagination or cursor-based loading.
- Selected-filter state and reset.
- Loading, empty, error and unavailable states.
- Mobile filter drawer.
- Grid/compact card variants where justified.

Rules:

- Do not infer unsupported filters from arbitrary product fields.
- Do not silently discard query parameters that affect search state.
- Define canonical/noindex behavior for arbitrary filter and search URLs.
- Debounce interactive requests and cancel stale requests.
- Vietnamese accent-insensitive search is a backend contract requirement; preserve original display text.
- Do not copy every Admin field into an independent search index.

### 6.5 Product detail

Recommended content:

- Breadcrumbs and product gallery.
- Product name, public code and public badges.
- Public price/promotion, only when supplied.
- Public availability, only when supplied.
- Variants and quantity controls when applicable.
- Primary customer action, subject to commerce contract.
- Description, attributes and related products.
- SEO metadata and structured data.

Never fabricate a price or label a product in stock when the public DTO does not provide that information.

---

## 7. TM-Admin public API integration

### 7.1 Current implementation status

The TM-Admin roadmap baseline reviewed for this specification records A3 — public DTO contract for TM-Site — as **Not started**, and A4 — TM-Site BFF and commerce journeys — as **Not started**. This document defines a target contract surface, not verified live endpoints.

The company/brand contract describes public bootstrap consumption through:

~~~http
GET /api/v1/public/bootstrap?locale=vi
~~~

Verify this endpoint and its response schema against the current TM-Admin source before depending on it. Proposed route names elsewhere in architecture documents are not proof that handlers are implemented.

The Site agent must inspect the current API inventory and the latest A3 contract before connecting a page to an endpoint.

### 7.2 Proposed public read capability groups

Exact routes and DTO fields must be confirmed in A3. Expected capabilities:

| Capability | Proposed route shape | Behavior |
|---|---|---|
| Site bootstrap | GET /api/v1/public/bootstrap | Public brand, locale, currency and safe flags |
| Navigation | GET /api/v1/public/navigation | Published public navigation only |
| Home | GET /api/v1/public/home | Published content and product references |
| Product listing | GET /api/v1/public/products | Query, category, filters, sort and pagination |
| Product detail | GET /api/v1/public/products/:slug | Published product DTO, variants and public media |
| Categories | GET /api/v1/public/categories | Published category hierarchy and SEO |
| Search | GET /api/v1/public/search | Normalized query, supported facets and pagination |
| Content resolver | GET /api/v1/public/resolve/:slug | Published public routes only |
| Related products | GET /api/v1/public/products/:id/related | Public related-product cards |
| Sitemap feed | GET /api/v1/public/seo/sitemap | Canonical public URLs and last-modified metadata |

Do not create duplicate Admin endpoints where an equivalent safe endpoint exists. Do not rely on undocumented legacy endpoints.

### 7.3 Public DTO allowlist

Every external response must be mapped to explicit public DTOs. The Site BFF must never forward a raw Admin document to the browser.

A public product card may contain only approved fields such as:

- id, slug, name, shortDescription and optional public SKU.
- Public thumbnail/media DTO.
- Public price DTO, only when permitted by publication rules.
- Public brand and category references.
- Public badges and availability enum.
- Canonical URL.

A product detail may add public gallery, variants, attributes, breadcrumbs, SEO metadata and update timestamp.

Never expose by default:

- Mongoose internals, raw populated documents or unrestricted database records.
- Cost price, supplier price, margin, profit or internal discount fields.
- Warehouse-level stock, reservations, stock adjustments or serial/IMEI data.
- Staff IDs, private notes, audit records or administrative permissions.
- Draft, unpublished, archived or deleted content.
- Private media URLs, provider credentials or internal feature flags.

Price, availability and visibility must follow TM-Admin publication rules. The Site must not infer these values.

### 7.4 Site-side API client and BFF

Create a server-only Admin API client with:

- One configured base URL.
- Dedicated server-side credential/token exchange according to the approved Admin contract.
- Typed request/response methods and Zod response validation.
- Timeout and bounded retry for safe idempotent reads.
- Trace/correlation ID propagation.
- Central error mapping.
- Explicit cache and revalidation options.
- Secret redaction in logs.

Separate public reads from authenticated customer and commerce commands. Client Components must never import the internal Admin API client.

BFF endpoints return a stable Site-facing error shape and appropriate statuses. Do not leak Admin stack traces, database errors, secrets or internal resource details.

### 7.5 Cache and invalidation

| Resource | Cache posture | Invalidation |
|---|---|---|
| Bootstrap/navigation | Short-to-moderate reusable TTL | Brand/navigation publish |
| Product detail | Cacheable public data | Product publish/update/unpublish, slug/price/media change |
| Category | Cacheable public data | Category tree/SEO/publication change |
| Content | Cacheable public data | Content publish/update/unpublish |
| Search | Short TTL or uncached according to measured load | Bounded TTL or search-index event |
| Customer profile/address | Private; no shared cache | Session/account mutation |
| Cart/checkout/order | Private; no shared cache | Every authoritative mutation |

Prefer authenticated, idempotent Admin webhook/event invalidation when available. Until implemented, use bounded TTL and document cache purge. Do not claim instant invalidation without a verified mechanism.

---

## 8. Customer authentication, cart and checkout — explicit gates

Two owner decisions remain open in TM-Admin. An AI agent must not decide them.

### 8.1 D3 — customer authentication

The owner has not yet chosen between delegated customer authentication through TM-Admin and a shared identity service. Either choice requires one credential authority, distinct token audience/application context, secure HttpOnly cookies on the Site origin, expiry/revocation behavior, customer ownership checks, CSRF protection and rate limiting.

Until D3 and A3/A4 auth contracts are approved:

- Public browsing may proceed without login.
- Account routes may be designed but must remain gated.
- Do not create a password collection or local password login.
- Do not guess token format, cookie name, refresh flow or auth endpoints.
- Do not implement registration/login against guessed APIs.

### 8.2 D5 — commerce authority

D5 has not yet formally confirmed the commerce authority contract. The intended architecture is for TM-Admin to validate authoritative price, inventory, eligibility, shipping, checkout, order creation and order status.

Until D5 and A3/A4 commerce contracts are approved:

- Do not implement authoritative checkout or create orders directly from TM-Site.
- Do not trust browser cart totals as order totals.
- An anonymous cart may exist only as non-authoritative presentation state and must be revalidated later by the Admin commerce API.
- Do not promise stock reservation, final shipping fee or final payable amount from unverified client state.
- Hide or disable commerce actions when the required API capability is absent.

When checkout is approved, TM-Admin must revalidate price, stock, variants, customer status, shipping and promotions at the authoritative boundary.

---

## 9. Localization and public brand configuration

### Localization

TM-Admin content documentation describes localized maps and locale-specific slug indexes. TM-Site should be prepared for that model.

- Start with Vietnamese and English if both locales are published.
- Centralize locale handling, number/date/currency formatting and fallback behavior.
- Preserve localized values returned by the API.
- Do not silently generate translations in the frontend.
- Use locale-aware canonical URLs and hreflang only for real published translations.
- Confirm URL strategy (prefix, domain or other) before final routing.

### Brand/company configuration

Use the TM-Admin public bootstrap/company-brand contract only after verifying its actual schema.

Public values may include company/brand name, logo, favicon, approved OG assets, public contact channels, social links, published navigation, supported locales/currencies and public storefront flags.

Private tax identifiers, internal finance prefixes, editor preferences, credentials and operational settings must never be serialized to the Site.

Create a typed configuration adapter so UI components do not depend directly on an unstable raw bootstrap response.

---

## 10. SEO, accessibility and performance

### SEO requirements

Every indexable page must implement server-rendered primary content, unique title/description, canonical URL, Open Graph metadata, correct robots policy, valid locale alternates, breadcrumbs where appropriate, sitemap and robots.txt.

Use Product structured data only when the public DTO supplies valid fields. Use Organization/WebSite structured data where appropriate. Sitemap entries must contain published canonical routes only. Removed or unpublished content must return deliberate 404/410 behavior.

Do not index arbitrary filter/search permutations by default. Define canonical and noindex behavior for query and filter URLs.

### Accessibility

Target WCAG 2.2 AA as the engineering goal:

- Full keyboard navigation and visible focus.
- Accessible names for icon-only actions.
- Semantic heading order and landmarks.
- Correct dialog/drawer focus management.
- Reduced-motion support.
- Sufficient contrast in Light and Dark modes.
- Form labels, descriptions and linked errors.
- Comfortable mobile touch targets.
- Never communicate status by color alone.

### Performance

- Prefer Server Components for initial page content.
- Minimize client JavaScript and avoid global client state for server-owned data.
- Use responsive images, modern formats, explicit aspect ratios and lazy loading below the fold.
- Reserve image geometry to avoid layout shift.
- Use deliberate loading boundaries and cache policies.
- Keep customer-specific responses private.
- Do not block navigation on analytics or optional providers.
- Measure Core Web Vitals on representative mobile pages.

Suggested release targets (must be measured in the real deployment):

| Metric | Target |
|---|---|
| LCP | <= 2.5 seconds on representative mobile pages |
| INP | <= 200 ms |
| CLS | <= 0.1 |
| Accessibility | No critical WCAG AA violations in tested journeys |

---

## 11. Security and resilience

- Keep all Admin credentials in server-only environment variables.
- Validate route parameters, query parameters, forms and external API responses.
- Apply timeouts and bounded concurrency.
- Do not retry non-idempotent mutations blindly.
- Rate-limit BFF endpoints that can trigger Admin work.
- Restrict allowed media hosts.
- Sanitize rich content and never render arbitrary scripts.
- Set secure headers and a deliberate Content Security Policy.
- Protect cookie-authenticated writes against CSRF.
- Redact tokens, passwords, private customer data and secrets from logs.
- On Admin outage, show a controlled error state.
- Never serve stale private customer/order data from a shared cache.
- Public stale cache is acceptable only under an explicit bounded-staleness policy.

---

## 12. Testing and release acceptance

### Test layers

1. Static checks: TypeScript strict check, lint, formatting and production build.
2. Unit tests: formatters, URL builders, DTO mapping, cache-key logic, SEO helpers and error normalization.
3. Component tests: product cards, filters, navigation, dialogs, themes, forms and responsive controls.
4. Contract tests: Zod schemas and representative responses from the approved TM-Admin contract.
5. E2E tests: home, category, search, product detail, theme switch, mobile navigation, 404 and failure states.
6. Security tests: no Admin secrets in client bundles; customer ownership; private-cache isolation.
7. SEO tests: metadata, canonical, robots, sitemap, hreflang and structured data.
8. Visual regression: representative pages in Light and Dark on desktop and mobile.

Fixtures and mock API responses are allowed in tests and component development. They must never become silent production fallbacks or be presented as real business data.

### Minimum release acceptance

- Clean install, committed lockfile and successful production build.
- TypeScript and lint pass.
- Home, listing, category, detail and content pages render valid SSR HTML.
- No Admin secrets or server modules in client bundles.
- All public API data passes approved DTO schemas.
- No raw Admin model is forwarded to the browser.
- Loading, empty, error, not-found and unpublished-content states are covered.
- Light and Dark themes are reviewed at desktop and mobile sizes.
- Keyboard navigation and contrast checked on critical journeys.
- Search/filter canonical rules are tested.
- Cache and invalidation are verified or explicitly marked as bounded TTL only.
- D3 and D5 remain gated until decisions and API contracts are complete.

---

## 13. Delivery phases

### Phase 0 — repository discovery and baseline

- Confirm the TM-Site repository and inspect current source.
- Read README, AGENTS, package scripts, deployment configuration and route tree.
- Inventory existing components/dependencies before adding replacements.
- Record build, typecheck, lint and test baseline.
- Review current TM-Admin API inventory and A3 status.
- Produce a gap report with Verified, Partially verified, Inferred and Not tested labels.

Exit: actual repository baseline and first-release scope are documented; no architecture assumption is treated as implemented; no schema/auth/business rule has changed.

### Phase 1 — foundation and design system

- Establish Next.js/React/TypeScript setup.
- Configure Tailwind CSS v4 and shadcn/ui.
- Create semantic tokens and Light/Dark/System support.
- Implement typography, layout containers, responsive shell and reusable UI layers.
- Add common loading, empty, error and not-found states.
- Document component usage and naming.

Exit: no theme flash; foundational components support both themes; variants/tokens are centralized; no duplicate primitive markup.

### Phase 2 — API contract and public read foundation

- Read approved A3 contract and verify Admin routes in source.
- Implement server-only API client and Zod DTO schemas.
- Implement BFF/read loaders for endpoints that actually exist.
- Add explicit cache policy, tracing and error mapping.
- Add contract tests.

Exit: Site reads only documented DTOs; missing endpoints are recorded as blockers, not replaced with invented APIs; no Admin secret reaches browser code.

### Phase 3 — public storefront

- Implement header, footer and navigation.
- Build home sections from reusable blocks.
- Build category, product listing, product detail and content pages.
- Implement search/filter/sort/pagination only to the degree supported by the API.
- Complete responsive and Light/Dark variants.
- Add metadata, canonical, structured data, sitemap and robots behavior.

Exit: core public pages render SSR using real API data; empty/unavailable states are intentional; SEO is tested for published content.

### Phase 4 — customer identity

Blocked by D3 and approved A3/A4 auth contract.

After approval: implement customer auth, Site-origin session, profile, address and order history flows.

Exit: one credential authority; no independent Site password store; customer ownership is enforced.

### Phase 5 — cart and commerce

Blocked by D5 and approved commerce contract.

After approval: implement cart validation, variants/quantity, shipping/promotion calculation through Admin, checkout, order creation and order confirmation.

Exit: Admin remains authoritative; client totals are never trusted; idempotency and failure recovery are tested.

### Phase 6 — hardening and release

- Accessibility, performance, security and visual regression tests.
- Observability, error tracking and operational runbook.
- Production environment and deployment review.
- Cache invalidation/replay and rollback documentation.

Exit: release gates are green; real deployment measurements are recorded; known gaps are documented and accepted.

---

## 14. Mandatory AI coding-agent instructions

Before coding, the agent must:

1. Read this specification completely.
2. Read the actual TM-Site README and AGENTS.md if present.
3. Inspect the repository tree and existing components before creating replacements.
4. Read current TM-Admin owner decisions, upgrade roadmap, API inventory, auth/RBAC, company-brand contract and content contract.
5. Confirm the latest state of D3, D5, A3 and A4.
6. Separate verified implementation from proposed design.
7. Work phase by phase and report evidence.

The agent must not:

- Connect directly to TM-Admin MongoDB.
- Import TM-Admin models or server modules.
- Invent endpoints, tokens, scopes, cookie names or DTO fields.
- Implement D3 or D5 without explicit owner decisions.
- Add a second customer credential store.
- Expose Admin secrets to browser bundles.
- Render unvalidated raw CMS HTML or executable CMS content.
- Use fake business data as a production fallback.
- Add a broad plugin/module architecture before a real requirement exists.
- Replace the entire UI or architecture when a focused change is sufficient.
- Perform major dependency upgrades, migrations or destructive data changes without approval.
- Mark a phase complete without acceptance evidence.

When an Admin API is missing:

1. Search the current Admin API inventory and source first.
2. Identify the capability and exact DTO fields required by the consuming page/action.
3. Record the missing contract and what it blocks.
4. Propose the smallest Admin-side API change separately.
5. Continue safe UI/design-system work that does not depend on the missing API.
6. Never bypass the missing endpoint by reading the database.

### Required phase handoff

Report phase/status, files changed, architecture decisions followed, APIs consumed and source evidence, tests/commands with exact results, Light/Dark and desktop/mobile checks, known gaps and the next smallest approved task.

---

## 15. Source references and open items

Reference documents in TM-Admin:

- [Documentation index](README.md)
- [Owner decisions](audit/OWNER_DECISIONS.md)
- [Architecture decisions](audit/ARCHITECTURE_DECISIONS.md)
- [Upgrade roadmap](audit/UPGRADE_ROADMAP.md)
- [API inventory](audit/API_INVENTORY.md)
- [Auth and RBAC](architecture/AUTH_AND_RBAC.md)
- [Company and brand contract](data/company-brand-contract.md)
- [Content and multi-language contract](data/content-contract.md)
- [UI architecture guide](architecture/UI_ARCHITECTURE_GUIDE.md)
- [Nuxt reference architecture consolidation](reference/nuxt4-cms/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md)

Open status recorded in the 2026-12-06 TM-Admin documentation baseline:

| Item | Recorded status | Site consequence |
|---|---|---|
| D3 — customer auth deployment | Open | Account/auth flows remain gated |
| D5 — commerce authority | Open | Checkout/order creation remains gated |
| A3 — public DTO contract | Not started | Verify endpoints/schemas before integration |
| A4 — Site BFF and commerce journeys | Not started | Implement after A3 contract |
| D4 — module enablement scope | Open | Do not assume per-tenant/per-site enablement |

Re-read the current repository before implementation because later commits may have changed these statuses.

---

## 16. Definition of done

TM-Site is ready for its first public release only when:

- It is a separate, independently deployable Next.js application.
- Design tokens, reusable component hierarchy and Light/Dark themes are stable.
- Core public pages render server-side using verified TM-Admin DTO contracts.
- It has no direct access to TM-Admin MongoDB or internal models.
- SEO, accessibility, responsive behavior, performance and error states meet release criteria.
- Customer auth and checkout are either implemented against approved contracts or intentionally excluded from the first release.
- README, environment guide, API integration guide, testing guide and deployment runbook match the shipped source.
- Every statement marked Verified has reproducible evidence.

**Guiding rule:** TM-Admin owns business truth. TM-Site owns the customer experience. Their boundary is a versioned, validated API contract — never a shared database shortcut.

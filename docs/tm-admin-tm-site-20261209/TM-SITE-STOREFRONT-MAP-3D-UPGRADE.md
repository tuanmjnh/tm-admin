# TM-Site — Independent Mongo Data Layer, Google Maps & Three.js Storefront Upgrade

**Repository:** `tuanmjnh/tm-site`  
**Baseline checked:** `main` @ `8e08be0e719136970fef1e3146831857db10e78e`  
**Document date:** 2026-12-09  
**Depends on:** `@tuanmjnh/tm-data-contracts` release produced by `tm-platform` and Company/Product fields implemented by `tm-admin`.

## 1. Mission

Complete TM-Site as an independent storefront with autonomous API and data access layers:

- Connect directly to MongoDB using `@tuanmjnh/tm-mongo` + `mongoose`.
- Maintain Site-owned Mongoose models, repositories, services, loaders, and API routes.
- Use `@tuanmjnh/tm-data-contracts` to read/validate shared persisted collection shapes.
- Display multiple company/branch addresses with Google Maps pins.
- Render GLB/GLTF models with Three.js, poster fallback, and device-appropriate USDZ Quick Look.
- Convert raw Mongo documents into safe public DTOs without exposing private/internal fields to the client.

**TM-Site does not need to call TM-Admin HTTP APIs to read catalog/menu/company/content when both apps share read-authorized MongoDB collections.** TM-Site still owns its own API routes and storefront-tailored read models.

## 2. Existing source baseline

Verified:

- `package.json` already includes `mongoose`, `@tuanmjnh/tm-mongo`, `@tuanmjnh/tm-core`, and `@tuanmjnh/tm-admin-contracts`; at baseline, `@tuanmjnh/tm-data-contracts` was not yet listed.
- `server/db/mongo.ts` already creates a Mongoose connection via `createMongoConnectionManager` from `tm-mongo` and exposes a native DB handle.
- `server/db/tm-admin-repository.ts` currently reads collections directly through the native `Db` handle.
- `server/loaders/storefront.ts` is a large storefront loader handling data modes and adapting data for the UI.
- Site did not yet have a `server/models` folder in the reviewed tree; it does not yet have a clear Mongoose model layer like Admin.

Sources: [package.json](https://github.com/tuanmjnh/tm-site/blob/main/package.json), [mongo.ts](https://github.com/tuanmjnh/tm-site/blob/main/server/db/mongo.ts), [tm-admin-repository.ts](https://github.com/tuanmjnh/tm-site/blob/main/server/db/tm-admin-repository.ts), [storefront.ts](https://github.com/tuanmjnh/tm-site/blob/main/server/loaders/storefront.ts).

## 3. Phase 0 — Confirm independent data architecture

### 3.1 Responsibilities

- TM-Admin manages master data: companies/addresses, menus, categories, products, posts, pages, product prices and inventory.
- TM-Site reads those shared documents directly and builds storefront-specific query/API/DTO/cache.
- TM-Site may write only the collections/operations explicitly assigned to it (for example customer inquiry/order creation, if approved). It must not silently overwrite Admin-managed product fields, price, cost price or stock.
- Orders, stock reservation, payment status and fulfillment need a documented writer/operation matrix before production checkout is enabled. Shared database does not imply unrestricted shared writes.

### 3.2 Own connection naming

The current functions are named `getTmAdminMongoConnection()` and `getTmAdminDb()`, which suggests TM-Site depends on the Admin runtime. Rename to Site-owned names, e.g.:

- `getSiteMongoConnection()`
- `getSiteMongoDb()`
- `closeSiteMongo()`
- `TM_SITE_POOL_NAME`

The connection can still point to the same MongoDB cluster/database (for example `sen-tuan`) as Admin, but the connection pool, runtime lifecycle and repository remain Site-owned. Use independent env configuration and keep credentials server-only.

### 3.3 Suggested server structure

```text
server/
  db/
    mongo.ts                 # tm-mongo connection manager + mongoose Connection
  models/
    Company.ts
    Product.ts
    Category.ts
    Menu.ts
    MenuItem.ts
    Post.ts
    StaticPage.ts
    MediaAsset.ts            # read/public-safe projection where needed
  repositories/
    company.repository.ts
    navigation.repository.ts
    catalog.repository.ts
    content.repository.ts
  services/
    company.service.ts
    navigation.service.ts
    catalog.service.ts
    search.service.ts
  loaders/
    storefront.ts            # compose Site DTOs from repositories/services
  serializers/
    public-company.ts
    public-product.ts
    public-navigation.ts
```

Names may follow current repository conventions; avoid a mechanical folder rewrite if it increases risk. The required boundary is models -> repositories -> services -> Site API/loaders -> DTO/UI.

## 4. Phase 1 — Use `tm-data-contracts`

1. Add `@tuanmjnh/tm-data-contracts` after the compatible Platform release; update the lockfile.
2. Use schema imports such as:

```ts
import { CompanyDocSchema } from '@tuanmjnh/tm-data-contracts/config';
import { ProductDocSchema } from '@tuanmjnh/tm-data-contracts/catalog';
import { MediaAssetDocSchema } from '@tuanmjnh/tm-data-contracts/media';
```

3. Keep Site's own Mongoose schemas/models and own repositories. Shared package does not export Mongoose models.
4. Parse/validate documents at repository boundaries or in a well-defined validation layer; do not parse the same large document repeatedly in every UI component.
5. Build safe public DTOs explicitly. Do not spread raw Mongo documents to API response.
6. Use field projections as a first layer and serializer allowlists as a second layer.

`@tuanmjnh/tm-data-contracts` describes persisted DB documents. It is different from `@tuanmjnh/tm-admin-contracts`, which describes Admin HTTP API payloads. Audit current uses of `tm-admin-contracts`; remove it only if no remaining integration needs it. Do not confuse or merge the two packages.

## 5. Phase 2 — Mongoose model + repository implementation

### 5.1 Company repository

- Read canonical `companies` document by `key: 'primary'`.
- Accept legacy `address` scalar/localized/array during transition.
- Prefer `addresses[]` for multiple locations once Admin has rolled it out.
- Return only active/public addresses; preserve default/sort order.
- Validate `mapEmbed` as an HTTPS URL from a trusted host; no arbitrary iframe HTML or user-controlled URL is rendered.

### 5.2 Catalog repository

- Query `products` by published/active and not deleted conditions.
- Support true DB pagination, category filtering, search, sort, and localized slug lookup; do not fetch only the first N rows then paginate/filter in memory.
- Add a detail query by localized slug/slugIndex; do not require product to be in page 1.
- Keep private field exclusion in Mongo projections and public serializer. At minimum never expose `costPrice`, `lastImportPrice`, low-stock thresholds, deleted metadata, internal provider/file metadata or internal notes.
- Read `model3d` only for eligible published product detail (and optional quick-view DTO if explicitly required). Product listing cards should not download model files.

### 5.3 Menu/content repository

- Read Admin-managed menu groups/items and preserve full nested parent/children hierarchy, active state, location and sort order.
- Keep Site-owned navigation DTO and renderers; do not expose Admin's internal document shape to client.
- Filter inactive/deleted menu groups and items; sanitize href/protocol and only expose supported public routes/external links.

### 5.4 Site APIs

TM-Site owns all storefront endpoints. Keep route handlers thin; delegate to services/repositories. Use typed response DTOs, Zod request validation, consistent errors, cache headers/tags and request IDs.

Retain only explicitly approved fixture modes for development/tests. Production must not silently fall back to synthetic fixture pricing/orders. Before enabling checkout, verify current implementation against actual product/variant/price/stock/promotion rules and decide write authority for order creation/stock reservation.

## 6. Phase 3 — Google Maps locations

Use `CompanyDoc.addresses[]` and `CompanyAddressMapEmbedSchema` from Platform.

### 6.1 Map URL validation and rendering

`mapEmbed` is now a URL string (or `null`). Site must validate it before rendering:

- Require HTTPS.
- Allow only trusted map provider hosts.
- Render the iframe in code; never inject raw HTML.
- If validation fails or `mapEmbed` is null, show address plus an external map link.

Create a small tested helper in Site, e.g. `lib/maps/validate-embed-url.ts`:

- Parse with `URL`.
- Check protocol is `https:`.
- Check hostname against an allowlist (start with `www.google.com` / `maps.google.com`).
- Return the normalized URL or `null`.
- Use a dedicated browser key from runtime env only if the stored URL needs key injection; otherwise use the stored URL as-is.
- Never accept a raw iframe string or arbitrary `src` from MongoDB.

### 6.2 UI and fallback

- Add reusable `CompanyLocationCard`/`CompanyLocations` component in Site.
- Show label, localized full address, phone/email if public, default indicator and “Open in Google Maps” action.
- Lazy load iframe (`loading="lazy"`) and reserve aspect-ratio/height to prevent layout shift.
- If no map key/descriptor exists, show address plus external map link; page still works.
- Use an appropriate iframe title, `allowFullScreen`, and `referrerPolicy="strict-origin-when-cross-origin"` as recommended by Google.
- Do not load every map iframe on initial homepage if multiple branch cards are below the fold; lazy-load on viewport or user action.

## 7. Phase 4 — Three.js product viewer

### 7.1 Dependencies and component boundary

- Add `three` and its typings if required by the installed Three.js release; lock the version after confirming Next/React compatibility.
- Viewer must be a client-only component imported dynamically from a Server Component with SSR disabled at that boundary.
- Keep `GLTFLoader`/renderer code inside a small feature folder, e.g. `components/product-3d/`.
- Do not load Three.js on every product listing/card. Product detail page may show a “View in 3D” action and load renderer on demand or when the viewer enters viewport.

### 7.2 Model source

- Read `model3d.url` as GLB/GLTF. Use `GLTFLoader` for glTF 2.0.
- Prefer GLB. If supporting GLTF, verify all external buffer/texture dependencies are managed, CORS-enabled and safe.
- Do not pass `usdzUrl` into Three.js `GLTFLoader`.
- When `usdzUrl` exists, provide an Apple Quick Look/AR action on compatible iOS/iPadOS devices; gracefully hide it elsewhere.
- Poster is always available as initial and error fallback.

### 7.3 Performance and accessibility

- Lazy import, lazy fetch, show loading state and fallback poster.
- Use request cancellation/cleanup and dispose geometries, materials, textures, renderer and event listeners on unmount.
- Handle resize, WebGL unsupported state and context loss without breaking product details.
- Use configurable quality/renderer limits; do not render a 4K model at full detail on every mobile device.
- Support Draco/Meshopt/KTX2 decoders only when assets are validated to use them; decoder URLs and versions must be fixed/controlled.
- Respect `autoRotate` (false default) and `prefers-reduced-motion`; never force autoplay animation.
- Add keyboard-accessible camera controls/buttons and descriptive status text; ensure poster/product data remains usable without WebGL.
- Add loading/error metrics without logging full asset URLs containing private signatures.

### 7.4 Asset delivery requirements

- Use stable CDN/object-storage URLs with HTTPS, correct content-type, CORS for Site origin and immutable cache headers for versioned filenames.
- Avoid expiring signed URLs for long-lived public product models; if access must be signed, create a refresh-safe delivery flow.
- Ensure range requests are supported if the hosting/provider needs them; test real GLB load in deployed target environment.
- Validate allowed hosts and protocol before passing URL to loader; prevent arbitrary internal URLs or local-network fetches.

Official references: [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Three.js loading models](https://threejs.org/manual/pages/loading-3d-models.html), [Apple Quick Look](https://developer.apple.com/documentation/quicklook/).

## 8. Phase 5 — Cache, revalidation and SEO

- Cache company/navigation/catalog data with explicit tags and bounded TTLs.
- Revalidation should be event-driven where possible: Admin writes a published product/company/menu change, then securely notifies Site to invalidate affected tags. This is a small integration contract, not a requirement that Site reads via Admin API.
- If no event is available, use a conservative TTL and `updatedAt`/version checks.
- Product schema/JSON-LD must describe a regular product; do not embed large 3D asset data or render all model binaries in metadata.
- Sitemap must page through the full published catalog rather than cap at a single page.
- Model3d is progressive enhancement; normal image/poster and content remain the SEO-visible baseline.

## 9. Phase 6 — Ownership and write rules

Before production checkout or user-upload flows:

| Data domain | Expected owner | Site behavior |
|---|---|---|
| Company, addresses, menus, categories, products, pricing | TM-Admin | Read-only in Site |
| Media originals/model files and metadata | TM-Admin Media Center | Read-only consume; Site may track display analytics only in Site-owned collection |
| Inquiries/orders | Owner decision required | Site can accept through own API only when schema and permitted write operations are explicit |
| Stock/inventory/payment/fulfillment | TM-Admin business services/owner decision | Site must not update casually or bypass reservation/transaction rules |
| Site cache/revalidation logs | TM-Site | Site-owned |

Do not allow AI coding agent to turn Mongo direct connection into unrestricted cross-app writes. Build a repository permission matrix and separate write services/field ownership before enabling mutation endpoints.

## 10. Tests and acceptance

### Data tests

- Site parses old Company documents with scalar `address` and new documents with `addresses[]`.
- Map URL validation rejects non-HTTPS or untrusted hosts and never renders arbitrary HTML.
- Site serializers remove all private product/company/media fields.
- Product list/detail pagination works beyond first page, localized slug lookup works for late-page product.
- Menu nested children/location/active flags survive repository -> DTO -> renderer.

### Three.js tests

- Product without model3d still renders normally.
- Product with valid GLB loads only on demand and displays poster before load.
- Invalid/missing model returns poster + error state, not a broken page.
- USDZ path is exposed only through Quick Look action; never passed to GLTFLoader.
- Auto-rotate off default and reduced-motion honored.
- Browser cleanup/disposal and loading cancellation tested.
- CORS, content-type, caching and real deployed GLB URL verified.

### Operational tests

- Site starts with only its own env/connection and does not require TM-Admin server/API to be running.
- Mongo unavailable returns controlled 503/empty state; no silent fixture success in production.
- Connection pool closes correctly and does not create duplicate pools in HMR.
- Typecheck/lint/unit/integration/build/edge-or-serverless deployment checks pass.

### Done when

- TM-Site uses a Site-owned Mongo connection/model/repository/API stack and shared data contracts.
- Company locations can show a valid Google pin or a graceful address fallback.
- Product details can show a Three.js model with poster fallback and optional USDZ Quick Look.
- Product list/search/detail and sitemap use complete server-side pagination.
- No internal/cost/provider fields leak to public responses.
- Checkout/write paths are enabled only after data ownership and transactional rules are approved.

## 11. Non-goals

- No TM-Admin HTTP API requirement for normal storefront reads.
- No shared Mongoose model code from Platform.
- No AI-generated assets or media management UI in Site.
- No rendering USDZ through Three.js.
- No loading 3D model files in all product cards.


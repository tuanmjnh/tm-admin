# TM-Platform — Upgrade `tm-data-contracts` for Company Addresses, Map Pins, 3D & Media Assets

**Repository:** `tuanmjnh/tm-platform`  
**Target package:** `@tuanmjnh/tm-data-contracts`  
**Baseline checked:** `main` @ `89ef12c4afbd91fd619ff3897aa5117808355fe8`  
**Document date:** 2026-12-09

## 1. Mission

Extend the `tm-data-contracts` package so both `tm-admin` and `tm-site` share a single persisted MongoDB document shape for:

- Legacy `companies.address` and canonical `companies.addresses[]` with `mapEmbed` per location.
- `products.model3d` for Three.js GLB/GLTF and USDZ Quick Look.
- `media_assets` for unified management of image/video/document/3D assets.
- Asset usage relationships to prevent deleting files still referenced by products/content.
- Metadata/job contracts needed for media processing and the AI Media Assistant, when implemented in Admin.

Do **not** build Mongoose models, MongoDB connections, APIs, React components, storage adapters, or AI providers inside this package.

## 2. Current baseline findings

Confirmed states at baseline:

- `packages/tm-data-contracts/package.json`: version `0.1.1`, runtime dependency on Zod 4.
- `src/common.ts`: `DATA_CONTRACT_SCHEMA_VERSION = '1.0.0'`.
- `src/config.ts`: `CompanyDocSchema.address` accepts `string | localized record | legacy array`; `CompanyAddressLegacyItemSchema` currently only has `address`, `fullAddress`, `isDefault`, `sort`.
- `src/catalog.ts`: `ProductDocSchema` has thumbnail/gallery/variants/SEO but does not yet have `model3d`.
- `src/registry.ts`: already includes `companies` and `products`, but not `media_assets`; `CollectionContractMeta.domain` does not yet include `media`.
- The README enforces the proper boundary: persisted Mongo contracts only, with no Mongoose models/connections or HTTP DTOs exported. Preserve this rule.

Sources: [package.json](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/package.json), [common.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/common.ts), [config.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/config.ts), [catalog.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/catalog.ts), [registry.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/registry.ts), [README](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/README.md).

## 3. Company address contract

### 3.1 Compatibility decision

TM-Admin currently defines `CompanyDoc.address: string`, while the shared contract already must accept legacy localized records and arrays. **Do not change `address` directly from string to array**. Several forms, serializers, and APIs read `company.address` as a scalar value.

v1 design:

- `address`: keep the existing union as legacy/single-address compatibility.
- `addresses`: add canonical `CompanyAddressDoc[]` list.
- Each location in `addresses[]` has optional `mapEmbed`.
- Legacy `address[]` remains parseable. Extend `CompanyAddressLegacyItemSchema` to accept `mapEmbed`, without forcing migration on parse.
- Legacy -> canonical migration is a separate script in TM-Admin; do not mutate the DB on read and do not remove legacy `address`.

### 3.2 Proposed schema

Create the following schemas/exports in `src/config.ts`:

```ts
export const CompanyAddressMapEmbedSchema = z
  .string()
  .trim()
  .max(2048)
  .url()
  .nullable()
  .optional();

export type CompanyAddressMapEmbed = z.infer<typeof CompanyAddressMapEmbedSchema>;

export const CompanyAddressDocSchema = z.object({
  id: z.string().trim().min(1).max(80).optional(),
  label: PersistedLocalizedRecordSchema.optional(),
  address: z.union([z.string(), PersistedLocalizedRecordSchema]).optional(),
  fullAddress: z.union([z.string(), PersistedLocalizedRecordSchema]).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(160).optional(),
  mapEmbed: CompanyAddressMapEmbedSchema.optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export type CompanyAddressDoc = z.infer<typeof CompanyAddressDocSchema>;
```

Then:

- Extend `CompanyAddressLegacyItemSchema` with optional `mapEmbed` and `sortOrder` while preserving `sort`.
- Add `addresses: z.array(CompanyAddressDocSchema).optional()` to `CompanyDocSchema`.
- Keep existing `address` union/default behavior unchanged.
- Export the new inferred types through the existing barrel exports (`src/index.ts`, `src/types.ts`) as appropriate.

Do not silently remove unknown legacy properties from DB; the contract parser's output normalization and Mongoose strict mode must be tested together.

### 3.3 Store an embed URL, not iframe HTML

`mapEmbed` is a plain URL string (nullable/optional). Do not persist `<iframe>` text. Admin may help extract `src` from pasted iframe HTML, but only the URL is stored.

Site must validate the URL before rendering it as iframe `src`:

- require HTTPS,
- allow only trusted map providers/hosts,
- generate the iframe element in code with a fixed set of attributes.

The Maps Embed API requires a browser-visible API key; use a dedicated key restricted to Maps Embed API and authorized HTTP referrers. Do not store this key in `companies` documents. See official Google docs: [Embedding a map](https://developers.google.com/maps/documentation/embed/embedding-map), [API key setup/restrictions](https://developers.google.com/maps/documentation/embed/get-api-key).

## 4. Product 3D model contract

### 4.1 MVP shape

Add a `ProductModel3DDocSchema` in `src/catalog.ts` and add `model3d?: ProductModel3DDoc` to `ProductDocSchema`.

Recommended shape:

```ts
export const ProductModel3DFormatSchema = z.enum(['glb', 'gltf']);

export const ProductModel3DDocSchema = z.object({
  url: z.string().trim().min(1).max(2048),
  format: ProductModel3DFormatSchema.default('glb'),
  posterUrl: z.string().trim().min(1).max(2048),
  usdzUrl: z.string().trim().min(1).max(2048).optional(),
  assetId: PersistedObjectIdSchema.optional(),
  posterAssetId: PersistedObjectIdSchema.optional(),
  usdzAssetId: PersistedObjectIdSchema.optional(),
  autoRotate: z.boolean().default(false),
  cameraControls: z.boolean().default(true),
  autoPlayAnimation: z.boolean().default(false),
  fileSizeBytes: z.number().int().nonnegative().optional(),
  checksum: z.string().trim().min(1).optional(),
});

export type ProductModel3DDoc = z.infer<typeof ProductModel3DDocSchema>;
```

Implementation notes:

- `model3d` itself is optional; when supplied, `url` and `posterUrl` are required.
- URLs are non-empty strings rather than `z.string().url()` so app-owned relative URLs/CDN paths remain possible. Each app must run a separate safe-URL validator before rendering/using the URL.
- `assetId`, `posterAssetId`, and `usdzAssetId` are optional during migration, but new Admin-created models should use MediaAsset references.
- `autoRotate` defaults to `false`; Site must also respect `prefers-reduced-motion`.
- `autoPlayAnimation` defaults to `false`; avoid unexpected motion/audio.
- Do not put Three.js objects, shader source, executable JS, HTML, or arbitrary loader options in persisted contract.

### 4.2 Format boundary

- `url` is GLB/GLTF for Three.js `GLTFLoader`.
- Prefer GLB for a single self-contained file. If GLTF has external `.bin`/texture resources, all dependent resources must be managed, versioned, CORS-enabled, and validated.
- `usdzUrl` is a parallel Apple Quick Look asset, not a source passed into `GLTFLoader`.
- Do not add `fbx`, `obj`, arbitrary ZIP, or executable model scripts in this first release. A conversion/optimization pipeline can be added later.

Official references: [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Three.js loading 3D models](https://threejs.org/manual/pages/loading-3d-models.html), [Apple Quick Look](https://developer.apple.com/documentation/quicklook/).

### 4.3 Fields deliberately deferred

Do not add model hotspots, product configurator materials, multi-model galleries, per-variant model overrides, camera vectors, animation timeline, LOD manifest or environment maps in this phase. Record them as future v2 candidates. Add them only after a real UI/data use case is approved.

## 5. Add media contracts

At present `tm-data-contracts` does not expose a canonical `media_assets` contract, while TM-Admin already has `MediaAsset` and Media Center. Add `src/media.ts` and package export `./media`.

### 5.1 `MediaAssetDocSchema`

Capture the currently persisted Admin fields and extend them compatibly. At minimum:

- `_id`, `name`, `url`, `provider`, `storageKey`, `folder`, `resourceType`.
- `resourceType` includes existing `image | video | audio | document | other` plus `model3d`.
- `mimeType`, `sizeKb`, optional `sizeBytes`, `width`, `height`, `checksum`, `originHost`, `sourceNote`.
- `isFavorite`, `usageCount`, `lastUsedAt`, `providerMeta`, localized `alt`, `tags`, `uploadedBy`, timestamps.
- Add optional `status: 'uploading' | 'processing' | 'ready' | 'failed' | 'archived'` only if TM-Admin persists it; do not invent a runtime field without implementing the model.
- `providerMeta` is internal. Never serialize provider secrets to public Site DTOs.

Preserve current enum and old documents; all new fields should be optional/defaulted where safe.

### 5.2 Asset usage contract

Add `MediaAssetUsageDocSchema` and registry entry for `media_asset_usages` if Admin adopts a normalized usage collection:

```ts
{
  assetId: PersistedObjectId;
  ownerCollection: 'products' | 'posts' | 'static_pages' | 'companies' | 'banners';
  ownerId: string;
  fieldPath: string;          // e.g. model3d.url, thumbnail, gallery.0
  role: 'primary' | 'poster' | 'ar' | 'gallery' | 'inline';
  createdAt?: PersistedTimestamp;
  updatedAt?: PersistedTimestamp;
}
```

Recommended unique index: `{ assetId: 1, ownerCollection: 1, ownerId: 1, fieldPath: 1 }`. This is the basis for “in-use” warnings and orphan cleanup. Do not rely only on a mutable `usageCount` integer for deletion safety.

### 5.3 Optional processing job contract

If TM-Admin implements background processing, add a `MediaProcessingJobDocSchema`/`MediaAiJobDocSchema` only after the concrete job fields are defined in Admin. Suggested fields: job type, status, provider/model/capability, input asset IDs, output asset IDs, safe error summary, createdBy, reviewedBy, timestamps. Secrets, raw credentials, private prompts or full provider responses must not be stored unless explicitly needed and redacted.

## 6. Collection registry updates

Update `src/registry.ts` and `CollectionContractMeta`:

- Add `media` to the `domain` union.
- Register `media_assets` with `ownerApp: 'tm-admin'`, reader apps `tm-admin`/`tm-site`, writer `tm-admin`, and sensitivity based on visibility metadata.
- Register `media_asset_usages` only if its DB collection is implemented.
- Add `media_assets` references from products through `assetId`, `posterAssetId`, and `usdzAssetId` in registry metadata/docs.
- Keep master content/catalog company records administered by TM-Admin. Site reader does not mean Site has unrestricted write permission.
- Define the public-safe/private projection rule: `providerMeta`, `uploadedBy`, source notes, internal storage keys and private data are not public storefront fields.

## 7. Package exports, versioning and docs

- Add `./media` in `packages/tm-data-contracts/package.json` exports.
- Export every new schema/type in `src/index.ts` and type-only entry where applicable.
- Update `README.md`, `CHANGELOG.md`, `docs/contracts/tm-data-contracts.md`, collection registry docs and examples.
- Package version: bump from `0.1.1` to the next compatible minor (recommended `0.2.0`; verify release tags first).
- Contract schema version: decide whether `DATA_CONTRACT_SCHEMA_VERSION` denotes persisted schema shape or package release. If it denotes persisted shape, bump `1.0.0` to `1.1.0` for additive optional fields and document the policy. Do not tie it automatically to npm package version.
- Publish only after `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm pack:dry` and consumer smoke tests succeed.

## 8. Tests required

Create/extend tests for:

1. Company legacy `address: string` parses unchanged.
2. Company localized `address` parses unchanged.
3. Legacy `address[]` entries parse, including an optional `mapEmbed` URL.
4. Canonical `addresses[]` parses with a valid URL or `null`/missing `mapEmbed`.
5. Invalid or non-URL `mapEmbed` values fail.
6. No HTML iframe field is expected or accepted as canonical map config.
7. Product without `model3d` parses unchanged.
8. Product `model3d` valid GLB with poster parses.
9. `usdzUrl` optional; `autoRotate` default false; `cameraControls` default true; `autoPlayAnimation` default false.
10. Invalid format, blank URL/poster, negative file size, invalid ObjectId reference fail.
11. Media asset documents from existing fixtures parse without new fields.
12. `media_assets` registry metadata and collection readers/writers are correct.
13. Every package subpath resolves in ESM/CJS and has generated declaration files.

## 9. Acceptance criteria

- Both `tm-admin` and `tm-site` can install the same published version and infer the same types.
- Old Mongo documents parse without migration.
- No Mongoose/Next/React/Three.js dependency is introduced into `tm-data-contracts`.
- No public HTTP DTO is mixed into persisted schema package.
- Collection ownership, readers/writers, private fields and indexes are documented and covered by tests.
- Release notes include migration/compatibility notes and exact package version.

## 10. Out of scope

- Building the Admin Media UI or Site Three.js viewer.
- Providing Google Maps key or provider credentials.
- Running DB migration against real `sen-tuan` data.
- Auto-generating 3D model assets.
- Sharing Mongoose model implementations between apps.


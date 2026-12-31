# TM-Admin — Company Addresses, Product 3D, Media Center & AI Media Assistant

**Repository:** `tuanmjnh/tm-admin`  
**Baseline checked:** `main` @ `4499b246af0dec0076ff8b241d865a97b0688dbf`  
**Document date:** 2026-12-09  
**Depends on:** a published compatible `@tuanmjnh/tm-data-contracts` release from `tm-platform`.

## 1. Mission

Upgrade TM-Admin to serve as the primary management hub for:

- Company profile and multiple locations/branches with coordinates/Google Maps pins.
- Product catalog with GLB/GLTF 3D models, posters, and optional USDZ files.
- Media Center for centralized management of all assets, including 3D models and AI-generated files.
- AI Media Assistant supporting asset generation/variants/editing, metadata generation, and approval-gated jobs.

Do not build a second file manager. Extend the existing Media Center and connect it with the Product editor, Company settings, and Posts/Pages.

## 2. Existing source state to preserve

Verified at baseline:

- `server/models/Company.ts` defines `address: string` in the `companies` collection; `addresses[]` does not exist yet.
- `server/models/Product.ts` has thumbnail/gallery/variants/SEO; `model3d` does not exist yet.
- `server/models/MediaAsset.ts` already manages `media_assets`, provider (`local`, `link`, `cloudinary`, `s3`, `external`), folder, type, mime, size, dimensions, checksum, storage key, tags, alt, favorites, and usage count.
- `components/admin/views/MediaView.tsx` already has upload/link history, search, filters, pagination, favorites, metadata editing, and Cloudinary/catalog sync.
- `server/media/storage.ts` supports local, Cloudinary, and S3/R2; the current allowlist is primarily image/PDF/video/audio. The current limits in the file are 10MB for images and 25MB for other media, which is not suitable for large GLB/USDZ files.
- `server/ai/client.ts` already uses configured provider runtime and `@tuanmjnh/tm-ai-client` for chat/model discovery. Do not assume all current AI providers already support image generation, image editing, or 3D generation.
- `package.json` already depends on `@tuanmjnh/tm-data-contracts@0.1.1`, `tm-mongo`, `tm-storage`, `mongoose`, and AI client.

Sources: [Company.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Company.ts), [Product.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Product.ts), [MediaAsset.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/MediaAsset.ts), [storage.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/media/storage.ts), [MediaView.tsx](https://github.com/tuanmjnh/tm-admin/blob/main/components/admin/views/MediaView.tsx), [AI client](https://github.com/tuanmjnh/tm-admin/blob/main/server/ai/client.ts), [ProductsView.tsx](https://github.com/tuanmjnh/tm-admin/blob/main/components/admin/views/ProductsView.tsx).

## 3. Phase 0 — Re-audit & dependency sync

1. Read root `AGENTS.md`, docs/ADRs, all models and routes related to Company, Product and Media.
2. Check current main HEAD; do not assume the baseline SHA is still the latest.
3. Wait for/consume the approved `@tuanmjnh/tm-data-contracts` version from Platform. Update dependency and lockfile, do not copy schemas into Admin.
4. Confirm the actual MongoDB database/collection names and legacy Company address values in a read-only audit. Never print personal/customer data or secrets in logs/artifacts.
5. Produce a dry-run report for old address shapes and existing media asset types before migrations.

## 4. Phase 1 — Company addresses with Google Maps pin

### 4.1 Data model decision

Do **not** replace the current `address: string` in place. Keep it for compatibility and add canonical `addresses[]`:

```ts
interface CompanyAddressDoc {
  id?: string;
  label?: Record<string, string>;
  address?: string | Record<string, string>;
  fullAddress?: string | Record<string, string>;
  phone?: string;
  email?: string;
  mapEmbed?: string | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}
```

Use schema from `@tuanmjnh/tm-data-contracts/config` as the canonical shape. Mongoose subdocument schema in Admin must match it exactly; do not export the Mongoose schema back to Platform.

Rules:

- `mapEmbed` stores an embed URL string (or `null`). Admin may accept a pasted Google Maps URL or extract `src` from pasted iframe HTML, but only the URL is persisted.
- Validate the URL as HTTPS before saving; do not persist raw iframe HTML.
- Keep at most one active default location. Enforce in service validation (and normalize on save).
- Preserve legacy `address` value; expose a compatibility accessor/serializer during rollout.
- Migration script: `--dry-run` default, report document count and shape categories, `--apply` explicit, idempotent; never discard old fields.

### 4.2 Admin UI

Update Company Settings form:

- Addresses list with add/edit/duplicate/remove/reorder.
- Label and localized address/fullAddress.
- Phone/email per branch if provided.
- Default + active status.
- Map location editor: store verified Place ID or coordinates and optional search query; include map preview only if configured.
- Fallback when Maps key unavailable: show address and copy/open-in-maps link; do not block saving the company.

Google Maps Embed API is an iframe URL that uses place/address query or Place ID and requires an API key. Configure a dedicated public key for the admin origin, restrict it to the required Maps Embed API and HTTP referrers, never store it in MongoDB. See [Google Embed API](https://developers.google.com/maps/documentation/embed/embedding-map) and [API key restrictions](https://developers.google.com/maps/documentation/embed/get-api-key).

## 5. Phase 2 — Product `model3d`

### 5.1 Model/schema

Add optional `model3d` to `ProductDoc` in `server/models/Product.ts`, matching Platform's `ProductModel3DDocSchema`:

```ts
model3d?: {
  url: string;
  format: 'glb' | 'gltf';
  posterUrl: string;
  usdzUrl?: string;
  assetId?: string;
  posterAssetId?: string;
  usdzAssetId?: string;
  autoRotate: boolean;          // default false
  cameraControls: boolean;      // default true
  autoPlayAnimation: boolean;   // default false
  fileSizeBytes?: number;
  checksum?: string;
};
```

If the current Product interface is stricter than the shared inferred type, adapt explicitly; do not loosen unrelated product fields. Product variants do not need model3d in this phase. Add variant override only if there is a confirmed requirement that each SKU/color has a different 3D asset.

### 5.2 Product editor

Add a “3D Model” section/tab in `components/admin/views/products/ProductFormModal.tsx`:

- Select a ready `model3d` asset from Media Library or upload a new one.
- Select poster from Media Library; require poster before saving active model.
- Optional USDZ asset for Apple Quick Look.
- Preview with a lazy-loaded admin-only Three.js previewer or lightweight preview endpoint; the product form must still work if WebGL is unavailable.
- Controls: autoRotate off by default, camera controls on, animation autoplay off.
- Show file type, size, checksum, asset reference and validation status.
- Remove/relink action must update usage references; do not orphan a still-used file.

### 5.3 Validation/processing

- Prefer GLB; accept GLTF only when dependent files are also managed and URLs are safe.
- Validate actual file signature/container, not extension/MIME alone. GLB must have valid glTF binary header/version; GLTF JSON must parse and pass allowed-resource checks; USDZ must pass safe archive/container validation.
- Do not allow arbitrary ZIP, HTML, JS, SVG or executable payloads through model upload.
- Set a configurable per-resource upload limit and verify provider supports the file size. Do not reuse the current 25MB cap blindly.
- Validate model resource references, file size, and checksum before marking asset ready.
- Generate or require a poster. A 3D model with no fallback poster is not publishable.
- Publish status only after upload + metadata + processing + reference registration succeed.

## 6. Phase 3 — Upgrade Media Center instead of building another file manager

### 6.1 Existing MediaAsset extensions

Update `server/models/MediaAsset.ts` and shared media contract:

- Add `resourceType: 'model3d'`.
- Keep existing image/video/audio/document/other values.
- Add normalized metadata where needed: `sizeBytes`, `extension`, `format`, `processingStatus`, `version`, `originalAssetId`/`parentAssetId`, `isDeleted`/archived status.
- Keep `providerMeta` private/internal.
- Add `media_asset_usages` or equivalent reference tracking for `products.model3d.url`, poster, USDZ, thumbnails, gallery, posts/pages and company assets.
- Add safe uniqueness/deduplication using provider + storageKey or checksum; do not assume URL alone is unique.

### 6.2 Asset lifecycle and UX

Media Center should support:

- Filters by resource type, folder, provider, status, tags, uploader and “currently in use / orphan”.
- 3D preview card with poster, file format/size, processing status and reference count.
- Asset details slideover: preview, metadata, tags, alt text, source/license, provider/key, checksum, versions, usage list.
- Replace file with a new version while keeping old URL/reference stable until usages are migrated.
- Soft-delete/archive first; block hard delete when in use; show referencing products/posts/fields.
- Orphan scan and cleanup with dry-run; storage object deletion must be a separate explicit action.
- Upload progress, retry, cancellation and per-file error reporting.
- Direct-to-S3/R2 presigned/multipart upload for large assets where feasible; avoid routing very large binary payloads through a Next.js serverless function.
- Cloudinary can remain preferred for image transformations/posters; use S3/R2-compatible storage as the primary large-file store unless provider capability is verified for 3D files.

### 6.3 File processing architecture

Suggested flow:

```text
Admin UI -> create upload intent -> object storage
        -> complete upload -> MIME/signature validation
        -> checksum + metadata extraction -> optional optimization
        -> create/update MediaAsset -> mark ready
        -> select/reference asset in Product / Content
```

Do not persist binary data or base64 blobs in MongoDB. Persist metadata, storage key, stable URL, provider and lifecycle status. Do not assume local filesystem persists across serverless deployments; production asset files must be on durable object storage.

## 7. Phase 4 — AI Media Assistant

### 7.1 Where it belongs

Build the user-facing AI Media Assistant inside TM-Admin Media Center and provide contextual entry points in Product editor, Posts/Pages and Company settings. Do not add an AI UI/runtime package to `tm-platform`.

Reuse existing AI provider configuration and `server/ai/client.ts` for supported text tasks. Add separate capability adapters for image/file/3D operations; chat completion is not equivalent to image or 3D generation.

### 7.2 MVP capability roadmap

**MVP A — Metadata assistant (lowest risk):**

- Generate localized alt text, title, caption, tags, SEO description and product image copy from a selected asset/product context.
- Summarize media metadata and suggest folder/tags.
- User reviews and accepts each suggested field; no automatic publish.

**MVP B — Image workbench:**

- Generate image variants/crops for banner, product thumbnail, social media sizes and web formats, only when a connected provider exposes the required capability.
- Background removal, compression, conversion and thumbnail generation can be deterministic tools, not necessarily AI.
- Original asset is immutable; every output becomes a new MediaAsset linked to its parent/source asset.

**Phase C — Documents/video:**

- Create product sheets/catalog PDFs from approved templates and product data.
- Create video poster/summary/captions only when a supported provider or deterministic processor exists.

**Phase D — 3D generation:**

- Separate provider integration for text/image-to-3D or external 3D workflow.
- Process generated mesh through validation, optimization, GLB export, poster creation and optional USDZ conversion.
- No “generate 3D” button until a real connected provider/workflow can produce a valid artifact and cost/status can be reported.

### 7.3 Provider capability model

Extend provider catalog/runtime with explicit capabilities such as:

- `text_generation`
- `image_generation`
- `image_editing`
- `video_generation`
- `document_generation`
- `model3d_generation`
- `embedding`

Show only actions supported by the selected connected provider/model. Keep API keys server-side. Add timeout, size limits, rate/quota handling, cost metadata and safe error messages. Do not infer capability from provider brand or model name string.

### 7.4 AI job workflow

Use existing background job infrastructure if it supports durable retries; otherwise add a media-specific job model. Flow:

1. User chooses task, source assets, language, output format, provider/model and prompt.
2. API validates permissions, capability, input file references, quotas and target limits.
3. Job records queued/running/succeeded/failed/cancelled and progress.
4. Provider output is validated and stored through the normal MediaAsset pipeline.
5. Output appears as a draft asset with lineage metadata.
6. User previews/approves; only then may they attach it to a Product/Content entry.
7. Audit log records action/provider/model/actor/output IDs; never log secrets.

### 7.5 Human review and rights

- AI outputs must not auto-publish or replace the original asset.
- Track source assets, prompt/template version, provider/model, creation time, and any user-supplied rights/source notes.
- Warn when input files contain private/customer information before sending to an external provider.
- Provide cancel/retry and an explicit delete/archive workflow.
- Do not claim AI-generated 3D capability until end-to-end output is technically verified.

## 8. Phase 5 — Admin APIs, access controls and audit

- Add schema validation at API boundaries using `tm-data-contracts`.
- Company address writes require Company/config permission.
- Model uploads and references require media + product permissions; ensure product create/update cannot reference a private or not-ready asset.
- Add API endpoints to create/complete/cancel uploads, inspect asset metadata/usages, link/unlink assets, and create/retry AI jobs.
- Add idempotency keys to upload completion and generation requests.
- Audit map/address changes, model links, asset replacement/deletion, AI runs and publish actions.
- Rate-limit expensive upload/AI operations; enforce max request payload and timeout.
- Never trust client `resourceType`, `mimeType`, `size`, `storageKey` or `providerMeta`; verify on server/storage callback.

## 9. Phase 6 — Migration and rollout

1. Update shared contract dependency after Platform release.
2. Add new Mongoose sub-schemas/fields with backward-compatible defaults.
3. Run Company address dry-run; report legacy scalar/localized/array counts.
4. Add `addresses[]` migration in explicit `--apply` mode only after dry-run review; retain old `address`.
5. Update MediaAsset allowlist/resource type and model 3D editor.
6. Migrate/upload 3D assets only after storage and validation path is ready.
7. Run conformance test with real-shaped fixture docs; do not use live production records in automated snapshots.
8. Release behind feature flags; only enable public 3D after Site support is deployed.

## 10. Tests and acceptance

### Required tests

- Company legacy scalar `address` remains readable/writable.
- New `addresses[]` with mapEmbed can be created/updated/reordered and exactly one active default is enforced.
- Invalid coordinate pairs/ranges/map descriptor rejected.
- Product without model3d unchanged; valid model3d saved and serialized; invalid file URLs/asset references rejected.
- 3D assets cannot be hard-deleted while referenced.
- Upload rejects spoofed file extensions, invalid GLB/USDZ containers, over-limit payloads and unsafe GLTF external URLs.
- Signed upload intent is user/permission-bound, short-lived and one-time/ idempotent.
- AI output creates a new draft MediaAsset; no auto-publish; unsupported capability never invokes provider.
- Provider secrets absent from API response, logs, asset metadata and job result.
- Build/typecheck/lint/unit tests and UI tests pass.

### Done when

- Company can manage multiple pinned addresses without breaking old `address` consumers.
- Product can link an approved GLB/GLTF model with poster and optional USDZ.
- Media Center is the single asset library for original, processed and AI-generated files.
- Usage tracking prevents accidental deletion of referenced assets.
- AI features are capability-driven, auditable and approval-based.
- All schema behavior matches the released `tm-data-contracts` package.

## 11. Non-goals

- No independent second File Manager.
- No saving binary/model bytes in MongoDB.
- No Mongoose models exported from Platform.
- No automatic public publishing of AI output.
- No unverified provider-based 3D generation.
- No destructive legacy Company address migration without owner-reviewed report.


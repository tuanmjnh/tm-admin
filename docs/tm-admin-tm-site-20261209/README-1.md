# TM Ecosystem — Data Contracts, Google Maps, 3D Product & Media AI Upgrade

**Date:** 2026-12-09  
**Scope:** `tuanmjnh/tm-platform`, `tuanmjnh/tm-admin`, `tuanmjnh/tm-site`  
**Purpose:** Work specification for AI coding agents. This is an upgrade specification, not a claim that the code has already been modified.

## 1. Documents by Repository

| Repository | Document | Focus |
|---|---|---|
| `tm-platform` | [TM-PLATFORM-DATA-CONTRACTS-UPGRADE.md](./TM-PLATFORM-DATA-CONTRACTS-UPGRADE.md) | Extend `tm-data-contracts`: company addresses + Google Maps pin, `model3d`, media asset contracts, usage tracking, versioning |
| `tm-admin` | [TM-ADMIN-MEDIA-COMPANY-PRODUCT-UPGRADE.md](./TM-ADMIN-MEDIA-COMPANY-PRODUCT-UPGRADE.md) | Manage addresses, 3D products, Media Library, 3D upload, AI Media Assistant, and approval workflow |
| `tm-site` | [TM-SITE-STOREFRONT-MAP-3D-UPGRADE.md](./TM-SITE-STOREFRONT-MAP-3D-UPGRADE.md) | Connect independently to MongoDB, read shared collections with own models/repositories, render maps and Three.js, protect public DTOs |

## 2. Agreed Architecture

```text
                  @tuanmjnh/tm-data-contracts
                 Zod schemas / TS types / registry
                         (tm-platform)
                          /         \
                         /           \
              tm-admin                 tm-site
        Next.js + Mongoose        Next.js + Mongoose
        own models / APIs         own models / APIs
              |                         |
              +------ MongoDB ----------+
                    shared collections
```

- `tm-platform` provides only **data contracts, types, validators, collection metadata, and pure helpers**. It does not export Mongoose models, DB connections, API routes, or UI components.
- `tm-admin` and `tm-site` maintain independent runtimes, MongoDB connections, Mongoose models, repositories, services, APIs, deployments, and releases.
- `tm-admin` is the system of record for company/location info, menus, products, categories, content, and Media Library.
- `tm-site` builds storefront-tailored APIs/read models and queries MongoDB directly via `tm-mongo` + `mongoose`; it is not required to call TM-Admin HTTP APIs.
- Sharing a database/collections **does not mean both apps may freely write each other's fields**. Read/write ownership must be declared per collection and operation; orders, stock, and payments require owner sign-off before enabling production checkout.

## 3. Reviewed Baseline

The SHAs below reflect the `main` state when authoring these docs; check the latest `HEAD` before making changes.

| Repository | Reviewed `main` commit | Key Observations |
|---|---|---|
| `tm-platform` | `89ef12c4afbd91fd619ff3897aa5117808355fe8` | `@tuanmjnh/tm-data-contracts` at `0.1.1`, `DATA_CONTRACT_SCHEMA_VERSION` `1.0.0`; `config.ts` supports string/localized/legacy array for `CompanyDocSchema.address`; `catalog.ts` lacked `model3d`; registry did not yet list `media_assets`. |
| `tm-admin` | `4499b246af0dec0076ff8b241d865a97b0688dbf` | Used `tm-data-contracts@0.1.1`; `Company.ts` had only `address: string`; `Product.ts` lacked `model3d`; `MediaAsset` and Media Center existed without `model3d` type support; upload allowlist covered images/PDF/video/audio. |
| `tm-site` | `8e08be0e719136970fef1e3146831857db10e78e` | Had `mongoose`, `tm-mongo`, Mongo connection manager, native Mongo repo, and own APIs. Needed contract-aligned models/repos and map/3D renderers; `tm-data-contracts` was not yet in `package.json` at baseline. |

### Cross-Referenced Source Files

- Platform: [config.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/config.ts), [catalog.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/catalog.ts), [registry.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/registry.ts), [common.ts](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/src/common.ts), [tm-data-contracts README](https://github.com/tuanmjnh/tm-platform/blob/main/packages/tm-data-contracts/README.md).
- Admin: [Company.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Company.ts), [Product.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/Product.ts), [MediaAsset.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/models/MediaAsset.ts), [storage.ts](https://github.com/tuanmjnh/tm-admin/blob/main/server/media/storage.ts), [MediaView.tsx](https://github.com/tuanmjnh/tm-admin/blob/main/components/admin/views/MediaView.tsx), [AI client](https://github.com/tuanmjnh/tm-admin/blob/main/server/ai/client.ts).
- Site: [Mongo connection](https://github.com/tuanmjnh/tm-site/blob/main/server/db/mongo.ts), [Mongo repository](https://github.com/tuanmjnh/tm-site/blob/main/server/db/tm-admin-repository.ts), [storefront loaders](https://github.com/tuanmjnh/tm-site/blob/main/server/loaders/storefront.ts), [package.json](https://github.com/tuanmjnh/tm-site/blob/main/package.json).

## 4. Proposed Design Decisions

### 4.1 Company addresses: keep legacy `address`, add canonical `addresses[]`

In TM-Admin, `Company.ts` historically defined `address` as a string. In `tm-data-contracts/config.ts`, `address` also supported localized objects and legacy arrays. Do not change `address` directly from string to array because existing readers/writers could break.

Proposal:

- Preserve `address` for backward compatibility.
- Add `addresses: CompanyAddressDoc[]` as the canonical locations list.
- Each item supports `mapEmbed?: CompanyAddressMapEmbed`, along with `id`, `label`, `address`, `fullAddress`, `phone`, `email`, `isDefault`, `isActive`, and `sortOrder`.
- `mapEmbed` stores structured location metadata (Google Place ID, query string, or latitude/longitude) — **never raw iframe HTML**.
- Site/Admin construct iframe URLs from validated metadata and a domain/API-restricted key. When map config is absent, still show the address and a Google Maps link.

References: [Embed a map](https://developers.google.com/maps/documentation/embed/embedding-map) and [API key setup](https://developers.google.com/maps/documentation/embed/get-api-key).

### 4.2 Product `model3d`: keep shape compact while enabling asset lifecycle tracking

Proposed v1 shape:

```ts
model3d?: {
  url: string;                  // Primary GLB/GLTF URL
  posterUrl: string;            // Preview/fallback image, required when model3d is present
  usdzUrl?: string;             // Optional for Apple Quick Look / AR
  autoRotate?: boolean;         // default false
  format?: 'glb' | 'gltf';      // default 'glb'
  assetId?: string;             // MediaAsset _id for usage tracking
  posterAssetId?: string;
  usdzAssetId?: string;
  cameraControls?: boolean;     // default true
  autoPlayAnimation?: boolean;  // default false
}
```

- Prefer **GLB** as the primary model format because geometry, materials, and textures bundle into one file; support GLTF when multi-file pipelines are needed.
- Three.js uses `GLTFLoader` for glTF 2.0/GLB; `usdzUrl` is not passed to `GLTFLoader`.
- USDZ supports Apple Quick Look on iOS/iPadOS as an optional AR asset. References: [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html), [Three.js loading models](https://threejs.org/manual/pages/loading-3d-models.html), [Apple Quick Look](https://developer.apple.com/documentation/quicklook/).
- Do not persist renderer-specific camera vectors, shaders, Three.js scene graphs, or complex animation metadata in the v1 product contract.

### 4.3 File management and AI

Do not build a separate File Manager: TM-Admin already has `MediaAsset`, `MediaView`, and storage adapters for local/Cloudinary/S3-R2. **Upgrade the existing Media Center** into the unified asset hub with `model3d` media type, reference tracking, versioning/lifecycle, and large-file uploads.

Integrate the AI Media Assistant inside TM-Admin's Media Center / Product editor. Do not place AI file generation inside `tm-platform`: Platform holds pure contracts while Admin manages providers, jobs, outputs, and publish approvals.

## 5. Rollout Order

1. **P0 — tm-platform:** finalize schemas and tests; release a backward-compatible minor version of `tm-data-contracts`.
2. **P0 — tm-admin:** update Company/Product/MediaAsset models, migration dry-run, and address/3D admin UI.
3. **P0 — tm-site:** adopt updated contracts, own Mongoose models/repos/APIs, and safe map/3D rendering.
4. **P1 — Media lifecycle:** direct-to-object-storage uploads for large files, asset usage tracking, versioning, derivatives, and orphan detection.
5. **P1 — AI Media Assistant:** metadata and image actions first; capability-gated image/file generation; 3D generation in a dedicated phase.
6. **P2 — Cross-app optimization:** CI contract conformance, revalidation webhooks, data ownership matrix, and monitoring.

## 6. How to Delegate to AI Agents

Open each repository-specific Markdown file in the target repo and instruct the agent to:

1. Read `AGENTS.md`, README, ADRs, current source, and record `HEAD` commit.
2. Audit actual files/fields/routes before editing; revise the plan if code has moved.
3. Implement in phases without bypassing checks or breaking backward compatibility.
4. Provide migration dry-runs and test both legacy and new document shapes before overwriting data.
5. Commit only on a dedicated branch; never merge/deploy to production without owner approval.
6. Report modified files, test commands/output, migration counts, residual risks, and open owner decisions.

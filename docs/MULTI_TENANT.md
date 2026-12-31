# Multi-Tenant Branding, Assets & Build Pipeline (`tm-admin`)

> Updated for the current Next.js App Router architecture of `tm-admin`.

A single `tm-admin` codebase serves multiple white-label brands/tenants via `TM_TENANT_CODE` (or `TENANT_ID`), automatically standardizing branding, PWA icons, favicons, `<head>` metadata, and supporting single-tenant or batch builds.

Related docs: [deployment/tenant-deployment.md](deployment/tenant-deployment.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [README.md](README.md)

Contents:

1. [Tenant Directory Structure](#structure)
2. [Source Logo Priority Rule (`logo.svg` -> `logo.png`)](#logo-priority)
3. [`TM_TENANT_CODE` Resolution & Environment Merging](#resolution)
4. [Auto-Generated Assets (PWA + Favicon)](#assets)
5. [Creating & Configuring a New Tenant](#new-tenant)
6. [Updating Logos / Icons for an Existing Tenant](#update-icons)
7. [Dev & Build Scripts (Single Tenant or All)](#build-scripts)
8. [npm Scripts Summary](#scripts)

---

<a id="structure"></a>
## 1. Tenant Directory Structure

All tenant brand profiles live under `public/tenants/` (committed to Git so CI/CD, Vercel, Docker, and server builds have static assets ready):

```text
public/
└── tenants/
    ├── default/
    │   ├── brand.json
    │   ├── logo.svg            # Priority #1
    │   ├── apple-touch-icon.png
    │   ├── pwa-192.png
    │   ├── pwa-384.png
    │   ├── pwa-512.png
    │   ├── pwa-maskable-192.png
    │   ├── pwa-maskable-512.png
    │   ├── favicon.ico
    │   └── favicon.svg
    └── <tenant-id>/
        ├── brand.json
        ├── logo.svg            # Falls back automatically to logo.png if absent
        └── ...
```

Per-tenant environment files sit at the repository root as `.env.<tenant-id>` (excluded from Git via `.gitignore`).

---

<a id="logo-priority"></a>
## 2. Source Logo Priority Rule (`logo.svg` -> `logo.png`)

Both **asset generation (`scripts/lib/tenant-core.mjs`)** and **runtime resolution (`lib/tenantBranding.server.ts`)** follow the same strict priority order:

1. **Priority 1:** `public/tenants/<tenant-id>/logo.svg`
2. **Priority 2 (if no `logo.svg`):** `public/tenants/<tenant-id>/logo.png`
3. **Next fallbacks:** `logo.webp` → `logo.jpg` → `logo.jpeg`
4. **Default fallback:** If a tenant directory has no logo file, the runtime falls back to `public/tenants/default/logo.svg` → `public/tenants/default/logo.png`, or `tenant:new` (without `--logo`) synthesizes a vector `logo.svg` from `brand.json` colors.

> For `.svg` sources, rasterization density is computed dynamically from the SVG's `viewBox` / `width` / `height` so 512×512 PNG icons remain sharp even when the source SVG is small (`24×24`, `1em`, etc.).

---

<a id="resolution"></a>
## 3. `TM_TENANT_CODE` Resolution & Environment Merging

1. **Read tenant code**: prefers `TM_TENANT_CODE`, then `TENANT_ID`, defaulting to `'default'`. Allows only `[a-z0-9-]` (max 48 chars; blocks path traversal).
2. **Locate tenant directory**: checks `public/tenants/<cleanId>/`; if missing, strips suffixes `-admin`, `-cms`, `-website`, `-web` (e.g., `TM_TENANT_CODE=sentuan-admin` → `public/tenants/sentuan/`), then falls back to `default`.
3. **Brand config merge order**: `DEFAULT_BRAND_META` → `public/tenants/default/brand.json` → `public/tenants/<tenant-id>/brand.json` → env overrides (`TM_BRAND_NAME`, `TM_BRAND_SHORT_NAME`, `TM_BRAND_TAGLINE`, `TM_BRAND_DESCRIPTION`, `TM_PRIMARY_COLOR`, `TM_ACCENT_COLOR`, `TM_BG_COLOR`, `TM_THEME_COLOR`, `TM_GRADIENT_FROM`, `TM_GRADIENT_TO`, `TM_BRAND_MONOGRAM`).
4. **CLI `.env` load order (`scripts/run-tenant.mjs`)**: `.env` → `.env.local` → `.env.<stripped>` → `.env.<tenant-id>` (shell/CI environment variables retain highest precedence; each tenant builds in its own process so env vars never leak between tenants).
5. **Runtime consumers**:
   - `app/layout.tsx`: title, description, OpenGraph, `apple-touch-icon`, `favicon.svg`, `favicon.ico`, `pwa-192.png`, `pwa-512.png`, `themeColor`.
   - `app/manifest.ts`: dynamically generates `/manifest.webmanifest` from the active tenant's `brand` and `assets`.
   - `app/api/v1/public/branding/route.ts`: returns the canonical `TenantBrandingDTO` (7 asset keys per `@tuanmjnh/tm-admin-contracts`).

---

<a id="assets"></a>
## 4. Auto-Generated Assets (PWA + Favicon)

Running `tenant:assets`, `tenant:assets:all`, `tenant:new`, or `tenant:prepare` uses `sharp` to generate the following files under `public/tenants/<tenant-id>/`:

| File | Size & Format | Purpose |
|---|---|---|
| `apple-touch-icon.png` | `180×180` PNG (4% padding) | iOS/iPadOS home screen icon |
| `pwa-192.png` | `192×192` PNG (4% padding) | PWA Manifest & shortcut icons |
| `pwa-384.png` | `384×384` PNG (4% padding) | PWA Manifest |
| `pwa-512.png` | `512×512` PNG (4% padding) | PWA Manifest & OpenGraph preview |
| `pwa-maskable-192.png` | `192×192` PNG (16% padding, `backgroundColor` fill) | Small maskable PWA icon |
| `pwa-maskable-512.png` | `512×512` PNG (16% padding, `backgroundColor` fill) | Large maskable PWA icon |
| `favicon.ico` | Multi-size `16×16`, `32×32`, `48×48` ICO | Standard desktop browser favicon |
| `favicon.svg` | Verbatim copy of `.svg` source or PNG-wrapped `128×128` SVG | Modern SVG favicon |

---

<a id="new-tenant"></a>
## 5. Creating & Configuring a New Tenant

### Option 1: Using a `.svg` (recommended) or `.png` source logo

```bash
npm run tenant:new -- sentuan \
  --name "Sen Tuan Furniture" \
  --short "Sen Tuan" \
  --tagline "Sales & warehouse management" \
  --desc "Sen Tuan Furniture operations platform" \
  --color "#0f766e" \
  --accent "#2dd4bf" \
  --bg "#071314" \
  --monogram "ST" \
  --logo path/to/logo.svg
```

If no `.svg` is available, pass `--logo path/to/logo.png` — the script copies it to `public/tenants/<tenant-id>/logo.png` and generates all crisp icons/favicons from that PNG.

This creates:
- `public/tenants/sentuan/brand.json`
- `public/tenants/sentuan/logo.svg` (or `logo.png`) + all 8 PWA & favicon files
- `.env.sentuan` (config template with `TM_TENANT_CODE`, `TENANT_ID`, `MONGODB_DB_NAME=tm_admin_sentuan`)

### Option 2: Without `--logo`
If `--logo` is omitted, a vector `logo.svg` is synthesized from `--from` / `--to` / `--accent` and used to render the full icon set.

---

<a id="update-icons"></a>
## 6. Updating Logos / Icons for an Existing Tenant

- **Replace from an external file:**
  ```bash
  # Pass .svg (default priority) or .png
  npm run tenant:assets -- sentuan --logo path/to/new-logo.svg

  # When replacing a previous logo.svg with a logo.png
  npm run tenant:assets -- sentuan --logo path/to/new-logo.png --clean-source
  ```
- **Replace the file directly in `public/tenants/<tenant-id>/`, then rebuild assets:**
  ```bash
  npm run tenant:assets -- sentuan --force
  ```
- **Backfill missing assets (or regenerate all) across every tenant:**
  ```bash
  npm run tenant:assets:all
  npm run tenant:assets:all -- --force
  ```

---

<a id="build-scripts"></a>
## 7. Dev & Build Scripts (Single Tenant or All)

### Development
```bash
npm run dev:tenant -- sentuan
# Or specify a custom port:
npm run dev:tenant -- sentuan --port 3001
```

### Production Build for One Tenant
```bash
# Build into .next/ (prepares assets + loads .env.sentuan)
npm run build:tenant -- sentuan

# Build into isolated directory .next-tenants/sentuan/ (does not overwrite .next/)
npm run build:tenant -- sentuan --isolated
```

### Production Build for All Tenants
```bash
# Build all tenants under public/tenants/ sequentially into .next-tenants/<tenant-id>/
npm run build:tenants:all

# Build only specific tenants
npm run build:tenants:all -- --only default,sentuan

# Validate config, prepare assets & print plan without running next build
npm run build:tenants:all -- --dry-run
```

Each isolated build writes `.next-tenants/<tenant-id>/tenant-build.json`, with a global summary at `.next-tenants/build-summary.json`.

### Start Production Server for One Built Tenant
```bash
npm run start:tenant -- sentuan
npm run start:tenant -- sentuan --port 3000 --isolated
```

---

<a id="scripts"></a>
## 8. npm Scripts Summary

| Script (`package.json`) | Command | Purpose |
|---|---|---|
| `npm run tenant:list` | `node scripts/tenant-tools.mjs list` | List all tenants, active logo priority (`logo.svg` / `logo.png`), `.env`, and 9/9 asset status |
| `npm run tenant:new -- <id>` | `node scripts/tenant-tools.mjs new` | Create `brand.json`, `.env.<id>`, `logo.svg`/`logo.png`, and all 8 icon/favicon files |
| `npm run tenant:assets -- <id>` | `node scripts/tenant-tools.mjs assets` | Generate/update icons & favicons for one tenant (`logo.svg` -> `logo.png` priority) |
| `npm run tenant:assets:all` | `node scripts/tenant-tools.mjs assets:all` | Generate/backfill icons & favicons for all tenants (pass `-- --force` to overwrite) |
| `npm run tenant:prepare -- [id]` | `node scripts/tenant-tools.mjs prepare` | Check & automatically backfill missing assets before running |
| `npm run dev:tenant -- <id>` | `node scripts/run-tenant.mjs dev` | Prepare assets + load `.env.<id>` + run `next dev --turbopack` |
| `npm run build:tenant -- <id>` | `node scripts/run-tenant.mjs build` | Prepare assets + load `.env.<id>` + run `next build` (supports `--isolated`, `--dist-dir`) |
| `npm run build:tenants:all` | `node scripts/run-tenant.mjs build --all` | Build all tenants sequentially into `.next-tenants/<id>/` and write `build-summary.json` |
| `npm run start:tenant -- <id>` | `node scripts/run-tenant.mjs start` | Load `.env.<id>` + start `next start` from `.next` or `.next-tenants/<id>` |
| `npm run brand:icons` | `node scripts/generate-brand-icons.mjs` | Quickly generate brand icons using `--tenant <id>` and `--logo <path>` |

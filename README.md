# TM-Admin

A self-contained business operations, omnichannel commerce, multilingual CMS, AI/infrastructure provider hub, and centralized brand management platform — built 100% on **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4 + shadcn/ui**, and **MongoDB (Mongoose + `@tuanmjnh/tm-*`)**.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Core Modules & Features](#core-modules--features)
- [Setup, Seeding & Running Locally](#setup-seeding--running-locally)
- [Environment Variables](#environment-variables)
- [Testing & Quality Checks](#testing--quality-checks)
- [API Surface](#api-surface)
- [Security & Access Control (Root vs Admin)](#security--access-control-root-vs-admin)
- [Technical & Architecture Docs](#technical--architecture-docs)
- [License](#license)

---

## Architecture Overview

- **Fully Standalone (MongoDB)**: All user accounts, sessions, RBAC permissions, AI/Storage/Email provider configs (encrypted with AES-256-GCM), and business data live directly in MongoDB — no external auth dependency and no public self-registration.
- **Multi-Environment (Local & Cloud)**: Runs smoothly with `pnpm` locally, `npm` on AI Studio, and deploys cleanly to **Vercel**, **Netlify**, and **Cloudflare Workers (OpenNext)**.
- **Multilingual & Multi-Tenant**: Supports localized content (`Record<string, string>`), multi-currency operations, and per-tenant branding (`TM_TENANT_CODE`, static assets under `public/tenants/<code>/`).
- **Ecosystem APIs**:
  - **Public API v1** (`/api/v1/public/*`): Powers storefronts/websites, toggled dynamically via `SystemConfig.publishToWebsite`.
  - **Portal API v1** (`/api/v1/portal/*`): Serves Customer (`/portal`) and Supplier (`/supplier`) portals.
  - **Service API v1** (`/api/v1/service/*`): ERP/SSR synchronization via `X-Service-Key` or Admin/Root Bearer token.

---

## Tech Stack

| Category | Technology |
| --- | --- |
| **Framework** | Next.js `16.x` (App Router, Node.js Runtime), React `19.x`, TypeScript `5.9` |
| **Styling & UI** | Tailwind CSS v4, shadcn/ui (Radix UI Portals), `lucide-react`, `motion`, `sonner` |
| **Database & Platform SDK** | MongoDB, Mongoose `^9.13.6`, `@tuanmjnh/tm-core`, `@tuanmjnh/tm-auth`, `@tuanmjnh/tm-mongo`, `@tuanmjnh/tm-ai-client`, `@tuanmjnh/tm-storage`, `@tuanmjnh/tm-utils`, `@tuanmjnh/tm-types` |
| **Validation & Security** | Zod `^4.6.7`, `scrypt` + `timingSafeEqual`, AES-256-GCM encrypted provider secrets |
| **Testing** | ESLint `9`, TypeScript strict check, Client/Server boundary check, Node Test Runner (`node --test`) |

---

## Core Modules & Features

### Primary Routes

| Route | Description |
| --- | --- |
| `/` | **Admin Workspace** — Unified operations console (Dashboard Analytics, Command Palette, `vi`/`en` i18n, Dark/Light mode, PWA, standardized confirmation dialogs with action-specific icons). |
| `/login` | **Internal Sign-In** — Sign in with Email or Username (no public self-registration). |
| `/portal` | **Customer Portal** — Self-service portal for customers to track orders and quotations. |
| `/supplier` | **Supplier Portal** — Portal for suppliers to track purchase orders and payables. |
| `/privacy` | **Privacy Policy** — Public bilingual (`vi`/`en`) legal page, no sign-in required. |
| `/terms` | **Terms of Service** — Public bilingual (`vi`/`en`) legal page, no sign-in required. |

### Admin Modules (`components/admin/views/`)

- **Sales & CRM**: Orders (`OrdersView`), Quotations (`QuotationsView`), Point of Sale (`PosView`), Customers & Segments (`CustomersView`), Promotions (`PromotionsView`), Shipping (`ShippingView`).
- **Products & Supply Chain**: Products (`ProductsView`), Categories (`CategoriesView`), Inventory & Stock Movements (`InventoryView`), Purchasing & Suppliers (`PurchasingView`).
- **Finance & Analytics**: Cashbook / Transactions (`FinanceView`), Reports (`ReportsView`).
- **Content & Website (CMS)**: Posts, Static Pages & SEO (`PagesView`), Navigation Menus (`MenusView`), Media Library (`MediaView`), Inquiry Inbox (`InquiriesView`).
- **HR, Providers & System**: Staff & Payroll (`StaffView`), Roles & Permissions (`RolesView`), System Accounts (`AccountsPanel`), AI & Infrastructure Providers (`ProvidersView`), Notifications (`NotificationsView`), Audit Log (`AuditLogView`), System Settings (`SettingsView`), Data Maintenance (`SystemMaintenancePanel`), **Seed Studio** (`SeedStudioPanel` — `root` only).

---

## Setup, Seeding & Running Locally

### 1. Prerequisites

- **Node.js** `>= 24.0.0`
- **pnpm** (recommended; single committed lockfile is `pnpm-lock.yaml`)
- **MongoDB** (local `mongodb://127.0.0.1:27017` or MongoDB Atlas `mongodb+srv://...`)

### 2. Install & Configure Environment

```bash
pnpm install
cp .env.example .env.local
```

Populate `MONGODB_URI`, `MONGODB_DB_NAME`, and the two bootstrap account sets in `.env.local`:
- `SEED_ROOT_EMAIL`, `SEED_ROOT_USERNAME`, `SEED_ROOT_PASSWORD` → creates the **Root** account (`role: 'root'`, full access to Seed Studio and permanent deletion).
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` → creates the **Admin** account (`role: 'admin'`, operational admin without permanent delete or Seed Studio access).

### 3. Seeding Data (CLI & Seed Studio)

```bash
# Seed core system + Root & Admin accounts + default sample data
pnpm seed

# Seed core system only (languages, company, config, roles, Root & Admin accounts)
pnpm seed:core

# Dry run without writing to MongoDB
pnpm seed:dry

# Customize by industry, scale, modules, or a seed.config.json exported from Seed Studio
node scripts/seed.mjs --industry=fashion_retail --scale=large --brand="Sora Fashion"
node scripts/seed.mjs --modules=core,catalog,sales,finance --days=30 --seed=2026
node scripts/seed.mjs --config=seed.config.json

# Safely remove ONLY seed-tagged sample records (preserves real data & core collections)
pnpm seed:purge

# Show all CLI flags
node scripts/seed.mjs --help
```

### 4. Development & Deployment

```bash
pnpm dev             # http://localhost:3000
pnpm run dev:local   # http://localhost:5005
```

- **Vercel**: Connect the Git repository using the default `vercel.json`.
- **Netlify**: Uses `netlify.toml` (Node 22 + `@netlify/plugin-nextjs`).
- **Cloudflare Workers (OpenNext)**:
  ```bash
  pnpm run cf-build
  pnpm run preview
  pnpm run deploy
  ```
- **Self-hosted Node.js**:
  ```bash
  pnpm run build
  pnpm run start
  ```

---

## Environment Variables

All secret keys are read server-side only; **never** prefix secrets with `NEXT_PUBLIC_`.

| Variable | Required | Description |
| --- | --- | --- |
| `APP_URL` | Recommended | Base URL of the application. |
| `TM_TENANT_CODE` | Optional | Active tenant code (default: `default`). |
| `TM_SITE_ALLOWED_ORIGINS` | Optional | Comma-separated list of CORS-allowed origins. |
| `MONGODB_URI` | Yes | MongoDB / MongoDB Atlas connection string. |
| `MONGODB_DB_NAME` | Optional | Target MongoDB database name (defaults to URI DB name). |
| `MONGODB_AUTH_SOURCE` | Optional | MongoDB authentication database (default: `admin`). |
| `AUTH_SESSION_SECRET` | **Required in production** | Session signing secret (>= 32 chars in production; fail-closed if missing). |
| `TM_PROVIDER_SECRET_KEY` | Recommended | AES-256-GCM encryption key for provider API keys stored in MongoDB. |
| `TM_ADMIN_SERVICE_KEY` | Optional | `X-Service-Key` auth header secret for `/api/v1/service/*`. |
| `SEED_ROOT_EMAIL`, `SEED_ROOT_USERNAME`, `SEED_ROOT_NAME`, `SEED_ROOT_PASSWORD` | When seeding | CLI-provisioned `root` account (auto-generates a strong password if omitted). |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | When seeding | CLI-provisioned `admin` account (`admin` role only). |
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Optional | AI provider fallbacks (encrypted MongoDB configs take precedence). |
| `CLOUDINARY_*`, `SMTP_*`, `VAPID_*` | Optional | Media storage, SMTP email, and Web Push fallbacks. |

---

## Testing & Quality Checks

| Command | Purpose |
| --- | --- |
| `pnpm run check:all` | Runs `next typegen`, `tsc --noEmit`, `eslint .`, `check-client-boundary.mjs`, and `scripts/test-unit.mjs`. |
| `pnpm test` | Runs the standalone unit & security test suite (`scripts/test-unit.mjs`). |
| `pnpm run test:live` | Runs live integration smoke tests (`scripts/verify-core.mjs`) against `TEST_BASE_URL` (default `http://localhost:3000`). |
| `pnpm run clean` | Removes the `.next` build output directory. |

---

## API Surface

- **Health & OpenAPI**: `GET /api/health`, `GET /api/ready`, `GET /api/v1/openapi`.
- **Public API v1 (`/api/v1/public/*`)**: `bootstrap`, `branding`, `posts`, `products`, `pages`, `inquiries`, `orders/lookup`, `supplier/orders`, `push-config`.
- **Portal API v1 (`/api/v1/portal/*`)**: `my-orders`, `my-quotations`, `my-purchase-orders`.
- **Service API v1 (`/api/v1/service/*`)**: `summary`, `catalog`, `orders`.
- **Admin & System APIs (`/api/*`)**: `auth/*`, `accounts`, `roles`, `settings`, `languages`, `providers`, `categories`, `products`, `warehouses`, `inventory/movements`, `orders`, `quotations`, `customers`, `customer-segments`, `suppliers`, `purchasing`, `shipping/*`, `finance`, `promotions`, `staff`, `hr/*`, `posts`, `pages`, `menus`, `media`, `inquiries`, `notifications`, `audit`, `analytics/dashboard`, `system/maintenance`, `system/seed` (`root` only).

---

## Security & Access Control (Root vs Admin)

- **5-Tier Role Model (`server/policies/permissions.ts`)**:
  - `root`: Highest privilege; exclusively allowed to **permanently delete data** (`DELETE`), operate **Seed Studio** (`/api/system/seed`), and manage `root` accounts/roles.
  - `admin`: Manages operations, staff permissions, provider configs, and data maintenance — **cannot** permanently delete records or access Seed Studio.
  - `staff`: Operates according to customizable RBAC role matrices (`manager`, `staff`, `warehouse`, `accountant`, etc.).
  - `customer`: Accesses `/portal`.
  - `supplier`: Accesses `/supplier`.
- **Privilege Escalation & Data Leak Protection**:
  - `server-only` protects the entire DB/Auth/Secrets layer.
  - Passwords are hashed with `crypto.scryptSync` and verified in constant time via `crypto.timingSafeEqual`.
  - Rich text content is sanitized through `lib/sanitizeHtml.ts`.
  - The last active `root` account is protected against deactivation or deletion.

---

## Technical & Architecture Docs

The single entry point for all project documentation is [`docs/README.md`](docs/README.md) (self-contained, no external checkouts required):

- **AI/Dev Entry Points & Standards**: [`AGENTS.md`](AGENTS.md), [`docs/audit/MASTER.md`](docs/audit/MASTER.md), [`docs/audit/AI_IMPLEMENTATION_RULES.md`](docs/audit/AI_IMPLEMENTATION_RULES.md).
- **Decisions & Roadmap**: [`docs/audit/OWNER_DECISIONS.md`](docs/audit/OWNER_DECISIONS.md) (`D0 = B` Next-first, `D1 = A`, `D2 = B`, `D6 = A`, `D7 = A`), [`docs/audit/ARCHITECTURE_DECISIONS.md`](docs/audit/ARCHITECTURE_DECISIONS.md) (9 ADRs), [`docs/audit/UPGRADE_ROADMAP.md`](docs/audit/UPGRADE_ROADMAP.md).
- **Audits & Architecture Contracts**: [`docs/audit/DATABASE_AUDIT.md`](docs/audit/DATABASE_AUDIT.md), [`docs/audit/API_SECURITY_AUDIT.md`](docs/audit/API_SECURITY_AUDIT.md), [`docs/audit/API_INVENTORY.md`](docs/audit/API_INVENTORY.md), [`docs/architecture/AUTH_AND_RBAC.md`](docs/architecture/AUTH_AND_RBAC.md), [`docs/architecture/MODULE_SPECS.md`](docs/architecture/MODULE_SPECS.md), [`docs/architecture/UI_ARCHITECTURE_GUIDE.md`](docs/architecture/UI_ARCHITECTURE_GUIDE.md).
- **Environment, Testing & Operations**: [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md), [`docs/TESTING.md`](docs/TESTING.md), [`docs/deployment/RUNBOOK.md`](docs/deployment/RUNBOOK.md).
- **`nuxt4-cms` Reference Docs (Read-Only)**: [`docs/reference/README.md`](docs/reference/README.md) and `docs/reference/nuxt4-cms/`.

---

## License

This project is released under the **Apache License 2.0**. See [`LICENSE`](./LICENSE) for details and [`NOTICE`](./NOTICE) for copyright and trademark notices.

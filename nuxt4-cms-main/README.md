# Nuxt 4 CMS

> **Version**: 1.2.10 · **Nuxt** ^4.4.2 · **Package manager**: pnpm 10.32.1
> Integrated management system: CMS content, products, commerce, POS, inventory, purchasing, finance, HR, notifications — with RBAC, PWA and i18n (en/vi).

---

## Table of Contents

- [Overview](#overview)
- [Technology Stack](#technology-stack)
- [Quick Start](#quick-start)
- [Scripts](#scripts)
- [Project Structure](#project-structure)
- [Authentication & Access Control](#authentication--access-control)
- [Documentation](#documentation)
- [Deployment](#deployment)
- [Security Notes](#security-notes)

---

## Overview

Single Nuxt 4 app (SPA + Nitro API) that provides:

| Area | What's included |
|------|-----------------|
| **Content (CMS)** | Posts, static pages, categories, attributes, keywords, SEO metadata |
| **Products** | Items, variants, options, attributes, categories, pricing, QR/barcode, bulk import/export |
| **Commerce** | Customers, segments, orders (create/list/detail), POS counter sales, cart & checkout (public API) |
| **Inventory** | Stock levels, adjustments, import/export, transfers, warehouses, suppliers, purchase orders |
| **Finance** | Transactions, payments, debts, financial center, reports |
| **HR** | Staff, attendance, payroll |
| **Portals** | Customer portal (browse/order/track) and supplier portal (PO fulfillment) under separate route prefixes |
| **Notifications** | In-app notifications plus Web Push (VAPID) and optional Firebase Cloud Messaging |
| **System** | Users, roles (RBAC), system routes, system config, dynamic menu builder, data import, seed/recalc (root only) |
| **Settings** | Company profile, Connect providers (Google, Cloudinary), mail, media library, menu |
| **Platform** | PWA (`@vite-pwa/nuxt`), i18n (en/vi), Cloudinary media, Google OAuth, TipTap/TinyMCE editors |

---

## Technology Stack

### Frontend
- **Framework**: Nuxt `^4.4.2` (Vue `^3.5.30`)
- **UI**: @nuxt/ui `^4.5.1` + Tailwind CSS `^4.2.1`
- **State**: Pinia (`@pinia/nuxt ^0.11.3`) + `pinia-plugin-persistedstate`
- **Editors**: TipTap `^3.20.3`, TinyMCE `^8.3.2`, json-editor-vue
- **Icons**: Iconify (Lucide, Simple Icons)
- **Utilities**: @vueuse/core `^13.9.0`, date-fns `^4.1.0`, zod `^4.3.6`

### Backend (Nitro)
- **Database**: MongoDB via Mongoose `^9.3.0`
- **Auth**: JWT (`jsonwebtoken ^9.0.3`) + bcrypt `^5.1.1`, server middleware `server/middleware/1.auth.ts`
- **Media**: Cloudinary `^2.9.0`
- **Push**: web-push `^3.6.7` (VAPID) + firebase-admin `^13.7.0`
- **Validation**: zod `^4.3.6`

### Tooling
- **Package manager**: pnpm `10.32.1` (via `packageManager`)
- **TypeScript**: `^5.9.3`, lint: ESLint `^9.39.4` (`@nuxt/eslint`)
- **PWA**: `@vite-pwa/nuxt ^1.1.1`
- **HTTPS dev**: mkcert (scripts `mkcert:*`)
- **Deployment**: Vercel presets (scripts `build:vercel*`, `deploy:vercel*`) or `Dockerfile`

---

## Quick Start

### 1. Install

```bash
git clone <repository-url>
cd nuxt4-cms
pnpm install
```

### 2. Environment

```bash
cp .env.example .env
```

Every key is optional in development — code falls back to built-in defaults (see [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for the full table and security notes). Minimum for real data:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_NAME=nuxt4-cms
```

### 3. Start dev server

```bash
pnpm run dev
```

App runs at `http://localhost:3000` (API under `/api`).

### 4. Seed data (development only)

Seeding is done through API endpoints, not a script file:

```bash
# list available seed modules
curl http://localhost:3000/api/v1/root/seed

# seed one module (e.g. users, roles, routes, ...)
curl -X POST http://localhost:3000/api/v1/root/seed/users

# drop a seeded module
curl -X DELETE http://localhost:3000/api/v1/root/seed/users
```

> In development, `server/middleware/1.auth.ts` auto-authorizes `/api/v1/root/seed/*` as a root system user. In production these endpoints require a real root session.

### 5. Default accounts (seeded data)

| Role | Email | Password |
|------|-------|----------|
| ROOT | `root@example.com` | `Bd%u&kSdW%qU#104` |
| ADMIN | `admin@example.com` | `password123` |
| MANAGER | `manager@example.com` | `password123` |

> Change these immediately on any shared/production environment.

---

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm run dev` | Dev server |
| `pnpm run dev:https` | Dev server over HTTPS (mkcert) |
| `pnpm run build` | Production build (`prebuild` clears caches) |
| `pnpm run preview` | Preview production build |
| `pnpm run typecheck` | `nuxt typecheck` |
| `pnpm run lint` | ESLint |
| `pnpm run build:vercel` / `deploy:vercel` | Vercel build / deploy |
| `pnpm run build:node-server` | Standalone Node server build |
| `pnpm run run:local` | Run built `.output/server/index.mjs` |
| `pnpm run scripts:generate-vapid-keys` | Generate Web Push VAPID keys |
| `pnpm run pwa-generator` | Generate PWA icons from `images/logo.png` |
| `pnpm run cache:clear` | Remove `.nuxt`, `.output`, caches |

---

## Project Structure

```
nuxt4-cms/
├── app/                        # Frontend
│   ├── pages/                  # 87 route pages (admin, portals, finance, HR, ...)
│   ├── components/             # 189 Vue components
│   ├── composables/            # 62 composables (useAuth, usePermission, ...)
│   ├── stores/                 # 22 Pinia stores (persisted state)
│   ├── layouts/  middleware/  plugins/  utils/  assets/
│   └── app.vue
├── server/                     # Nitro API
│   ├── api/
│   │   ├── auth/               # login, register, refresh, logout, me, routes
│   │   └── v1/                 # admin/ customer/ supplier/ public/ notify/ system/ root/
│   ├── middleware/
│   │   ├── 0.mongodb.ts        # DB connection guard
│   │   └── 1.auth.ts           # JWT + session + RBAC gate (METHOD:/path)
│   ├── models/                 # 40 Mongoose models
│   ├── services/               # 27 services (business logic)
│   ├── data/seed-data/         # Seed datasets (users, roles, routes, ...)
│   ├── utils/                  # seed.database, mongo helpers, storage, ...
│   └── plugins/                # config bootstrap, cache purge
├── i18n/locales/               # en.json, vi.json
├── shared/                     # Shared types/utilities
├── docs/                       # Documentation (see table below)
├── images/  public/            # Assets, PWA icons
├── scripts/                    # VAPID key generation, recalc helpers
├── mkcert/                     # Local HTTPS certificates
├── Dockerfile                  # Container build (no compose file)
├── nuxt.config.ts              # runtimeConfig, PWA, i18n, image, robots
├── .env.example                # All environment keys (template)
└── package.json
```

---

## Authentication & Access Control

- **Endpoints** `server/api/auth/*`: `login`, `register`, `refresh`, `logout`, `me`, `routes`.
- **Tokens**: short-lived access token (default `JWT_EXPIRE=1h`) + refresh token (default `JWT_REFRESH_EXPIRE=7d`), delivered as `Bearer` header or `auth_token` cookie.
- **Gate**: `server/middleware/1.auth.ts` verifies token, checks the session is still active (60s status cache), then loads the user's role.
- **RBAC**: permissions are derived from `role.allowedRoutes` — each system route carries `METHOD:/path` permission strings. Admin/supplier routes are checked against those strings; `/api/v1/root/*` requires the root flag.
- **Client**: `useAuth` / `usePermission` composables + `/api/auth/routes` for menu/route gating.

Full walkthrough: [docs/AUTH_SESSIONS.md](docs/AUTH_SESSIONS.md).

---

## Documentation

All documentation lives in [`docs/`](docs/INDEX.md):

| Document | Purpose |
|----------|---------|
| [docs/INDEX.md](docs/INDEX.md) | Documentation hub |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, layers, data flows |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | API endpoint reference (all route groups) |
| [docs/QUICK_REFERENCE.md](docs/QUICK_REFERENCE.md) | Cheatsheet: enums, patterns, commands |
| [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) | Environment variables & defaults |
| [docs/AUTH_SESSIONS.md](docs/AUTH_SESSIONS.md) | Auth, tokens, sessions, RBAC |
| [docs/CONNECT_PROVIDERS.md](docs/CONNECT_PROVIDERS.md) | Google / Cloudinary Connect |
| [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md) | In-app + Web Push + Firebase |
| [docs/PWA.md](docs/PWA.md) | PWA & service worker |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Vercel & Docker deployment |
| [docs/modules/SYSTEM_MODULE.md](docs/modules/SYSTEM_MODULE.md) | Users, roles, routes, config, menus |
| [docs/modules/CATALOG_MODULE.md](docs/modules/CATALOG_MODULE.md) | Products, categories, attributes, pricing |
| [docs/modules/CONTENT_MODULE.md](docs/modules/CONTENT_MODULE.md) | Posts, pages, categories, keywords |
| [docs/modules/COMMERCE_MODULE.md](docs/modules/COMMERCE_MODULE.md) | Customers, segments, orders |
| [docs/modules/POS_GUIDE.md](docs/modules/POS_GUIDE.md) | Point of sale |
| [docs/modules/INVENTORY_MODULE.md](docs/modules/INVENTORY_MODULE.md) | Stock, warehouses, transfers |
| [docs/modules/INBOUND_WORKFLOW.md](docs/modules/INBOUND_WORKFLOW.md) | Suppliers, purchase orders, goods receipt |
| [docs/modules/ORDER_WORKFLOW.md](docs/modules/ORDER_WORKFLOW.md) | Order lifecycle |
| [docs/modules/FINANCE_MODULE.md](docs/modules/FINANCE_MODULE.md) | Transactions, payments, debts, reports |
| [docs/modules/HR_MODULE.md](docs/modules/HR_MODULE.md) | Staff, attendance, payroll |

---

## Deployment

### Vercel

```bash
pnpm run build:vercel     # or deploy:vercel / deploy:vercel-exist
```

Set environment variables in Vercel project settings (copy keys from `.env.example`).

### Docker

A `Dockerfile` is included (no compose file):

```bash
docker build -t nuxt4-cms .
docker run -p 3000:3000 -e MONGODB_URI=<uri> -e JWT_SECRET=<secret> nuxt4-cms
```

Details: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Security Notes

- JWT access + refresh tokens with server-side session records (`UserSession`) — revoking a session invalidates its tokens.
- bcrypt password hashing; RBAC enforced server-side in `1.auth.ts`.
- Root-only API namespace (`/api/v1/root/*`) for seed/recalc and destructive operations.
- Cloudflare Turnstile verification on the public checkout endpoint (optional, dev dummy key fallback).
- **Secrets**: `.env` values override built-in defaults — several defaults in `server/services/config.service.ts` contain development credentials; see the warnings in [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md).

---

## Contributing

Follow the existing code style (ESLint + `pnpm run typecheck` must pass). For questions or issues, open a GitHub issue.

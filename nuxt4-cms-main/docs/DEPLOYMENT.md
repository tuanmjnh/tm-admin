# Deployment

> Last verified against code: 2026-10-19

Three supported paths, all driven by `package.json` scripts (`package.json:8-38`):

| Path | Build | Run |
|---|---|---|
| **Vercel** | `build:vercel*` / `vercel:build` | Vercel platform |
| **Docker** | `docker build` (runs `npm run build` inside) | `docker run` → `node .output/server/index.mjs` |
| **Node server** | `build:node-server` | `run:local` |

The app is a **SPA** (`ssr: false`, `nuxt.config.ts:16`) - no server-side rendering, only Nitro server routes under `/api`.

Related documentation: [INDEX.md](INDEX.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [API_REFERENCE.md](API_REFERENCE.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [PWA.md](PWA.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

Contents:

1. [Build & deploy scripts](#scripts)
2. [Path A - Vercel](#vercel)
3. [Path B - Docker](#docker)
4. [Path C - Node server](#node-server)
5. [Build environment & tooling](#tooling)
6. [Production checklist](#checklist)
7. [Environment variables](#env)
8. [Post-deploy smoke checks](#smoke)

<a id="scripts"></a>
## 1. Build & deploy scripts

| Script | Command (`package.json`) | Notes |
|---|---|---|
| `dev` | `nuxt dev` | port 3000, host `0.0.0.0` (`nuxt.config.ts:191-194`) |
| `dev:https` | `nuxt dev --https --ssl-cert ./mkcert/... --ssl-key ./mkcert/...` | local HTTPS via bundled `mkcert/` |
| `dev:vercel` | `vercel dev` | local Vercel runtime |
| `build` | `nuxt build` | **`prebuild` runs `cache:clear` first** |
| `prebuild` | `pnpm run cache:clear` | `rimraf .nuxt .vercel node_modules/.cache node_modules/.vite .output` |
| `build:node-server` | `NODE_OPTIONS=--max-old-space-size=8GB nuxi build --preset=node-server` | produces `.output/server/index.mjs` |
| `build:vercel` | `NODE_OPTIONS=... nuxi build --preset=vercel` | explicit Nitro Vercel preset |
| `build:vercel8` | same + `NUXT_BUILD=true` | variant |
| `vercel:build` | `vercel build` | Vercel's own build (framework detection) |
| `vercel:dev` | `vercel dev --prebuilt` | |
| `deploy:vercel` | `vercel deploy --prebuilt --archive=tgz` | needs a build output that has **not** been wiped by `cache:clear` |
| `deploy:vercel-exist` | `vercel dist --prod --name nuxt4-cms` | deploys an existing `dist` folder |
| `run:local` | `node .output/server/index.mjs` | run the built server |
| `cache:clear` | `rimraf .nuxt .vercel node_modules/.cache node_modules/.vite .output` | deletes build output **and** `.vercel` |
| `pwa-generator` | `pwa-asset-generator images/logo.png ./icons` | see [PWA.md](PWA.md) - tool is not installed |
| `scripts:generate-vapid-keys` / `web-push:generate-vapid-keys` | VAPID key generation | see [NOTIFICATIONS.md](NOTIFICATIONS.md) |
| `postinstall` | `nuxt prepare` | runs after every install |
| `lint` / `typecheck` | `eslint .` / `nuxt typecheck` | `typescript.typeCheck` is off in builds (`nuxt.config.ts:312`) |

Nitro preset in `nuxt.config.ts` is **commented out** (`// preset: 'vercel'`, `:207`) - the preset always comes from a script flag (`--preset=...`), from `vercel build`/Vercel's framework detection, or from Nitro's default (node server).

<a id="vercel"></a>
## 2. Path A - Vercel

### 2.1 Steps

1. **Import the repo** into Vercel (framework preset: Nuxt). Note `vercel.json` sets `git.deploymentEnabled: false` - **git-push auto-deploy is disabled**; deployments are created by explicit `vercel deploy` (or by enabling it again in the dashboard).
2. **Set environment variables** in the project settings for *both* Build and Runtime scopes - keys are listed in `.env.example` (see [ENVIRONMENT.md](ENVIRONMENT.md) for the full table): at minimum `MONGODB_URI`, `MONGODB_NAME`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `WEBSITE_URL`, `REVALIDATE_SECRET`, plus `CLOUDINARY_*`, `GOOGLE_*`, `TURNSTILE_SECRET_KEY`, `VAPID_*` / `FIREBASE_*`, `PWA_*` (build-time).
3. **Pick a build command**:

| Build command | Output used by | When |
|---|---|---|
| `pnpm run vercel:build` (`vercel build`) | Vercel's default `--prebuilt` flow | recommended for `deploy:vercel` |
| `pnpm run build:vercel` | Nitro `vercel` preset | explicit preset control |
| `pnpm run build:vercel8` | same + `NUXT_BUILD=true` | alternate build |
| `pnpm run build` | default Nitro preset | not recommended on Vercel |

Then `pnpm run deploy:vercel` (`vercel deploy --prebuilt --archive=tgz`) or `pnpm run deploy:vercel-exist` (`vercel dist --prod --name nuxt4-cms`).
Do **not** run `cache:clear`/`prebuild` between building and `--prebuilt` deploy: `cache:clear` deletes `.vercel` and `.output` (`package.json:30`).

4. **Runtime**: `vercel.json` rewrites every path to `/__nuxt_spa_fallback`, so unknown routes are served by the SPA shell (matching `workbox.navigateFallback: '/'`, see [PWA.md](PWA.md)).

### 2.2 Serverless-specific code (verified)

- `server/utils/mongo.database.ts` imports `attachDatabasePool` from `@vercel/functions` (`:2`, called `:80`) to hand the Mongoose pool to the Vercel runtime; connection tuning is serverless-oriented: `maxPoolSize: 1`, `bufferCommands: false`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 15000`, `connectTimeoutMS: 10000`, `retryWrites: true` (`:63-72`).
- `server/middleware/0.mongodb.ts:2` skips connecting when `BUILD === 'true'` or `PRERENDER === 'true'` (build/prerender time).
- `server/middleware/1.auth.ts` runs before every request for `/api/auth`, `/api/v1/admin`, `/api/v1/root`, `/api/v1/customer`, `/api/v1/supplier`, `/api/v1/notify` - see [API_REFERENCE.md](API_REFERENCE.md) §1.
- Dependencies for this path are present: `@vercel/blob`, `@vercel/functions` (`package.json:61-62`).

### 2.3 Repo config present / absent (verified)

| File | Status |
|---|---|
| `vercel.json` | **present** - `git.deploymentEnabled: false`, rewrite `/(.*)` → `/__nuxt_spa_fallback` |
| `.vercelignore` | **absent** - ignore rules come from `.gitignore`/Vercel defaults |
| `docker-compose*.yml` | **absent** (no compose file in the repo) |
| `.env.example` | present - copy to `.env` locally; use its keys for Vercel env vars |

<a id="docker"></a>
## 3. Path B - Docker

`Dockerfile` (35 lines, multi-stage):

| Stage | Base image | Steps |
|---|---|---|
| `builder` | `node:22-alpine` | `WORKDIR /app` → `COPY package.json ./` → `RUN npm install` → `COPY . .` → `RUN npm run build` |
| `runner` | `node:22-alpine` | `COPY --from=builder /app/.output ./.output` → `ENV NITRO_HOST=0.0.0.0` → `ENV NITRO_PORT=3000` → `EXPOSE 3000` → `CMD ["node", ".output/server/index.mjs"]` |

Only `package.json` is copied before install (no lockfile), so installs are not lockfile-pinned; devDependencies **are** installed (needed for the build). `node_modules` and `.output` from the host are excluded by `.dockerignore` (which also excludes `.git`, `dist`, `.nuxt`, `.env`, `Dockerfile` - note `.env` is **not** baked into the image, so all config must be passed at run time).

Build & run:

```bash
docker build -t nuxt4-cms .

docker run -p 3000:3000 \
  -e MONGODB_URI="mongodb://user:pass@host:27017/db?authSource=admin" \
  -e MONGODB_NAME="nuxt4-cms" \
  -e JWT_SECRET="<random>" \
  -e JWT_REFRESH_SECRET="<random>" \
  -e WEBSITE_URL="https://cms.example.com" \
  nuxt4-cms
```

The server binds `0.0.0.0:3000` via `NITRO_HOST`/`NITRO_PORT` (Dockerfile:28-29). `node .output/server/index.mjs` is the same entry as `pnpm run run:local`.

**Build caveats (verify before relying on the image):**

- `npm run build` triggers the `prebuild` hook `pnpm run cache:clear` (`package.json:17`), but the builder image (`node:22-alpine`) ships no enabled `pnpm`. If the build fails on `pnpm: not found`, enable corepack/pnpm in the builder stage or adjust the script.
- `cache:clear` shells out to `rimraf`, which is **not** declared in `package.json` (it is only present transitively in a pnpm install) - it may be missing after `npm install`.
- There is **no compose file**; orchestration (volumes, restart policy, reverse proxy) is up to you.

<a id="node-server"></a>
## 4. Path C - Node server (self-hosted)

```bash
pnpm install
pnpm run build:node-server     # nuxi build --preset=node-server → .output/
pnpm run run:local             # node .output/server/index.mjs
```

- Bind with `NITRO_HOST` / `NITRO_PORT` env vars (the same mechanism the Dockerfile uses).
- Plain `pnpm run build` also produces a runnable `.output` with Nitro's default preset; `build:node-server` makes the preset explicit and raises `NODE_OPTIONS=--max-old-space-size=8192`.
- Local HTTPS dev helper: `pnpm run mkcert:install` → `mkcert:localhost` → `pnpm run dev:https` (`package.json:9,33-36`).

<a id="tooling"></a>
## 5. Build environment & tooling

- **Package manager is pinned**: `"packageManager": "pnpm@10.32.1"` (`package.json:111`) and a `pnpm-workspace.yaml` exists (it only holds pnpm build allow/deny lists: `ignoredBuiltDependencies` for `@parcel/watcher`, `@tailwindcss/oxide`, `esbuild`, `unrs-resolver`, `vue-demi`; `onlyBuiltDependencies` for `better-sqlite3`, `sharp`, `bcrypt`, `keytar` - native modules whose install scripts are whitelisted).
- **`.npmrc`**: `shamefully-hoist=true` (flat `node_modules`, closest to npm layout).
- **Native deps**: `bcrypt` (`package.json:47`) is a native module - install can fall back to a source build when no prebuilt binary matches the platform. The Dockerfile installs with plain `npm install`, where pnpm's `onlyBuiltDependencies`/`ignoredBuiltDependencies` lists do not apply.
- **Memory**: builds are given `NODE_OPTIONS=--max-old-space-size=8192` in `build:vercel*`, `build:node-server`; heavier variants exist (`build:heavy`, `build:parallel`, `build:debug`, `build:debugjs`).
- **No type checking during build**: `typescript.typeCheck: false` (`nuxt.config.ts:312`) - run `pnpm run typecheck` separately in CI.
- **Modules are mode-dependent**: `@nuxt/eslint` is only added when `NODE_ENV === 'development'` (`nuxt.config.ts:5`).
- **`postinstall`**: `nuxt prepare` regenerates types/`.nuxt` on every install (Vercel runs it automatically).

<a id="checklist"></a>
## 6. Production checklist

**Secrets & connectivity**

- [ ] `JWT_SECRET` / `JWT_REFRESH_SECRET` set to real random values. `nuxt.config.ts:33-34` falls back to hard-coded defaults - anything signing/verifying with the shipped default is forgeable. (`auth.service.ts:28,45` reads them via `runtimeConfig.jwtSecret` / `jwtRefreshSecret`.)
- [ ] `CONFIG_ENCRYPTION_KEY` set to a random 32+ character key for AES-256-GCM symmetric encryption of sensitive data (TOTP secrets, carrier credentials in `server/modules/totp/encryption.ts`).
- [ ] `MONGODB_URI` set to the real cluster. The default is `mongodb://localhost:27017` (`nuxt.config.ts:23`); the middleware fails with `MONGODB_URI is not defined` only if that default is removed.
- [ ] `MONGODB_HISTORY_URI` and `MONGODB_NOTIFICATION_URI` set if you use the separate history DB / the **mongodb** notification provider (the latter is mandatory for that provider - see [NOTIFICATIONS.md](NOTIFICATIONS.md) §2).
- [ ] `WEBSITE_URL`, `PUBLIC_CMS_URL` point at the production origins; `REVALIDATE_SECRET` replaced (it has a hard-coded default in `nuxt.config.ts:27` **and** `config.service.ts:89`).
- [ ] `CLOUDINARY_*` and `GOOGLE_*` overridden. `config.service.ts:58-65` ships working fallback credentials (Cloudinary cloud/API key/secret, Google client id/secret) and `:66-83` ships fallback VAPID + Firebase keys - **assume the compiled defaults are public and rotate them**.

**Environment / mode**

- [ ] `NODE_ENV=production` at run time (Vercel sets it; set it for Docker/node-server). `.env.example` ships `NODE_ENV=development` - do not copy that to production, it would also turn on the ESLint module (`nuxt.config.ts:5`) and the PWA dev service worker ([PWA.md](PWA.md) §6).
- [ ] **Dev seed bypass is development-only**: `server/middleware/1.auth.ts:17-23` injects a fake root user (`userId: 'system-seed'`) for `/api/v1/root/*seed*` **only** when `NODE_ENV === 'development'`. In production those routes require a real root token - no action needed beyond not forcing `NODE_ENV=development`. (How seeding works: [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md).)

**Cookies / HTTPS**

- [ ] Serve over HTTPS. `server/api/auth/login.post.ts:32-42` sets `auth_refresh_token` (`httpOnly`, `sameSite: 'lax'`, 7 days) and `auth_logged_in` with `secure: process.env.NODE_ENV === 'production'` - secure cookies are dropped by browsers on plain HTTP. The access token lives in the client-set `auth_token` cookie (see [AUTH_SESSIONS.md](AUTH_SESSIONS.md)).

**Turnstile**

- [ ] Set `TURNSTILE_SECRET_KEY` for production checkout: `server/api/v1/public/commerce/checkout.post.ts:15` falls back to Cloudflare's public test secret `1x0000000000000000000000000000000AA` when the env var is missing, and verification failures are ignored while that dummy value is in use.

**Optional features**

- [ ] Push/PWA: `VAPID_*` or `FIREBASE_*` + `PWA_*` build vars - see [NOTIFICATIONS.md](NOTIFICATIONS.md) and [PWA.md](PWA.md).
- [ ] After changing `PWA_*`, rebuild - they are read at build time from `process.env`.

<a id="env"></a>
## 7. Environment variables

The authoritative list lives in **[ENVIRONMENT.md](ENVIRONMENT.md)** (and `.env.example` as a copyable template). Not duplicated here; group summary:

| Group | Keys | Consumed by |
|---|---|---|
| Runtime | `NODE_ENV` | mode switches (seed bypass, cookie `secure`, ESLint/PWA dev) |
| MongoDB | `MONGODB_URI`, `MONGODB_NAME`, `MONGODB_HISTORY_URI`, `MONGODB_HISTORY_NAME`, `MONGODB_NOTIFICATION_URI` | `runtimeConfig` + `config.service` defaults |
| URLs | `WEBSITE_URL`, `PUBLIC_API_BASE`, `PUBLIC_CMS_URL` | `runtimeConfig` (`nuxt.config.ts:26,39-40`) |
| Auth | `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EXPIRE`, `JWT_REFRESH_EXPIRE` | `runtimeConfig`; expiry actually resolved as `configService.get('jwt_expire') \|\| config.jwtExpire \|\| '1h'` (`auth.service.ts:27,36`) |
| Encryption | `CONFIG_ENCRYPTION_KEY` | `server/modules/totp/encryption.ts` (AES-256-GCM symmetric encryption for TOTP secrets, carrier credentials) |
| Webhooks/secrets | `REVALIDATE_SECRET`, `TURNSTILE_SECRET_KEY` | `runtimeConfig`/`config.service`, checkout |
| Media/OAuth | `CLOUDINARY_*`, `GOOGLE_*` | `config.service` defaults |
| Push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `FIREBASE_*` | `config.service` → [NOTIFICATIONS.md](NOTIFICATIONS.md) |
| PWA (build time) | `PWA_ID`, `PWA_NAME`, `PWA_SHORT_NAME`, `PWA_DESCRIPTION`, `PWA_THEME_COLOR`, `PWA_BG_COLOR` | `nuxt.config.ts:51-57` → [PWA.md](PWA.md) |
| Build flags | `BUILD`, `PRERENDER` (set by tooling) | skip DB connect during build (`0.mongodb.ts:2`) |

<a id="smoke"></a>
## 8. Post-deploy smoke checks

1. `GET /api/v1/public/system/config` returns the public config JSON (only `isPublic` keys are exposed - `server/api/v1/public/system/config.get.ts`).
2. Login works and the `auth_refresh_token` cookie comes back as `Secure` (`server/api/auth/login.post.ts`).
3. `GET /api/v1/notify` with a valid token returns `{ success: true, ... }` instead of 401 (auth gate behavior in [API_REFERENCE.md](API_REFERENCE.md) §8).
4. The document head contains the injected PWA manifest and the service worker registers (no manual registration code exists - see [PWA.md](PWA.md) §8).
5. Profile → Push Notifications toggle stores a subscription (`POST /api/v1/notify/subscribe`) if you enabled push.
6. `pnpm run lint` / `pnpm run typecheck` pass in CI (builds skip type checking - `nuxt.config.ts:312`).

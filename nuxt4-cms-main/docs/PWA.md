# PWA & Service Worker

> Last verified against code: 2026-09-27

The app is a client-rendered SPA (`ssr: false`, `nuxt.config.ts:16`) made installable by **`@vite-pwa/nuxt`** (devDependency `^1.1.1`, `package.json:105`; registered as a module at `nuxt.config.ts:12`). Everything PWA-related lives in the top-level `pwa` block, `nuxt.config.ts:45-94`.

Related documentation: [INDEX.md](INDEX.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [NOTIFICATIONS.md](NOTIFICATIONS.md) · [DEPLOYMENT.md](DEPLOYMENT.md)

Contents:

1. [What is configured](#config)
2. [Manifest & PWA_* env overrides](#manifest)
3. [Workbox (generated SW) settings](#workbox)
4. [Custom service worker - public/push-sw.js](#custom-sw)
5. [How push integrates with the PWA](#push-integration)
6. [Dev vs build behavior](#dev-vs-build)
7. [Icons & regenerating them](#icons)
8. [Registration](#registration)
9. [File inventory & precache](#inventory)
10. [Local verification](#verify)
11. [Checklist / gotchas](#checklist)

<a id="config"></a>
## 1. What is configured

| Setting | Value | Source |
|---|---|---|
| Module | `@vite-pwa/nuxt` | `nuxt.config.ts:12` |
| `registerType` | `'autoUpdate'` (new SW takes over without prompting) | `:49` |
| Strategy | default **`generateSW`** (workbox builds the SW) - the `injectManifest`/`srcDir`/`filename` lines are commented out | `:46-48` |
| Manifest | see §2 | `:50-78` |
| Workbox | see §3 | `:79-87` |
| Dev SW | `devOptions.enabled: process.env.NODE_ENV === 'development'`, `type: 'module'`, `suppressWarnings: true` | `:88-93` |
| Nuxt devtools | `devtools: { enabled: false }` (unrelated to the PWA dev service worker) | `:18` |
| Nitro | `compressPublicAssets: true` | `:208` |

No other PWA options exist in the repo (no `pwa.manifest` elsewhere, no `vitePwa` key, no `registerSW.ts`/`virtual:pwa-register` usage - grep across `app/` and `*.ts` returned nothing).

<a id="manifest"></a>
## 2. Manifest & `PWA_*` env overrides

| Manifest field | Env var (build time) | Default |
|---|---|---|
| `id` | `PWA_ID` | `nuxt4-cms-pwa` |
| `name` | `PWA_NAME` | `Nuxt4 CMS` |
| `short_name` | `PWA_SHORT_NAME` | `Nuxt4 CMS` |
| `description` | `PWA_DESCRIPTION` | `A production-ready CMS powered by Nuxt UI` |
| `theme_color` | `PWA_THEME_COLOR` | `#ffffff` |
| `background_color` | `PWA_BG_COLOR` | `#ffffff` |
| `scope` | - | `/` |
| `display` | - | `standalone` |
| `orientation` | - | `portrait` |

These are read with `process.env` inside `nuxt.config.ts` (not `runtimeConfig`), so they are **baked in at build time**. `.env.example:68-74` ships the same keys.

Icons (3 entries, `nuxt.config.ts:60-77`):

| src | sizes | type | purpose |
|---|---|---|---|
| `/pwa-192x192.png` | 192x192 | image/png | - |
| `/pwa-512x512.png` | 512x512 | image/png | - |
| `/pwa-512x512.png` | 512x512 | image/png | `any maskable` (same file, no dedicated maskable asset) |

Both files exist in `public/` (verified), alongside `favicon.ico`, `favicon.svg`, `placeholder.png`, `templates/**` and the custom worker `push-sw.js`.

<a id="workbox"></a>
## 3. Workbox (generated SW) settings

```ts
workbox: {
  importScripts: ['/push-sw.js'],
  navigateFallback: '/',
  cleanupOutdatedCaches: true,
  skipWaiting: true,
  clientsClaim: true,
  globIgnores: ['**/node_modules/**/*', 'push-sw.js', 'workbox-*.js'],
  globPatterns: ['**/*.{js,css,html,png,jpg,jpeg,svg,ico}']
}
```

- **Precache**: all built `js`, `css`, `html`, `png`, `jpg`, `jpeg`, `svg`, `ico` assets (`globPatterns`).
- **Ignored by the precache glob** (`globIgnores`): `node_modules`, the custom worker itself (`push-sw.js`) and workbox runtime chunks (`workbox-*.js`) - `push-sw.js` is loaded at runtime through `importScripts` instead of being precached.
- **Navigation**: `navigateFallback: '/'` - unknown URLs fall back to the SPA shell (the SPA/offline shell behavior; see `vercel.json` for the equivalent server-side rewrite in [DEPLOYMENT.md](DEPLOYMENT.md)).
- **Updates**: `skipWaiting` + `clientsClaim` + `registerType: 'autoUpdate'` → a new worker activates immediately and claims open clients; `cleanupOutdatedCaches` drops old precaches.

<a id="custom-sw"></a>
## 4. Custom service worker - `public/push-sw.js`

**Yes, a custom SW file exists**: `public/push-sw.js` (119 lines, plain JS, copied verbatim from `public/` into the build output and pulled into the generated worker via `workbox.importScripts`). It is the **only** custom worker file in the repo (no `service-worker/`, no `sw.ts`, no `sw.js` elsewhere - `public/**` contains exactly one `*-sw.js`).

What it does:

| Part | Lines | Behavior |
|---|---|---|
| SDK import | 7-8 | `importScripts` of Firebase **compat** builds `firebase-app-compat.js` + `firebase-messaging-compat.js` `9.0.0` from `www.gstatic.com` (network dependency at worker start) |
| `message` | 16-25 | receives `{ type: 'SET_FIREBASE_CONFIG', config }` from the page and calls `firebase.initializeApp(config)` + `firebase.messaging()` (only once, guarded by `firebase.apps.length`) |
| `push` | 30-71 | parses `event.data.json()`, normalizes FCM-style (`data.notification`) vs plain Web Push payloads, defaults: title `Thông báo mới`, body `Bạn có thông báo mới từ hệ thống`, `icon: '/pwa-192x192.png'`, `badge: '/favicon.ico'`, `tag: data.notificationId` (or time-based) with `renotify: true`, `vibrate: [200,100,200]`, actions `open`/`close`; shows it with `registration.showNotification` |
| `notificationclick` | 76-107 | closes the notification, ignores `close` action, then focuses an already-open window at `notification.data.url`, else navigates the first open client, else `clients.openWindow(url)` |
| `activate` / `install` | 112-119 | `clients.claim()` and `self.skipWaiting()` |

<a id="push-integration"></a>
## 5. How push integrates with the PWA (verified)

The two features are wired together - this was checked, not assumed:

1. **Worker composition**: the generated workbox SW executes `importScripts(['/push-sw.js'])` (`nuxt.config.ts:80`), so `push`/`notificationclick` handlers live in the custom file while precaching/routing live in the generated one.
2. **Registration**: `useWebPush()` (`app/composables/core/useWebPush.ts`) only ever uses `navigator.serviceWorker.ready` / `getRegistration()` - there is no second `serviceWorker.register()` call in the codebase, so the PWA module's registration is the one push depends on.
3. **FCM mode**: `registerDevice()` posts `SET_FIREBASE_CONFIG` (built from the public system config) to `registration.active`, then calls `getToken(..., { serviceWorkerRegistration: registration, vapidKey: vapid_public_key })` - FCM reuses the same SW and the same VAPID key that Web Push uses.
4. **Server → SW payload**: `push.service.ts:56-57` defaults `icon: '/pwa-192x192.png'` and `badge: '/favicon.ico'`, i.e. the same PWA icons the manifest references; `push-sw.js:47-48` applies the same defaults when the payload omits them.
5. **HTTPS/secure context**: push and SW registration require a secure context; the repo ships `pnpm run dev:https` (mkcert) for local HTTPS (`package.json:9`, `mkcert:*` scripts) - plain `pnpm run dev` on `http://localhost:3000` still works because localhost is a secure context.

Push configuration itself (VAPID keys, subscription storage, FCM credentials, endpoints) is covered in [NOTIFICATIONS.md](NOTIFICATIONS.md).

<a id="dev-vs-build"></a>
## 6. Dev vs build behavior

- **Development** (`NODE_ENV=development`): `pwa.devOptions.enabled = true` → a development service worker is registered by Vite PWA; `type: 'module'`, `suppressWarnings: true`. (`NODE_ENV` comes from the shell/`.env`; `.env.example` sets `NODE_ENV=development`.)
- **Production build**: `pnpm run build` (or the `build:vercel` / `build:node-server` variants) emits the manifest plus the generated SW into the build output; `registerType: 'autoUpdate'` means users get new versions without an update prompt.
- **Nuxt devtools are off** in both modes (`devtools: { enabled: false }`) - that is the Nuxt devtools toggle, not the PWA dev options.
- The `pwa-generator` script and `PWA_*` env vars only affect builds; the manifest is not rebuilt at runtime.

<a id="icons"></a>
## 7. Icons & regenerating them

- **Source image**: `images/logo.png` (verified present).
- **Script**: `"pwa-generator": "pwa-asset-generator images/logo.png ./icons"` (`package.json:31`).
- **Current state (verified)**:
  - the output directory `./icons` **does not exist**
  - `pwa-asset-generator` is **not** in `dependencies`/`devDependencies` and is **not** installed in `node_modules` → `pnpm run pwa-generator` fails as-is; run it through `pnpm dlx pwa-asset-generator images/logo.png ./icons` or add the package as a devDependency.
- **Wiring**: the manifest does **not** read `./icons`; it hard-codes `/pwa-192x192.png` and `/pwa-512x512.png` from `public/`. After generating, copy/rename the desired outputs into `public/` under those exact filenames (the maskable entry reuses `/pwa-512x512.png`, so a separate maskable asset would need a manifest edit).

<a id="registration"></a>
## 8. Registration

Handled entirely by `@vite-pwa/nuxt` (no manual code). Verified: no `virtual:pwa-register`, no `registerSW`, no `navigator.serviceWorker.register` anywhere in the project sources.

<a id="inventory"></a>
## 9. File inventory & precache

`public/` (verified contents, PWA-relevant):

| File | Role |
|---|---|
| `push-sw.js` | custom worker, loaded by `importScripts` (not precached) |
| `pwa-192x192.png` | manifest icon 192, default push icon |
| `pwa-512x512.png` | manifest icon 512 (also `any maskable`) |
| `favicon.ico`, `favicon.svg` | favicon + default push badge |
| `placeholder.png` | UI placeholder |
| `templates/import/*.csv` | import templates - `.csv` is outside `globPatterns`, so these are **not** precached |

Precache includes built `js`/`css`/`html`/`png`/`jpg`/`jpeg`/`svg`/`ico` only; anything else in the deployment (CSV templates, JSON, maps) is fetched on demand. `push-sw.js` and `workbox-*.js` are explicitly excluded from the glob to avoid double caching (they are delivered through `importScripts` / the SW runtime instead).

<a id="verify"></a>
## 10. Local verification

1. `pnpm run dev` (or `pnpm run dev:https`) - with `NODE_ENV=development`, `devOptions.enabled` registers a dev service worker.
2. DevTools → **Application → Service Workers**: expect one registered worker for the origin; **Application → Manifest** shows `nuxt4-cms-pwa` / `Nuxt4 CMS` with the three icon entries.
3. **Application → Cache Storage** (production build only): the workbox precache appears after `pnpm run build && pnpm run preview`.
4. Network tab: `push-sw.js` is fetched from the origin root; its `importScripts` pulls the two Firebase compat files from `gstatic.com`.
5. Push toggle (needs a logged-in user and either VAPID or Firebase config): Profile → Push Notifications - see [NOTIFICATIONS.md](NOTIFICATIONS.md) §8.

<a id="checklist"></a>
## 11. Checklist / gotchas

- `PWA_*` values must be present in the **build** environment (Vercel project env / shell before `nuxt build`), not just at runtime.
- `push-sw.js` is excluded from the precache glob but must remain reachable at `/push-sw.js` (it ships from `public/`); `importScripts` uses a root-absolute path, so the app must be served from the domain root (`manifest.scope` is `/`).
- The Firebase compat SDKs are loaded from `gstatic.com` inside the worker - if that CDN is blocked, FCM handling in the SW will fail (standard Web Push display still works because it does not need Firebase).
- The maskable icon entry points at the plain 512x512 PNG; for ideal Android adaptive icons generate a dedicated maskable asset.
- `.dockerignore` does **not** exclude `public/`, so container builds include the PWA assets; `vercel.json` has no PWA-specific configuration (see [DEPLOYMENT.md](DEPLOYMENT.md)).

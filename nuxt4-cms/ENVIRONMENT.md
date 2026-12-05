# Environment Variables

> Last verified against code: 2026-09-27

Canonical key list: [`.env.example`](../.env.example) (tracked template — copy to `.env`, which is git-ignored). Every key is **optional in development**: the code falls back to built-in defaults.

Related documentation: [INDEX.md](INDEX.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md) · [NOTIFICATIONS.md](NOTIFICATIONS.md) · [PWA.md](PWA.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

Contents:

1. [How configuration is resolved](#layers)
2. [MongoDB](#mongodb)
3. [App URLs](#urls)
4. [Auth / JWT](#jwt)
5. [Revalidate webhook](#revalidate)
6. [Cloudinary](#cloudinary)
7. [Google OAuth](#google)
8. [Web Push - VAPID](#vapid)
9. [Firebase](#firebase)
10. [Cloudflare Turnstile](#turnstile)
11. [PWA manifest](#pwa)
12. [Runtime & build flags](#flags)
13. [Security warnings](#security)
14. [Multi-environment files](#multienv)
15. [Website cache purge](#purge)
16. [Changing values at runtime](#runtime)

<a id="layers"></a>
## 1. How configuration is resolved

Three independent layers read environment variables:

| Layer | Where | Read pattern |
|---|---|---|
| Nuxt runtime config | `nuxt.config.ts:21-43` (`runtimeConfig`) | `process.env.X \|\| '<fallback>'` → `useRuntimeConfig()` (private keys) / `useRuntimeConfig().public.*` (client) |
| System config service | `server/services/config.service.ts:6-101` (`defaultValues`) | `process.env.X \|\| '<fallback>'` evaluated once at module load, then merged with the `SystemConfig` MongoDB collection in `configService.load()` (`config.service.ts:269-293`) |
| Direct reads | scattered in `server/` | raw `process.env.X \|\| '<fallback>'` at call time |

Precedence (verified):

- **Config service keys** (`configService.get(key)`): `SystemConfig` DB value **>** env-derived default **>** code fallback (`config.service.ts:285` `{ ...defaults, ...dbConfigs }`, `:298`). If a document for that key exists in the database, **the environment variable is ignored**.
- **Runtime config keys**: env value **>** the literal default in `nuxt.config.ts`.
- **Direct reads**: env value **>** the literal default next to the read.
- On DB failure the service falls back to the env/default object (`config.service.ts:289-292`).

<a id="mongodb"></a>
## 2. MongoDB

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `MONGODB_URI` | Main connection string | `mongodb://localhost:27017` | `nuxt.config.ts:23` → `runtimeConfig.mongodb_uri` → `server/utils/mongo.database.ts:53` (`connectMongoDB`), called by `server/plugins/0.config.ts:11` and `server/middleware/0.mongodb.ts:3`; also `scripts/recalc-ancestors.ts` |
| `MONGODB_NAME` | Main database name | `nuxt4-cms` | `nuxt.config.ts:25` → `mongo.database.ts:54`; also default for history/notification DB names (`config.service.ts:74,95`) |
| `MONGODB_HISTORY_URI` | Optional dedicated DB for change-history logs (empty = use main DB) | empty/optional | `config.service.ts:94` (`history_mongo_uri`) → `server/services/history.service.ts:70` (empty → `getHistoryModel()` returns `null`, history falls back to the main connection) |
| `MONGODB_HISTORY_NAME` | DB name for the dedicated history DB | empty/optional (falls back to `MONGODB_NAME`, then `nuxt4-cms`) | `config.service.ts:95` (`history_mongodb_name`) → `history.service.ts:105` |
| `MONGODB_NOTIFICATION_URI` | Optional dedicated DB for notification inbox/task storage | empty/optional | `config.service.ts:73` (`notification_mongo_uri`) → `server/services/notification.mongodb.service.ts:16` (empty → returns `null` models; provider `mongodb` then cannot persist) |

Connection options (verified in `mongo.database.ts:63-72`): `maxPoolSize: 1`, `serverSelectionTimeoutMS: 5000`, `socketTimeoutMS: 15000`, `connectTimeoutMS: 10000`, `retryWrites: true`. See [ARCHITECTURE.md](ARCHITECTURE.md).

<a id="urls"></a>
## 3. App URLs

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `WEBSITE_URL` | Companion (external) website origin used for cache-purge calls | `http://localhost:3001` | `nuxt.config.ts:26` → `runtimeConfig.website_url`. **No reader of `runtimeConfig.website_url` was found** in a repo-wide search; the purge plugin reads the *System Config* key instead — see [§15](#purge) |
| `PUBLIC_API_BASE` | Intended public API base | `/api` | `nuxt.config.ts:39` → `runtimeConfig.public.apiBase`; no consumer found in `app/`, `shared/` or `server/` |
| `PUBLIC_CMS_URL` | Intended public CMS origin | empty/optional | `nuxt.config.ts:40` → `runtimeConfig.public.cmsUrl`; no consumer found |
| — (System Config key `website_url`) | Actual target of the revalidate purge | `https://localhost:3001` (code default, editable in Settings → Branding) | `config.service.ts:15,115` → `server/plugins/1.cacheBust.ts:26` |

`runtimeConfig.public` also exposes a constant `partykitHost: ''` (`nuxt.config.ts:41`) — it has no env key.

<a id="jwt"></a>
## 4. Auth / JWT

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `JWT_SECRET` | HMAC secret for access tokens | built-in dev default (secret) — hardcoded `nuxt.config.ts:33` | `runtimeConfig.jwtSecret` → `server/services/auth.service.ts:28,45` (sign/verify) |
| `JWT_REFRESH_SECRET` | HMAC secret for refresh tokens (must differ from `JWT_SECRET`) | built-in dev default (secret) — hardcoded `nuxt.config.ts:34` | `runtimeConfig.jwtRefreshSecret` → `auth.service.ts:37,54` |
| `JWT_EXPIRE` | Access-token lifetime expression | `1h` | `nuxt.config.ts:35` → `runtimeConfig.jwtExpire`; **effective value is resolved as** `configService.get('jwt_expire') \|\| config.jwtExpire \|\| '1h'` (`auth.service.ts:27`) |
| `JWT_REFRESH_EXPIRE` | Refresh-token lifetime expression | `7d` | `nuxt.config.ts:36` → `runtimeConfig.jwtRefreshExpire`; **effective value** `configService.get('jwt_refresh_expire') \|\| config.jwtRefreshExpire \|\| '7d'` (`auth.service.ts:36`) |
| `CONFIG_ENCRYPTION_KEY` | Master key used for AES-256-GCM symmetric encryption (e.g. TOTP secrets at rest) | empty (falls back to `JWT_SECRET` / runtime secret) | `server/modules/totp/encryption.ts` (derived via scrypt) |

Precedence gotcha (verified): the config service has its own non-empty defaults `jwt_expire: '1h'` and `jwt_refresh_expire: '30d'` (`config.service.ts:43-44`), and `configService.get()` never returns `null` for them. Therefore the **effective refresh-token lifetime is `30d` unless the `SystemConfig` DB overrides it**, even when `JWT_REFRESH_EXPIRE=7d` is set in `.env`. To change expiries reliably, set the `jwt_expire` / `jwt_refresh_expire` keys in System Settings (group `security`) — see [AUTH_SESSIONS.md](AUTH_SESSIONS.md) §5.

<a id="revalidate"></a>
## 5. Revalidate webhook secret

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `REVALIDATE_SECRET` | Shared secret sent in the body of `POST {website}/api/_internal/purge-cache` | built-in dev default (secret) — hardcoded `nuxt.config.ts:27` (an inline comment next to it hints at the plaintext value; scrub it before publishing) | `runtimeConfig.revalidate_secret` → `server/plugins/1.cacheBust.ts:24,66` |

A second default for the same secret exists in `config.service.ts:89` (System Config key `revalidate_secret`, editable in Settings → Security). The purge plugin uses the **runtime config** copy, so the `.env` value is the one that matters at runtime.

<a id="cloudinary"></a>
## 6. Cloudinary (media library)

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `CLOUDINARY_CLOUD_NAME` | Cloud name for uploads/search | built-in dev default (secret) — `config.service.ts:58` | `config.service.ts` key `cloudinary_cloud_name` → `server/services/cloudinary.service.ts:8` (used by all `/api/v1/admin/media/cloudinary/*` endpoints) |
| `CLOUDINARY_API_KEY` | API key (sent with signed uploads) | built-in dev default (secret) — `config.service.ts:59` | `cloudinary.service.ts:9` → `server/api/v1/admin/media/cloudinary/signature.get.ts:10,31` |
| `CLOUDINARY_API_SECRET` | API secret used to sign upload requests | built-in dev default (secret) — `config.service.ts:60` | `cloudinary.service.ts:10` → signature hashing (`signature.get.ts:23-26`) |
| `CLOUDINARY_UPLOAD_PRESET` | Unsigned/signed upload preset | `ml_default` | `cloudinary.service.ts:11` → `signature.get.ts:21,33` |
| `CLOUDINARY_FOLDER` | Root folder inside the cloud | empty/optional | `cloudinary.service.ts:12` → folder scoping in `listFolders`/`listResources` |

Consumers beyond the service: `GET /api/v1/admin/media/config` (`media/config.get.ts:7-13`) reports `connected = !!(cloudName && apiKey && apiSecret)`. The Connect page can also write these keys — see [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md).

<a id="google"></a>
## 7. Google OAuth (Connect → Google)

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | OAuth client ID | built-in dev default (secret) — `config.service.ts:63` | `config.service.ts` key `google_client_id` → `server/services/google.service.ts:20` |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret (code exchange + refresh) | built-in dev default (secret) — `config.service.ts:64` | `google.service.ts:21` → `exchangeCodeForToken` / `refreshAccessToken` |
| `GOOGLE_REDIRECT_URI` | Registered redirect URI; empty = derive from the incoming request | empty/optional | `google.service.ts:22` → fallback built in `server/api/v1/admin/settings/connect/[id]/auth.get.ts:18` and `callback.get.ts:35` (`{origin}/api/v1/admin/settings/connect/{provider}/callback`) |

Details, scopes and endpoints: [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md).

<a id="vapid"></a>
## 8. Web Push - VAPID

Generate with `pnpm run scripts:generate-vapid-keys` (script: `scripts/generate-vapid-keys.js`).

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `VAPID_PUBLIC_KEY` | Public VAPID key (browser push subscription) | built-in dev default (secret) — `config.service.ts:66` | key `vapid_public_key` (public) → `server/services/push.service.ts:18` and client public config |
| `VAPID_PRIVATE_KEY` | Private VAPID key (server signing) | built-in dev default (secret) — `config.service.ts:67` | key `vapid_private_key` → `push.service.ts:19,31` |
| `VAPID_SUBJECT` | Contact (`mailto:` or `https://` URL) | built-in dev default (secret) — `config.service.ts:68` (a real-looking personal address) | key `vapid_subject` → `push.service.ts:20,29` (fallback literal `mailto:admin@example.com` at `:29`) |

If the keys are empty, `push.service.ts:22-24` logs a warning and Web Push silently does nothing. Full pipeline: [NOTIFICATIONS.md](NOTIFICATIONS.md).

<a id="firebase"></a>
## 9. Firebase (second push provider / Firestore mirror)

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `FIREBASE_PROJECT_ID` | Firebase project (Admin SDK + client) | built-in dev default (secret) — `config.service.ts:75` | `server/services/notification.firebase.service.ts:47`; public → `app/composables/core/useWebPush.ts:114` |
| `FIREBASE_CLIENT_EMAIL` | Service-account client email | built-in dev default (secret) — `config.service.ts:76` | `notification.firebase.service.ts:48` |
| `FIREBASE_PRIVATE_KEY` | Service-account private key (PEM, `\n`-escaped) | built-in dev default (secret) — hardcoded PEM literal `config.service.ts:77` | `notification.firebase.service.ts:49` (normalises `\n` → newline) |
| `FIREBASE_API_KEY` | Client SDK API key | built-in dev default (secret) — `config.service.ts:78` | public config → `useWebPush.ts:112` |
| `FIREBASE_AUTH_DOMAIN` | Client SDK auth domain | built-in dev default (secret) — `config.service.ts:79` | public config |
| `FIREBASE_STORAGE_BUCKET` | Storage bucket | built-in dev default (secret) — `config.service.ts:80` | public config |
| `FIREBASE_MESSAGING_SENDER_ID` | FCM sender ID | built-in dev default (secret) — `config.service.ts:81` | public config |
| `FIREBASE_APP_ID` | Client SDK app ID | built-in dev default (secret) — `config.service.ts:82` | `useWebPush.ts:117` |
| `FIREBASE_MEASUREMENT_ID` | Analytics measurement ID | built-in dev default (secret) — `config.service.ts:83` | public config |

Notification provider selection (`mongodb` vs `firebase`) is a System Config key, not an env var: `notification_provider` (`config.service.ts:72`). See [NOTIFICATIONS.md](NOTIFICATIONS.md).

<a id="turnstile"></a>
## 10. Cloudflare Turnstile

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `TURNSTILE_SECRET_KEY` | Server-side verification of the public checkout CAPTCHA | empty/optional — code falls back to a hard-coded public **test** secret, which makes verification a no-op | read directly: `server/api/v1/public/commerce/checkout.post.ts:15,27` |

When the test secret is in use, a failed verification is explicitly ignored (`checkout.post.ts:27`), so checkout is unprotected in development.

<a id="pwa"></a>
## 11. PWA manifest (build time)

Read in `nuxt.config.ts:51-57` (manifest block, `nuxt.config.ts:45-94`).

| Key | Purpose | Default |
|---|---|---|
| `PWA_ID` | Manifest id | `nuxt4-cms-pwa` |
| `PWA_NAME` | Display name | `Nuxt4 CMS` |
| `PWA_SHORT_NAME` | Short name | `Nuxt4 CMS` |
| `PWA_DESCRIPTION` | Description | `A production-ready CMS powered by Nuxt UI` |
| `PWA_THEME_COLOR` | Theme color | `#ffffff` |
| `PWA_BG_COLOR` | Background color | `#ffffff` |

They are baked in at build time — rebuild to apply changes. Details: [PWA.md](PWA.md).

<a id="flags"></a>
## 12. Runtime & build flags

| Key | Purpose | Default | Consuming module |
|---|---|---|---|
| `NODE_ENV` | Environment switch | set by the tooling (`development` locally) | cookie `secure` flag (`server/api/auth/login.post.ts:34,40`, `app/composables/system/useAuth.ts:20`); dev-only seed bypass (`server/middleware/1.auth.ts:18`); ESLint module & PWA devOptions (`nuxt.config.ts:5,90`) |
| `BUILD` | Set by the build pipeline | unset (`empty/optional`) | skip Mongo connect & config load during build: `server/middleware/0.mongodb.ts:2`, `server/plugins/0.config.ts:5` |
| `PRERENDER` | Set by prerender tooling | unset (`empty/optional`) | same two files as `BUILD` |

Both are documented in `.env.example` as *"set by tooling, do not set by hand"*.

<a id="security"></a>
## 13. Security warnings

### 13.1 Hard-coded credential defaults

Several defaults are **real-looking credentials committed to the repository**, not placeholders:

| Location | What is hard-coded |
|---|---|
| `nuxt.config.ts:33-34` | `jwtSecret`, `jwtRefreshSecret` fallbacks |
| `nuxt.config.ts:27` | `revalidate_secret` fallback (+ plaintext-hinting comment) |
| `config.service.ts:58-60` | Cloudinary cloud name / API key / API secret |
| `config.service.ts:63-64` | Google OAuth client ID and client secret |
| `config.service.ts:66-68` | VAPID public + private key and contact subject |
| `config.service.ts:75-83` | Firebase project, service-account email, **private key (full PEM)**, API key, app ID |
| `config.service.ts:51` | A default account-reset password literal (`password_reset`), returned to admins by `POST /api/v1/admin/system/users/[id]/reset-password` |

Risk: anyone with repository access can forge access/refresh tokens (`JWT_SECRET`), call the Google/Cloudinary/Firebase APIs as this project, and push notifications as this VAPID subject. Committed defaults also mean an unset production deployment silently runs on them.

**Env override behaviour** (verified, per layer):

- Runtime-config keys (`JWT_*`, `REVALIDATE_SECRET`): setting the env var replaces the fallback immediately — `process.env.X || '<hard-coded>'`.
- Config-service keys (`CLOUDINARY_*`, `GOOGLE_*`, `VAPID_*`, `FIREBASE_*`): the env var is only read **if the corresponding `SystemConfig` document does not exist** — a value saved from System Settings wins (`config.service.ts:285,298`).
- `password_reset` has **no** env fallback at all (`config.service.ts:51`); it must be changed in System Settings (Security group).

**Production advice:**

1. Set `JWT_SECRET`, `JWT_REFRESH_SECRET`, `REVALIDATE_SECRET` from a cryptographically strong random value (e.g. `openssl rand -hex 32`).
2. Create your own Google OAuth client, Cloudinary cloud, Firebase project and VAPID key pair (`pnpm run scripts:generate-vapid-keys`); supply them via env **or** System Settings, then confirm the hard-coded fallbacks are no longer being used.
3. Delete the hard-coded literals from `nuxt.config.ts` / `config.service.ts` in your fork, and scrub the plaintext-hinting comment at `nuxt.config.ts:27`.
4. Rotate the committed credentials (they are already public history).
5. Set `TURNSTILE_SECRET_KEY` to a real site secret before enabling public checkout.
6. Verify with [DEPLOYMENT.md](DEPLOYMENT.md) §6 checklist.

### 13.2 Values that reach the client

Only `SystemConfig` entries flagged `isPublic: true` are served to the browser (`config.service.ts:103-265`); public examples: `website_url`, `vapid_public_key`, `firebase_project_id`, `firebase_api_key`, `image_storage_mode`, `enabled_modules`. Secrets are `isPublic: false` (`jwt*`, `cloudinary_api_secret`, `google_client_secret`, `vapid_private_key`, `firebase_private_key`, `revalidate_secret`). Never flip those flags.

<a id="multienv"></a>
## 14. Multi-environment files

Git-ignored per-deployment files exist in the repo root, e.g.:

```
.env                 # active file - Nuxt/Nitro loads this one
.env.example         # tracked template
.env.nuxt4-cms       # per-deployment snapshot (git-ignored)
.env.bag-post        # ...
.env.sentuan         # ...
.env.thanh-tung      # ...
```

`.gitignore` ignores `.env`, `.env.*` and `.env*.local`, and re-includes `!.env.example`.

Nuxt reads **only `.env`** in the project root — no script in `package.json` passes `--env-file` or references `.env.<name>` (verified). To switch deployments:

```powershell
Copy-Item .env.nuxt4-cms .env -Force   # activate one profile
Copy-Item .env .env.my-backup           # snapshot the current one
```

Remember that config-service keys already stored in `SystemConfig` override the file — clear/overwrite those documents (System Settings → save) when changing provider credentials.

<a id="purge"></a>
## 15. Website cache purge (`WEBSITE_URL`)

`server/plugins/1.cacheBust.ts` is a Nitro `afterResponse` hook that purges the external website's cache after successful admin mutations:

1. Only `POST/PUT/DELETE/PATCH` on paths containing `/api/v1/admin/` (excluding `/notifications`, excluding status ≥ 400, excluding read-ish suffixes) — `1.cacheBust.ts:10-20`.
2. Maps the path to a cache tag (`posts`, `pages`, `products`, `bootstrap`, `system`, ...) — `:32-46`; unmatched paths are not purged.
3. Sends `POST {websiteUrl}/api/_internal/purge-cache` with body `{ secret, tag, key? }`, 5 s timeout, fire-and-forget — `:66-79`.
4. **URL source**: `configService.get('website_url')` — `:26` (System Config key, default `https://localhost:3001`, edited in Settings → Branding, `config.service.ts:15,115`).
5. **Secret source**: `useRuntimeConfig().revalidate_secret` — `:24` (from `REVALIDATE_SECRET`).

Caveat verified on 2026-09-27: `WEBSITE_URL` populates `runtimeConfig.website_url` (`nuxt.config.ts:26`) but **no code reads that key**; changing the purge target therefore requires updating the `website_url` System Config value (Settings → Branding), not only the env var. If either value is empty the plugin logs `[auto-purge] Missing websiteUrl or secret` and skips (`:27-30`).

<a id="runtime"></a>
## 16. Changing values at runtime

- `configService.load()` runs at server start (`server/plugins/0.config.ts:12`) and merges DB over env defaults; `configService.reload()` re-reads.
- Saving from the System Settings UI calls `configService.set()` / `setMany()` (`config.service.ts:303-343`), which upserts the `SystemConfig` document **and** refreshes the RAM cache — effective immediately, no restart.
- Runtime-config keys (`JWT_*`, `REVALIDATE_SECRET`, `MONGODB_URI`, `WEBSITE_URL`, `PUBLIC_*`) are read from the process environment when the server boots; change them via the host/`.env` and restart (on Vercel set them in project settings for Build *and* Runtime scopes — [DEPLOYMENT.md](DEPLOYMENT.md) §2.1).
- `PWA_*` are compile-time only — rebuild.

---

Generated from `.env.example`, `nuxt.config.ts:21-94`, `server/services/config.service.ts`, and the per-key consumers cited above. See also [DEPLOYMENT.md](DEPLOYMENT.md) §7, [AUTH_SESSIONS.md](AUTH_SESSIONS.md), [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md), [NOTIFICATIONS.md](NOTIFICATIONS.md), [PWA.md](PWA.md), [QUICK_REFERENCE.md](QUICK_REFERENCE.md).

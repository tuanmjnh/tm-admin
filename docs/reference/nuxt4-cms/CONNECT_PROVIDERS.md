# Connect Providers (Settings → Connect)

> Last verified against code: 2026-09-27

The **Settings → Connect** page (`app/pages/settings/connect/index.vue`) wires third-party providers into the CMS. Two providers are implemented today: **Google** (OAuth popup) and **Cloudinary** (credential form / quick connect).

Related documentation: [INDEX.md](INDEX.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [API_REFERENCE.md](API_REFERENCE.md) §2.37 · [ENVIRONMENT.md](ENVIRONMENT.md) §6-§7 · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [QUICK_REFERENCE.md](QUICK_REFERENCE.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

Contents:

1. [Where the provider list comes from](#catalog)
2. [Data model](#model)
3. [Endpoints](#endpoints)
4. [Google](#google)
5. [Cloudinary](#cloudinary)
6. [Disconnect / status / test behaviour](#lifecycle)
7. [Required environment variables](#env)
8. [Known gaps](#gaps)
9. [Storage locations & payload examples](#storage)

<a id="catalog"></a>
## 1. Where the provider list comes from

`index.vue:4` calls `fetchOptions('connect_provider')` → `GET /api/v1/admin/system/data?type=connect_provider&limit=0&_getAll=true` (`app/composables/system/useSystemData.ts`), i.e. rows from the `system_data` collection. They are seeded by `server/data/seed-data/system-data.ts:577-612`:

| code | category | `meta.allowQuickConnect` | Description (en) |
|---|---|---|---|
| `google` | `Utility` | `false` | "Connect with Google to sync data, Drive, Sheets and more." |
| `cloudinary` | `Media` | `true` | "Manage images and videos with Cloudinary cloud storage." |

Each row also carries `meta.icon`, `meta.color`, and a bilingual `title`/`description` rendered with `getLocalizedValue`. The page joins these codes to stored connections: `connects.find(c => c.key === p.code.toLowerCase())` (`index.vue:48-66`), exposing `isConnected`, `isActive`, `connectedEmail` (from `connection.profile.email`).

Connections are loaded with `GET /api/v1/admin/settings/connect` (list, cursor pagination, default sort `-createdAt`, limit 20) via `useAdminConnect.fetchConnects` (`useAdminConnect.ts:9-39`).

<a id="model"></a>
## 2. Data model — `connects` collection

`server/models/Connect.ts`:

| Field | Meaning |
|---|---|
| `key` | unique provider key (`google`, `cloudinary`) |
| `provider`, `code`, `title` | display/identity fields |
| `clientID` | optional client id |
| `credentials` | **Google tokens** (`access_token`, `refresh_token`, `expires_in`, `scope`, `expiry_date`) written by the OAuth callback |
| `authUri`, `redirectUris` | OAuth URI bookkeeping |
| `profile` | Google userinfo (`email`, `name`, `picture`, …) — drives `connectedEmail` in the UI |
| `config` | free-form state: `connected`, `connectedAt`, `email`, `tokens` |
| `isConnected` | whether the provider is linked |
| `isActive` | on/off switch used by the page toggle |
| `history` | `[ChangeData]` audit entries (`connect`, `disconnect`, `enable`, `disable`) |

Google credentials (client id/secret/redirect) and all Cloudinary credentials live in **`SystemConfig`**, not in `connects` — see [§7](#env).

<a id="endpoints"></a>
## 3. Endpoints (10, matches [API_REFERENCE.md](API_REFERENCE.md) §2.37)

Base: `/api/v1/admin/settings/connect` — admin RBAC applies ([AUTH_SESSIONS.md](AUTH_SESSIONS.md) §4).

| Method | Path | Body / params | Response |
|---|---|---|---|
| GET | `` | `?q&limit&cursor&isDeleted&sort&fields` | `{ success, data: Connect[], nextCursor }` |
| POST | `` | `{ provider, ...credentials }` | `{ success, connect }` (Cloudinary only) |
| POST | `/disconnect` | `{ id }` **or** `{ key }` | the updated `Connect` document |
| PUT | `/status` | `{ id, isActive }` | updated `Connect` (404 if missing) |
| GET | `/[id]/auth` | `[id]` = provider code | **302 redirect** to Google's consent URL (Google only) |
| GET | `/[id]/callback` | `?code=&error=` | HTML page that `postMessage`s the result to the opener |
| GET | `/[id]/token` | `[id]` = `google` | `{ accessToken }` (auto-refreshes first) |
| GET | `/[id]/history` | — | change history (`historyService.createHistoryHandler(Connect)`) |
| PUT | `/[id]` | partial `createConnectSchema` payload | `{ success, data, message }` |
| DELETE | `/[id]` | — | `{ success, message }` (hard delete, 404 if missing) |

<a id="google"></a>
## 4. Google

### What "connecting" does

1. The page calls `connectProvider('google')` with **no payload** → `useAdminConnect` opens a centred 600×700 popup at `/api/v1/admin/settings/connect/google/auth` and registers a `message` listener (`useAdminConnect.ts:122-158`).
2. `GET /[id]/auth` (`auth.get.ts`) loads `googleService.getCredentials()` (System Config keys). Missing client id → **400** "Google connection not configured…". The redirect URI is `google_redirect_uri` if set, otherwise derived from the request: `{protocol}//{host}/api/v1/admin/settings/connect/google/callback` (`:18`). It then `sendRedirect`s to Google.
3. Consent URL built by `googleService.getAuthUrl` (`google.service.ts:30-50`) with scopes:
   - `userinfo.profile`, `userinfo.email`
   - `drive.readonly`, `spreadsheets.readonly`, `documents.readonly`
   - `mail.google.com/`
   plus `response_type=code`, `access_type=offline`, `prompt=consent` (forces a `refresh_token`).
4. `GET /[id]/callback` (`callback.get.ts`): Google `error` → **400**; no `code` → **400**; missing client id/secret → **500**. Otherwise it
   - exchanges the code (`googleService.exchangeCodeForToken` → `POST https://oauth2.googleapis.com/token`),
   - fetches userinfo (`GET https://www.googleapis.com/oauth2/v3/userinfo`),
   - `findOneAndUpdate({ key: 'google' }, …, { upsert: true })` storing `credentials` (with `expiry_date = now + expires_in`), `config.connected/connectedAt/email`, `isConnected: true`, `profile`, and a history entry `action: 'connect'` (`:47-74`),
   - returns an HTML page that runs `window.opener.postMessage({ type: 'oauth-connect', provider: 'google', status: 'success' }, origin)` and closes itself (`:76-90`); failures return the error variant with `status: 'error'` (`:93-107`).
5. The popup listener validates `event.origin === window.location.origin`, shows a toast and re-fetches the list; a manually closed popup simply removes the listener (`useAdminConnect.ts:136-158`).

### Afterwards — what the stored token is used for

| Consumer | Call | Purpose |
|---|---|---|
| `GET /[id]/token` | `googleService.getStoredToken()` → returns `{ accessToken }`, refreshing when `expiry_date` is within **60 s** (`token.get.ts:21-51`, persisted back to `credentials`) | token hand-out for client code |
| `server/services/mail.service.ts` | `googleService.getValidToken()` → `GoogleGmailClient` | Gmail API: `listMessages`, `getMessage`, `sendEmail`, trash (`deleteMessage`) |
| `GET/POST/DELETE /api/v1/admin/settings/mail/*` | `mailService.*` (`settings/mail/*.ts`) | Mailbox UI (inbox list, read, send) |
| `POST /api/v1/public/commerce/checkout` | `mailService.sendEmail` (`checkout.post.ts:85,92,99`) | order confirmation emails |
| `useAdminImport.fetchGoogleSheet` | `GET /api/v1/admin/settings/connect/google/token` then `GoogleSheetsClient.getValues(spreadsheetId, 'A1:Z2000')` (`useAdminImport.ts:170-176`) | spreadsheet import |
| `useAdminConnect.checkGoogleConnection` | `GET /api/v1/admin/settings/connect/google/token` (any 2xx = connected) — used by the **Import** page, not by Connect (`useAdminImport.ts:108,125`) | connection probe |

Auto-imported Google clients: `GoogleSheetsClient`, `GoogleDriveClient`, `GoogleDocsClient`, `GoogleGmailClient`, `GoogleClient` (`nuxt.config.ts:139-143`); `GoogleClient` composes drive/sheets/docs (`shared/google/client.ts:13-15`).

<a id="cloudinary"></a>
## 5. Cloudinary

### Two ways to connect

| Mode | Trigger | Payload |
|---|---|---|
| **Quick connect** | "Quick connect" checkbox (checked by default because `meta.allowQuickConnect` is `true`, `index.vue:16-22`) + Connect | `{ provider: 'cloudinary', isQuick: true }` |
| **Manual** | Connect with the checkbox unticked → modal (`index.vue:32-34`) rendered by `LazySystemConnectCloudinary` (`app/components/system/connect/Cloudinary.vue`) | `{ provider: 'cloudinary', cloud_name, api_key, api_secret, upload_preset }` |

The modal pre-fills from `provider.meta`, requires `cloud_name`/`api_key`/`api_secret` (client-side validation `Cloudinary.vue:21-27`), and defaults the preset to `ml_default`.

### What the server does — `POST /api/v1/admin/settings/connect`

`index.post.ts:4-27`:

1. `configService.load(true)` (force-reload System Config).
2. Rejects a missing `provider` (**400**) and any provider other than `cloudinary` (**400** "not supported for manual connection").
3. `cloudinaryService.connect(credentials, currentUser, ip)` (`cloudinary.service.ts:121-194`):
   - `isQuick` → reads `cloudinary_cloud_name/api_key/api_secret/upload_preset` from System Config; missing pieces → **400** "Cloudinary credentials not configured in system settings".
   - **Verification**: `cloudinary_v2.api.root_folders()`; failure → **400** "Cloudinary Verification Failed: …" (`:147-157`).
   - Persists the credentials back to System Config via `configService.set(...)` (`:160-163`).
   - Upserts `connects` `{ key: 'cloudinary', isConnected: true, config: { connected: true, connectedAt } }` and logs history `action: 'connect'`.
4. Response: `{ success: true, connect }`; the page toasts, refreshes the list and closes the modal (`index.vue:27-31,202-203`).

### Afterwards — what Cloudinary is used for

| Consumer | Endpoint / call | Purpose |
|---|---|---|
| `app/composables/services/useCloudinary.getSignature` | `GET /api/v1/admin/media/cloudinary/signature?folder=` → `{ signature, timestamp, cloudName, apiKey, preset, folder }` (SHA-1 over `folder&timestamp&upload_preset` + api secret, `signature.get.ts:21-34`) | signs uploads |
| `useCloudinary.uploadToCloudinary` | browser `POST https://api.cloudinary.com/v1_1/{cloudName}/auto/upload` with `file, api_key, timestamp, signature[, upload_preset, folder]` | actual media upload (XHR with progress) |
| `useCloudinary.listFolders/listFiles/createFolder/deleteFolder/deleteFile/renameFile` | `/api/v1/admin/media/cloudinary/folders*`, `/files*` → `cloudinaryService.listFolders/listResources/createFolder/deleteFolder/deleteResources/renameResource` | media library |
| `GET /api/v1/admin/media/config` | `media/config.get.ts:13` → `connected = !!(cloudName && apiKey && apiSecret)` | status flag for the media module |
| `useCloudinary.getOptimizedUrl/getVideoThumbnail` | builds `https://res.cloudinary.com/{cloudName}/…` URLs | rendering (see [§8](#gaps)) |

`nuxt.config.ts:166-189` whitelists `res.cloudinary.com` for `@nuxt/image` and defines a `cloudinary` alias.

<a id="lifecycle"></a>
## 6. Disconnect / status / test behaviour

| Action | UI | Endpoint | Server effect |
|---|---|---|---|
| **Disconnect** | red "Disconnect" button → confirm modal (`index.vue:74-84,215-220`) | `POST /disconnect { id }` | sets `config = { …, connected: false, connectedAt: null, tokens: null, email: null }`, `isConnected: false`, `profile: null`, pushes history `disconnect`; **credentials are kept** (`disconnect.post.ts:20-39`) |
| **Enable/disable** | `USwitch` on a connected card → `toggleConnectStatus` | `PUT /status { id, isActive }` | `$set: isActive` + history `enable`/`disable` |
| **Delete** | not exposed on this page (API only) | `DELETE /[id]` | `findByIdAndDelete` (404 if missing) |
| **Test** | **no test/verify button exists on the page** | — | verification happens only when connecting (Cloudinary `root_folders()` call; Google code exchange). The only probe helper is `checkGoogleConnection()` → `GET /google/token`, used by the Import page |

Note: Google's tokens live in `credentials`, which `disconnect` does **not** clear — so `GET /google/token` (and therefore Gmail/Sheets calls) keeps working after a disconnect until the document is deleted or reconnected. The page, however, shows "not connected" because `isConnected` is `false`.

<a id="env"></a>
## 7. Required environment variables

Full tables: [ENVIRONMENT.md](ENVIRONMENT.md) §6-§7. Summary:

| Key | Used by | Effect when empty |
|---|---|---|
| `GOOGLE_CLIENT_ID` | `config.service.ts:63` → `googleService.getCredentials()` | `/connect/google/auth` returns **400** "Google connection not configured…" |
| `GOOGLE_CLIENT_SECRET` | `config.service.ts:64` → code exchange + token refresh | `/callback` returns **500** "Google connection configuration missing (Client ID/Secret)"; token refresh fails |
| `GOOGLE_REDIRECT_URI` | `config.service.ts:65` | falls back to `{origin}/api/v1/admin/settings/connect/google/callback` — the URI must be registered in the Google Cloud console |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | `config.service.ts:58-60` → `cloudinaryService.getCredentials()` | quick connect returns **400** "Cloudinary credentials not configured in system settings"; `media/config` reports `connected: false` |
| `CLOUDINARY_UPLOAD_PRESET` | `config.service.ts:61` | falls back to `ml_default` when saving from the Connect form (`cloudinary.service.ts:163`) |
| `CLOUDINARY_FOLDER` | `config.service.ts:62` | empty → resources are listed/created at the cloud root |

Precedence reminder: values **saved through the Connect page are written to `SystemConfig` and then override the environment variables** (`config.service.ts:285,298`) — remove the DB documents if you want the `.env` file to win again. The bundled defaults for these keys are real-looking credentials; see [ENVIRONMENT.md](ENVIRONMENT.md) §13.

<a id="gaps"></a>
## 8. Known gaps (verified, not assumptions)

- **`config.public.cloudinaryCloudName` is undefined.** `useCloudinary.getOptimizedUrl/getVideoThumbnail` read `useRuntimeConfig().public.cloudinaryCloudName` (`useCloudinary.ts:77,97`), but `runtimeConfig.public` only defines `apiBase`, `cmsUrl` and `partykitHost` (`nuxt.config.ts:38-42`) — those two helpers build URLs with an `undefined` cloud name.
- **Disconnect does not revoke Google tokens** (`credentials` untouched) — see [§6](#lifecycle).
- **`isDeleted` filter mismatch**: `GET /connect` filters on `{ isDeleted: query.isDeleted === 'true' }` (`index.get.ts:6`) while the `Connect` schema declares no `isDeleted` field. The global `mongoose.set('strictQuery', true)` (`server/utils/mongo.database.ts:59`) makes Mongoose drop unknown filter keys when casting, so the filter is effectively empty and all connections are returned (default sort `-createdAt`, limit 20). Without that global setting the query would match no documents.
- **`isConnected` vs credentials**: `media/config` reports Cloudinary as connected purely from the presence of the three System Config values, independently of the `connects` document — the two can disagree.
- **Only two providers exist** in the seed catalogue; `connectProvider` has a `facebook` popup branch (`useAdminConnect.ts:122`) but no `/connect/facebook/auth` logic (the auth handler rejects non-`google` providers with **400**).
- **No automatic token refresh job**: Google tokens are refreshed lazily, on demand, with a 60-second expiry buffer (`token.get.ts:21-51`, `google.service.ts:103-133`).

<a id="storage"></a>
## 9. Storage locations & payload examples

### Where each value lives

| Value | Env var | SystemConfig key (group/subGroup) | Written by |
|---|---|---|---|
| Google client id | `GOOGLE_CLIENT_ID` | `google_client_id` (`provider`/`Google`, `config.service.ts:209`) | boot default (`config.service.ts:63`), editable in System settings |
| Google client secret | `GOOGLE_CLIENT_SECRET` | `google_client_secret` (`provider`/`Google`, `:210`) | `config.service.ts:64` |
| Google redirect URI | `GOOGLE_REDIRECT_URI` | `google_redirect_uri` (`provider`/`Google`, `:211`) | `config.service.ts:65` (defaults to `''` → derived from the request) |
| Cloud name / api key / api secret / preset / folder | `CLOUDINARY_*` | `cloudinary_*` (`storage`/`Cloudinary`, `:195-199`) | `config.service.ts:58-62`; the manual Connect form saves them back via `configService.set` (`cloudinary.service.ts:160-163`) |
| Google access/refresh tokens | — | — | `connects.credentials` (`callback.get.ts:54-63`) |
| Connection state (`isConnected`, `isActive`, `profile`, `config.connected`) | — | — | `connects` document |

### Representative payloads

`GET /connect` (MongoDB lean docs, cursor page):

```json
{ "success": true,
  "data": [{ "key": "google", "provider": "Google", "isConnected": true, "isActive": true,
             "profile": { "email": "editor@example.com" },
             "config": { "connected": true, "connectedAt": "…", "email": "editor@example.com" },
             "credentials": { "access_token": "…", "refresh_token": "…", "expiry_date": 1769… } }],
  "nextCursor": null }
```

`GET /connect/google/token`: `{"accessToken":"ya29.…"}` (refreshed when `expiry_date` is within 60 s).

`POST /connect` (Cloudinary quick connect): `{"success":true,"connect":{ …Connect doc… }}`.

`POST /connect/disconnect`: the updated `Connect` document itself (`disconnect.post.ts:42`).

`PUT /connect/status` / `PUT /connect/[id]`: `{"success":true,"data":…,"message":"…"}`.

### UI states rendered per card (`index.vue:62-74`)

| Condition | Badge / controls |
|---|---|
| `connection?.isConnected` | green "Connected" + `connectedEmail`; `USwitch` bound to `connection.isActive`; red "Disconnect" button |
| not connected | grey "Not connected"; "Connect" button (Google) or Connect + Quick-connect checkbox (Cloudinary, `allowQuickConnect`) |
| popup/modal in flight | loading spinner on the button (`connecting.value`) |
| footer | "Refresh" button re-runs `fetchConnects` (`index.vue:96-99`) |

### End-to-end summary

1. **Google**: Connect → popup `GET /connect/google/auth` → Google consent → `GET /connect/google/callback` (code exchange + userinfo + upsert + `postMessage`) → parent re-fetches list → card shows "Connected · email".
2. **Cloudinary (manual)**: Connect → modal → `POST /connect` with the five credentials → server `root_folders()` verification → credentials saved to SystemConfig + `connects` upserted.
3. **Cloudinary (quick)**: Connect with the pre-ticked "Quick connect" → `POST /connect {provider, isQuick:true}` → server reads the credentials already stored in SystemConfig.

---

Related: [API_REFERENCE.md](API_REFERENCE.md) §2.37-§2.38 · [ENVIRONMENT.md](ENVIRONMENT.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [INDEX.md](INDEX.md) · [QUICK_REFERENCE.md](QUICK_REFERENCE.md)

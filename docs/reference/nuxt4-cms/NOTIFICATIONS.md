# Notifications (In-App + Push)

> Last verified against code: 2026-09-27

The system has two planes:

- **In-app inbox** - one stored notification document per recipient (MongoDB **or** Firestore), read through `/api/v1/notify`.
- **Push delivery** - either standard **Web Push (VAPID, `web-push`)** or **Firebase Cloud Messaging (FCM)**, sent to every device stored in `users.pushSubscriptions`.

Both are driven by the same orchestrator (`notification.service.ts`) and are independently switchable through System Config flags.

Related documentation: [INDEX.md](INDEX.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [AUTH_SESSIONS.md](AUTH_SESSIONS.md) · [API_REFERENCE.md](API_REFERENCE.md) · [ARCHITECTURE.md](ARCHITECTURE.md) · [PWA.md](PWA.md) · [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)

Contents:

1. [Data model](#data-model)
2. [Feature flags, provider selection & env](#flags)
3. [User API - /api/v1/notify](#user-api)
4. [Admin API - /api/v1/admin/notifications](#admin-api)
5. [Send pipeline](#send-pipeline)
6. [Push delivery (VAPID Web Push)](#web-push)
7. [Firebase path (Firestore + FCM)](#firebase)
8. [Client side (subscribe / permission flow)](#client)
9. [UI pages](#ui)
10. [Verified notification triggers](#triggers)
11. [i18n keys](#i18n)
12. [Known gaps](#gaps)

<a id="data-model"></a>
## 1. Data model

### 1.1 `notifications` collection (per-recipient inbox row)

`server/models/Notification.ts`

| Field | Type | Notes |
|---|---|---|
| `recipientId` | ObjectId, required | target user |
| `taskId` | ObjectId, required | points at the broadcast/task that produced it |
| `isRead` | Boolean, default `false` | |
| `createdAt` / `updatedAt` | Number (epoch ms) | `timestamps: { currentTime: () => Date.now() }` |

Index: `{ recipientId: 1, isRead: 1, createdAt: -1 }` (`Notification.ts:14`). Collection name: `notifications`.

### 1.2 `notification_tasks` collection (one broadcast = one task)

`server/models/NotificationTask.ts`

| Field | Notes |
|---|---|
| `title`, `message`, `type` | required strings (`type` examples in use: `order`, `inventory`, `purchase_order`, `payment`, `system`) |
| `sender` | snapshot `{ _id, name, username, avatar }` |
| `recipientType` | enum `all` \| `role` \| `users`, default `all` |
| `targetRoles` | ObjectId[] when `recipientType === 'role'` |
| `actionUrl` | deep link opened when the notification is clicked |
| `correlationId` | unique + sparse (used as an alternate lookup key by the admin detail view) |
| `priority` | default `normal` (UI also uses `low`, `high`) |
| `data` | Mixed payload |
| `stats` | `{ totalSent, totalRead }` counters (incremented on read in the MongoDB provider) |
| `expiresAt` | Number, optional |

> There is **no scheduler/cron** that fires `notification_tasks` - the model is only read/written by `notification.mongodb.service.ts`, the admin API and `server/utils/seed.database.ts`. Tasks are broadcast records + statistics, not scheduled jobs.

### 1.3 Push subscriptions (embedded in the user document)

`server/models/Schemas.ts:104-113`, stored as `users.pushSubscriptions` (`server/models/User.ts:49`):

```js
{
  endpoint: String,          // standard Web Push endpoint
  keys: { p256dh, auth },    // Web Push encryption keys
  fcmToken: String,          // Firebase Cloud Messaging token
  deviceType: String,        // 'mobile' | 'desktop' | 'tablet'
  createdAt: Number
} // _id: false
```

`userService.addPushSubscription()` (`user.service.ts:311-331`) de-duplicates first (by `fcmToken`, else by `endpoint`) then `$push`es; `removePushSubscription()` (`:333-348`) `$pull`s by either identifier.

### 1.4 Firestore mirror (provider = `firebase`)

`notification.firebase.service.ts` writes the same concepts to Firestore collections `notifications` and `notification_tasks` (`saveNotification`:111, `saveTask`:131). Firestore `Timestamp`s are converted back to epoch ms by `transformTimestamps()` before reaching the client.

<a id="flags"></a>
## 2. Feature flags, provider selection & env

Defaults live in `server/services/config.service.ts:69-83` and are overridable at runtime through **System Config → provider / notifications** (admin UI) or by setting the env vars below (read once into the default values, `configService.get()` prefers DB values):

| Config key | Env var | Default in code | Effect |
|---|---|---|---|
| `notification_enabled` | - | `true` | master switch - `createAndSend`/`broadcast` return immediately when `false` |
| `notification_push_enabled` | - | `true` | send push |
| `notification_db_enabled` | - | `true` | store the inbox row |
| `notification_provider` | - | `'firebase'` | `'firebase'` \| `'mongodb'` |
| `notification_mongo_uri` | `MONGODB_NOTIFICATION_URI` | `''` | **required** for the mongodb provider (see below) |
| `notification_mongodb_name` | `MONGODB_NAME` | `'nuxt4-cms'` | db name / log identifier |
| `vapid_public_key` | `VAPID_PUBLIC_KEY` | built-in sample key | Web Push public key (marked `isPublic: true` → sent to the browser) |
| `vapid_private_key` | `VAPID_PRIVATE_KEY` | built-in sample key | server-only |
| `vapid_subject` | `VAPID_SUBJECT` | `mailto:minhtuan200990@gmail.com` | VAPID contact |
| `firebase_project_id` | `FIREBASE_PROJECT_ID` | `'nuxt4-cms'` | Admin SDK |
| `firebase_client_email` | `FIREBASE_CLIENT_EMAIL` | sample service-account email | Admin SDK |
| `firebase_private_key` | `FIREBASE_PRIVATE_KEY` | sample key | Admin SDK (`\n` is unescaped in code) |
| `firebase_api_key`, `firebase_auth_domain`, `firebase_messaging_sender_id`, `firebase_app_id`, `firebase_storage_bucket`, `firebase_measurement_id` | `FIREBASE_*` | sample values | client SDK config (all `isPublic: true`) |

Notes verified in code:

- The VAPID/Firebase keys in `nuxt.config.ts:29-31` (`runtimeConfig`) are **commented out** - everything goes through `configService`, not Nuxt runtime config.
- Public values are exposed by `GET /api/v1/public/system/config` (`server/api/v1/public/system/config.get.ts` returns only `configService.getDefaults().public` keys) and loaded in `app/app.vue:8,14`. That is how the browser obtains `vapid_public_key` and the Firebase client config.
- **MongoDB provider needs `MONGODB_NOTIFICATION_URI`**: `notification.mongodb.service.ts:16-17` returns `null` models when the URI is empty, so reads return empty lists and writes are silently skipped (no error).
- Generate VAPID keys with `pnpm run web-push:generate-vapid-keys` or `pnpm run scripts:generate-vapid-keys` (`package.json:37-38`, script at `scripts/generate-vapid-keys.js`). `.env.example:48-51` documents the same keys.

<a id="user-api"></a>
## 3. User API - /api/v1/notify (6 handlers)

All six handlers are under `server/api/v1/notify/`. The auth middleware only registers the path as "known" and lets the request through without a token (`server/middleware/1.auth.ts:12,15`); each handler then checks `event.context.user` itself and throws **401 `error.unauthorized`** when absent (see [API_REFERENCE.md](API_REFERENCE.md) §8).

| Method & path | Handler | Purpose / payload |
|---|---|---|
| `GET /api/v1/notify` | `index.get.ts` | List mine. Query: `limit` (default 20), `cursor`, `unreadOnly=true`, `type`, `priority`, `q` (search). Returns `{ success, data, nextCursor, unreadCount }` (MongoDB provider - `getPaginationList` has no `total`; the Firestore provider additionally returns `total`) |
| `PATCH /api/v1/notify/[id]/read` | `[id]/read.patch.ts` | Mark one as read (ownership enforced: `markAsRead(id, userId)`), 404 if not found/not owned |
| `POST /api/v1/notify/read-all` | `read-all.post.ts` | Mark all mine as read → `{ success, message, count }` |
| `DELETE /api/v1/notify` | `index.delete.ts` | Body `{ ids: string[] }` (non-empty) → `{ success, message, deletedCount }` |
| `POST /api/v1/notify/subscribe` | `subscribe.post.ts` | Body: Web Push subscription (`endpoint`, `keys`) **or** `{ fcmToken }`, optional `deviceType`; nested `subscription` object accepted |
| `POST /api/v1/notify/unsubscribe` | `unsubscribe.post.ts` | Body `{ endpoint }` or `{ fcmToken }` → `{ success, removed }` |

Client consumers: `app/composables/core/useNotify.ts` (`GET /api/v1/notify`:80, read:146, read-all:172, delete:197, page size `limit = 15`:44) and `app/composables/core/useWebPush.ts` (subscribe:173, unsubscribe:218).

Extra endpoint outside this folder: `POST /api/auth/profile/fcm-token` (`server/api/auth/profile/fcm-token.post.ts`) - see [Known gaps](#gaps).

<a id="admin-api"></a>
## 4. Admin API - /api/v1/admin/notifications (6 handlers)

| Method & path | Purpose |
|---|---|
| `GET /api/v1/admin/notifications` | List tasks (cursor pagination, filters) |
| `GET /api/v1/admin/notifications/stats` | Totals / read rate |
| `GET /api/v1/admin/notifications/[id]` | Task detail + recipients (accepts task id **or** `correlationId`) |
| `POST /api/v1/admin/notifications` | Create / broadcast |
| `DELETE /api/v1/admin/notifications` | Bulk delete by ids |
| `DELETE /api/v1/admin/notifications/[id]` | Delete one task (also removes its notification rows) |

`POST` body (`admin/notifications/index.post.ts:17-35`): `title` + `message` required; `actionUrl`, `type` (default `system`), `priority` (default `normal`), `recipientType` (`all` \| `role` \| `users`, defaults to `users` when `userIds` is present, else `all`), `roles`, `userIds`, `excludeUserIds`, `correlationId`, `data`, `expiresAt`.

> The file header comment says `/notifications/broadcast`, but the file is `index.post.ts`, so the real route is `POST /api/v1/admin/notifications` (matches [API_REFERENCE.md](API_REFERENCE.md) §2.30).

<a id="send-pipeline"></a>
## 5. Send pipeline

`server/services/notification.service.ts`:

1. **`createAndSend(dto)`** (:27-152)
   - bail out unless `notification_enabled` and (`notification_push_enabled` or `notification_db_enabled`)
   - resolve a sender snapshot: explicit `dto.sender` → `dto.senderId` lookup → root user (`isRoot: true`) as "System"
   - **DB write** (`notification_db_enabled`): provider `firebase` → `saveTask` (if no `taskId`) + `saveNotification` in Firestore; provider `mongodb` → `NotificationTask.create` + `Notification.create`
   - **Push** (`notification_push_enabled`): `pushService.sendWebPushToUser(recipientId, { title, body: message, url: actionUrl, data: { notificationId, type, ...data }, requireInteraction: priority === 'high' })`
   - errors are caught and logged (`❌ Notification Engine Error`), returning `null` - a notification failure never fails the business transaction
2. **Fan-out helpers**: `sendToMultipleUsers` (`Promise.allSettled`), `sendToCustomer`, `sendToAdmins` (roles `ADMIN`, `SUPERADMIN`, `ACCOUNTANT`, `MANAGER` + `isRoot`, active/non-deleted users only, :180-200)
3. **`broadcast(dto)`** (:205-297): expands `recipientType` `all`/`role`/`users` → target user ids (minus `excludeUserIds`), writes one shared task, then loops `createAndSend` per user
4. **Admin reads** go through `getProvider()` → `firebase` or `mongodb` service (`getTasks`, `getTaskDetails`, `delete`, `getStats`)
5. **User reads** go through `server/services/inbox.service.ts`, which dispatches on `notification_provider` (`getUserNotifications`, `markAsRead`, `markAllAsRead`, `deleteUserNotifications`)

MongoDB provider caveat: with filters (`type`/`priority`/`search`) it first resolves matching `notification_tasks`, then `notification.mongodb.service.ts:86-129` queries `notifications` with `taskId $in [...]`, populating `taskId` - which is why `useNotify.fetchNotify` merges `item.taskId.title/message/type/priority/actionUrl` when `taskId` arrives populated (`useNotify.ts:88-104`).

<a id="web-push"></a>
## 6. Push delivery (VAPID Web Push)

`server/services/push.service.ts`:

- `configureWebPush()` (:14-38): reads `notification_enabled`, `vapid_public_key`, `vapid_private_key`, `vapid_subject` from `configService`; calls `webpush.setVapidDetails(subject || 'mailto:admin@example.com', publicKey, privateKey)`. Missing keys log `⚠️ VAPID keys not configured in System Config. Web Push notifications will not work.` and disable delivery for that call.
- `sendWebPushToUser(userId, options)` (:44-125):
  - loads `users.pushSubscriptions`; returns silently when empty
  - payload: `{ title, body, icon: options.icon || '/pwa-192x192.png', badge: options.badge || '/favicon.ico', image, url: options.url || '/', data, requireInteraction, silent, timestamp }`
  - request options: `TTL: 24h`, `urgency: 'high'` when `requireInteraction` else `'normal'`
  - per subscription: `fcmToken` **and** provider `firebase` → `firebaseNotificationService.sendPush`; otherwise (standard `endpoint` + `keys.p256dh`) → `webpush.sendNotification`
  - stale subscriptions are auto-removed on HTTP `410`/`404` or FCM `messaging/registration-token-not-registered` via `userService.removePushSubscription` (:104-107)
  - results aggregated with `Promise.allSettled`, summary logged `📤 Web Push sent to <userId>: N successful, M failed`

The transport workbox layer that *displays* the push is documented in [PWA.md](PWA.md) (`public/push-sw.js`).

<a id="firebase"></a>
## 7. Firebase path (Firestore + FCM)

`server/services/notification.firebase.service.ts` (only `firebase-admin` usage in `server/` besides `config.service.ts` defaults):

- `init()` (:43-87): `initializeApp({ credential: cert({ projectId, clientEmail, privateKey }) }, 'notification_app')`, cached on `globalThis.__firebaseApp`. Requires `firebase_project_id` + `firebase_client_email` + `firebase_private_key`; the key is unescaped (`\n` → newline) and validated for `-----BEGIN PRIVATE KEY-----`. Missing credentials log `⚠️ Firebase credentials missing` and return `null` (all operations then no-op).
- Storage: Firestore `'(default)'` database; collections `notifications`, `notification_tasks`.
- Delivery: `sendPush(token, payload)` (:240-264) → `messaging.send({ token, notification: { title, body }, data, webpush: { fcmOptions: { link: payload.url } } })`. Auth errors (`16 UNAUTHENTICATED`) are swallowed; other errors re-throw so `push.service` can clean up the token.
- Reads: `getUserNotifications`, `markAsRead`, `markAllAsRead`, `deleteNotifications` (chunked `in` queries of 30 to respect Firestore limits), `getTasks`, `getTaskDetails`, `bulkDelete`, `getStats`.
- Known Firestore limitations stated in the code: no regex search/type+priority filtering for tasks (skipped to avoid index requirements, :156-158), `nextCursor` always `null` (no cursor pagination), and `total` in `getUserNotifications` is the size of the fetched page (`:296`).

<a id="client"></a>
## 8. Client side (subscribe / permission flow)

`app/composables/core/useWebPush.ts` (used by `PushSettings.vue` and initialized in `app/app.vue:10`):

1. `checkSupport()` - requires `navigator.serviceWorker`, `window.PushManager`, `window.Notification`; stores `Notification.permission`.
2. `requestPermission()` - `Notification.requestPermission()`; on `denied` sets an error using `notification.browser_not_supported_desc`.
3. `registerDevice(deviceType)` (:85-198):
   - waits for `navigator.serviceWorker.ready` (the workbox SW registered by `@vite-pwa/nuxt`)
   - provider `firebase` (from public config `notification_provider`): dynamic `import('firebase/app')` + `import('firebase/messaging')`, builds `firebaseConfig` from public system config, posts `{ type: 'SET_FIREBASE_CONFIG', config }` to the active SW (so `push-sw.js` can initialize Firebase), then `getToken(messaging, { serviceWorkerRegistration, vapidKey: vapid_public_key })` → stores `{ fcmToken }`
   - provider `mongodb`: `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: <urlBase64ToUint8Array(vapid_public_key)> })` → stores `{ subscription: subscription.toJSON() }`
   - `POST /api/v1/notify/subscribe` with `{ ...subscriptionData, deviceType }`
4. `unregisterDevice()` - `subscription.unsubscribe()` then `POST /api/v1/notify/unsubscribe` with `{ endpoint }`.
5. `checkSubscription()` - `pushManager.getSubscription()` on mount.
6. `showTestNotification()` - local `registration.showNotification('Nuxt4 CMS Test', ...)`; the "Send Test" button in `PushSettings.vue` is commented out (`:118-121`).

Browser permission flow in the UI: **Profile page → Push Notifications card** (`app/pages/profile/index.vue:103` renders `components/notification/PushSettings.vue`) - a `USwitch` toggles subscribe/unsubscribe, shows detected `deviceType` and status badge (`Subscribed` / `Not Subscribed` / `Permission Denied` / `Not Supported`).

Subscription state is only reachable for a logged-in user: all `/api/v1/notify/*` handlers require `event.context.user`.

<a id="ui"></a>
## 9. UI pages

| Page | File | Audience | Backend |
|---|---|---|---|
| `/notify` | `app/pages/notify/index.vue` | **User** inbox | `/api/v1/notify` via `useNotify` |
| `/notifications` | `app/pages/notifications/index.vue` | **Admin** broadcast console | `/api/v1/admin/notifications` via `useAdminNotification` |

- **`/notify`** - sticky header (`notification.title` / `notification.description`), All/Unread tabs, search (debounced 500 ms), type + priority filter popover, mark-as-read / mark-all-read, bulk delete with confirm modal, cursor "load more", relative timestamps via `date-fns` (`vi`/`enUS` locales), click → mark read + navigate to `actionUrl` (external URLs handled with `navigateTo(..., { external })`).
- **`/notifications`** (admin) - list/grid toggle, filters, broadcast modal (`components/notification/FormBase.vue`), task detail slideover listing recipients with read/unread badges, per-task sent/read stats, bulk delete. Title i18n keys: `notification.title_admin` / `notification.description_admin`.
- **Bell widgets**: `components/notification/NotifySlideover.vue` is mounted in `layouts/default.vue:218`, `layouts/customer.vue:92` and `layouts/supplier.vue:87`; it shows a `UChip` unread count, mark-all-read and refresh actions.
- `components/notification/NotifyPopover.vue` and `components/notification/UserListSelection.vue` also exist; no reference to `NotifyPopover` was found outside its own file (see [Known gaps](#gaps)).

<a id="triggers"></a>
## 10. Verified notification triggers

| Caller | Type | Target |
|---|---|---|
| `commerce.service.ts:257` Order Cancelled (`priority: high`) | `order` | customer |
| `commerce.service.ts:305,386,501,645` Confirmed / Shipped / Completed / POS purchase | `order` | customer |
| `payment.service.ts:66` Payment Failed (`priority: high`) | `payment` | customer |
| `inventory.service.ts:73` Low Stock Alert (`priority: high`), `:162` Inventory Transaction | `inventory` | admins |
| `purchaseOrder.service.ts:139` PO Placed, `:706` Goods Received | `purchase_order` | admins |
| `transaction.service.ts:77,87` transaction events | - | admins / partner |
| `admin/system/routes/[id]/index.put.ts:46` route update | - | admins |
| `admin/notifications/index.post.ts:22` manual broadcast | any | all / role / users |
| `seed.database.ts:1405` seeded broadcast (dev/seed only) | - | broadcast |

<a id="i18n"></a>
## 11. i18n keys

Namespace `notification.*` in `i18n/locales/en.json:2354-2401` (mirrored in `vi.json`), including:

- General: `title`, `description`, `mark_as_read`, `mark_all_read`, `no_notifications`, `view_all`, `recipients`
- Types: `system`, `website`, `order`, `purchase_order`, `user`, `promotion`, `inventory`, `security`
- Priorities: `low`, `normal`, `high`
- Broadcast: `broadcast`, `broadcast_title`, `broadcast_success`, `all_users`, `specific_role`, `specific_users`, `user_ids`, `exclude_user_ids`
- Admin: `title_admin`, `description_admin`, `details`, `details_users`, `read_count`
- Push: `push_settings_title`, `push_settings_desc`, `subscribed`, `not_subscribed`, `permission_denied`, `enable_push_label`, `enable_push_hint`, `device_info`, `device_type`, `status`, `send_test`, `browser_not_supported`, `browser_not_supported_desc`

Icons/colors per type and priority are hard-coded in `useNotify.ts:13-36` (`getNotifyIcon`, `getNotifyColor`).

<a id="gaps"></a>
## 12. Known gaps (verified, not assumptions)

- **`POST /api/auth/profile/fcm-token` is broken**: the handler calls `userService.addFcmToken(...)` (`fcm-token.post.ts:10`) but no `addFcmToken` method exists anywhere in `server/services/user.service.ts`. Use `POST /api/v1/notify/subscribe` with `{ fcmToken }` instead.
- **`notification_mongo_uri` default is empty** - selecting the `mongodb` provider without `MONGODB_NOTIFICATION_URI` yields an empty inbox with no error.
- **No scheduler** for `notification_tasks` (see §1.2).
- **Firestore provider has no cursor pagination, no task search/type filter**, and reports page size as `total`.
- **Sample secrets are compiled into defaults** for VAPID and Firebase (`config.service.ts:66-83`); production deployments must override them - see [DEPLOYMENT.md](DEPLOYMENT.md) and [ENVIRONMENT.md](ENVIRONMENT.md).
- `NotifyPopover.vue` appears unreferenced; the layouts use `NotifySlideover.vue`.

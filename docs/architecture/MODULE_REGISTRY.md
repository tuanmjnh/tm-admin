# MODULE_REGISTRY — Tenant-Scoped Module Enablement (`tm-admin`)

> Authoritative specification for the Phase A2 Module Registry (`A2-T4`–`A2-T7`, `D4 = B`, `ADR-010`).
> Scope: `lib/moduleRegistry.ts`, `server/models/ModuleSetting.ts`, `server/modules/registry.ts`, `server/auth/guard.ts`, `app/api/settings/modules/route.ts`, `components/admin/views/ModuleRegistryPanel.tsx`, `components/admin/views/SettingsView.tsx`, `components/admin/AdminWorkspace.tsx`.
> Related: [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) (`D4`), [`../audit/ARCHITECTURE_DECISIONS.md`](../audit/ARCHITECTURE_DECISIONS.md) (`ADR-010`), [`AUTH_AND_RBAC.md`](./AUTH_AND_RBAC.md), [`MODULE_SPECS.md`](./MODULE_SPECS.md).

---

## 1. Decision & Scope (`D4 = B`)

Module enablement is **tenant-scoped from day one** (`tenantCode`, normalized to lowercase ASCII, default `'default'`).

- **Tenant resolution**: resolved on the server from `resolveTenantCode(explicitTenantCode)` in `server/modules/registry.ts`, reading `process.env.TM_TENANT_CODE` (or falling back to `'default'`).
- **Additive, migration-free storage**: missing rows default to `defaultEnabled: true` so existing deployments (`sen-tuan` or fresh databases) keep every module enabled without requiring a seed or migration script.
- **Lock-out protection**: core control-plane modules are permanently locked ON and cannot be disabled through the API or UI.

---

## 2. Canonical Module Catalog (`lib/moduleRegistry.ts`)

14 workspace modules organized into 6 functional groups:

| Module Key | Group | Locked | Workspace Tabs | API Permission Modules |
|---|---|---|---|---|
| `dashboard` | `core` | **Yes** | `dashboard`, `notifications` | `dashboard` |
| `settings` | `core` | **Yes** | `company-config`, `roles`, `languages`, `ai-providers`, `infra-providers` | `settings`, `workspace_settings` |
| `pos` | `commerce` | No | `pos` | `pos` |
| `orders` | `commerce` | No | `orders`, `quotations`, `reports` | `orders` |
| `shipping` | `commerce` | No | `shipping` | `shipping` |
| `promotions` | `commerce` | No | `promotions` | `promotions` |
| `products` | `supply` | No | `products` | `products` |
| `inventory` | `supply` | No | `inventory` | `inventory` |
| `purchasing` | `supply` | No | `purchasing` | `purchasing` |
| `finance` | `finance` | No | `finance` | `finance` |
| `content` | `content` | No | `content`, `pages`, `categories`, `menus`, `redirects`, `media` | `content` |
| `customers` | `people` | No | `customers`, `inquiries` | `customers` |
| `staff` | `people` | No | `staff` | `staff` |
| `audit` | `people` | No | `audit` | `audit` |

### Locked Core Modules

`LOCKED_MODULE_KEYS = new Set(['dashboard', 'settings', 'workspace_settings'])`.

Any `PATCH /api/settings/modules` request attempting to set `enabled: false` on a locked module is rejected with HTTP `400 Bad Request` (`LOCKED_MODULE`). The server-side read path also forces locked modules to `true` even if a raw database document were manually edited to `enabled: false`.

---

## 3. Data Model (`server/models/ModuleSetting.ts`)

Collection: `module_settings` (Mongoose model #33, `getModuleSettingModel(conn)`).

| Field | Type | Constraints | Notes |
|---|---|---|---|
| `tenantCode` | `String` | required, trim, lowercase, default `'default'`, max 48 | Tenant isolation key (`D4 = B`) |
| `moduleKey` | `String` | required, trim, lowercase, max 48 | One of the 14 canonical keys in `MODULE_REGISTRY_CATALOG` |
| `enabled` | `Boolean` | required, default `true` | Active flag for `(tenantCode, moduleKey)` |
| `updatedBy` | `String` | default `''`, trim, max 160 | Actor identifier (`email` or `name`) |
| `createdAt` / `updatedAt` | `Date` | Mongoose `timestamps: true` | Audit timestamps |

### Indexes

1. `{ tenantCode: 1, moduleKey: 1 }` — **unique compound index** (one toggle row per module per tenant).
2. `{ tenantCode: 1, enabled: 1 }` — secondary index for tenant enablement scans.

---

## 4. Server Resolution, Caching & Enforcement

### 4.1 Read Path & Cache (`server/modules/registry.ts`)

- In-memory TTL cache keyed by `tenantCode` (`MODULE_CACHE_TTL_MS = 15_000`, aligned with `RBAC_CACHE_TTL_MS`).
- `getTenantModuleMap(tenantCode?)` returns `Record<RegistryModuleKey, boolean>` merged over `buildDefaultEnabledModuleMap()`, forcing every `LOCKED_MODULE_KEYS` entry to `true`.
- `isModuleEnabledForTenant(moduleName, tenantCode?)` maps `workspace_settings → settings`, immediately returns `true` for locked modules or unknown non-registry module names, and checks the cached tenant map otherwise.
- Cache invalidation: `invalidateModuleRegistryCache(tenantCode?)` runs immediately after every `PATCH /api/settings/modules` write (both toggle and reset-to-defaults) and is also wired into `invalidateWorkspaceAuthCache()` in `server/auth/guard.ts`.

### 4.2 Guard Enforcement (`server/auth/guard.ts`)

Hiding a tab in the sidebar is **never** a security boundary (`MASTER.md` §5.5). Server-side enforcement runs inside **both** `requirePermission` and `requireWorkspacePermission`:

1. Reject cross-origin cookie mutations (`403`).
2. Authenticate and check persistent `jti` revocation (`401`).
3. **Evaluate `await isModuleEnabledForTenant(moduleName)`**:
   - If `false`, return **HTTP `403 Forbidden`** with JSON payload:
     ```json
     {
       "error": "Module \"<moduleName>\" is currently disabled by administrator",
       "code": "MODULE_DISABLED",
       "module": "<moduleName>"
     }
     ```
4. Evaluate RBAC permission matrix (`canUserPerform`, `403` on missing action).

Because every workspace business API route calls `requireWorkspacePermission` or `requirePermission`, disabling a module immediately blocks API reads and writes for that module across all roles (including `root` and `admin`) until re-enabled via `Settings → Modules`.

---

## 5. API Contract (`app/api/settings/modules/route.ts`)

`export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`.

### `GET /api/settings/modules`

- **Auth**: `requireAuthenticatedUser(req, requestId)` + non-portal workspace role check (`root`, `admin`, `staff`; `customer`/`supplier` receive `403`).
- **Response (`200`)**:
  ```json
  {
    "connected": true,
    "tenantCode": "default",
    "modules": [
      {
        "key": "pos",
        "tenantCode": "default",
        "enabled": true,
        "locked": false,
        "group": "commerce",
        "tabs": ["pos"],
        "updatedBy": "admin@example.com",
        "updatedAt": "2026-12-06T09:00:00.000Z"
      }
    ],
    "enabledMap": {
      "dashboard": true,
      "settings": true,
      "pos": true
    }
  }
  ```

### `PATCH /api/settings/modules`

- **Auth**: `requireAdminUser(req, requestId)` (`root` or `admin` only — `staff` with `settings` permission receives `403`; enforces `F-09`).
- **Rate limit**: `settings:modules:patch` (`30 / min / IP`).
- **Accepted payloads** (Zod validated):
  1. Single toggle: `{ "moduleKey": "pos", "enabled": false }`
  2. Batch update: `{ "updates": [{ "moduleKey": "pos", "enabled": false }, { "moduleKey": "shipping", "enabled": true }] }`
  3. Reset all to defaults: `{ "action": "reset" }`
- **Error responses**:
  - `400` (`LOCKED_MODULE`) if attempting to disable `dashboard`, `settings`, or `workspace_settings`.
  - `400` on unknown `moduleKey` or invalid JSON/schema.
  - `401` / `403` on unauthenticated or non-admin requests.
  - `429` when rate limit is exceeded.
  - `503` if MongoDB is unavailable.
- **Audit trail**: writes an `AuditLog` document (`module: 'system'`, `action: 'modules.update'` or `'modules.reset'`) on every mutation.

---

## 6. Admin UI & Navigation Synchronization

- **Control Panel**: `components/admin/views/ModuleRegistryPanel.tsx`, mounted inside `SettingsView` under the `Modules` sub-tab (visible to `root` and `admin` only).
  - Single-elevation SaaS `BentoCard` with grouped rows, search input, group filter, active/total counter in `JetBrains Mono` (`tabular-nums`), shadcn/ui `Switch` per toggleable module, lock indicator on core modules, and `ConfirmModal` before resetting all modules to defaults.
  - Full `vi`/`en` i18n coverage in `lib/i18n/messages.ts`.
- **Workspace Sync (`components/admin/AdminWorkspace.tsx`)**:
  - Hydrates `enabledModulesMap` from `GET /api/settings/modules` on initial load and whenever `ModuleRegistryPanel` triggers `onModulesChanged`.
  - Filters `rawNavGroups` through `isTabEnabledByModuleMap(item.tab, enabledModulesMap)`, automatically hiding disabled tabs from the full sidebar, collapsed rail flyouts, mobile drawer, and `⌘K` Command Palette.
  - Skips tab API fetches when directly navigating to a disabled tab URL and renders a clean disabled-module state with a quick return button to the dashboard.

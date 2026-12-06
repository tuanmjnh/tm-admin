# Module Specifications — Admin Workspace, Portals and Static Pages

> Scope: what each screen of `tm-admin` is, which route it lives on, which view file renders it, which permission gates it, and which API endpoints it calls.
> Basis: source reading on 2026-12-06 (`tm-admin` @ `b9c3f7c`): `components/admin/AdminWorkspace.tsx`, the 27 files in `components/admin/views/`, `lib/adminRoutes.ts`, `lib/adminRbac.ts`, and the `app/api/**/route.ts` guard calls. **No app was started, no HTTP request was made, no database was read** — every statement is `Verified` against source unless labelled otherwise.
> Related: [`AUTH_AND_RBAC.md`](./AUTH_AND_RBAC.md) (guards, roles), [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md) (route inventory), [`../ENVIRONMENT.md`](../ENVIRONMENT.md).

## 1. How a module is wired

1. **Route** — one of 25 section slugs from `ADMIN_TAB_TO_PATH` in `lib/adminRoutes.ts` (`/orders`, `/finance`, …) plus `/` for the dashboard. `app/(admin)/[section]/page.tsx` validates the slug with `getTabFromSlug()` and calls `notFound()` for anything else; `dynamicParams = false` and `generateStaticParams()` restrict it to the known slugs. `/dashboard`, `/content` and `/company-config` redirect to their canonical paths.
2. **Shell** — the route-group layout renders `AdminWorkspace`, which owns `activeTab` (derived from the pathname), the entity arrays (`orders`, `products`, `customers`, …), the auth state and the toast bus. Each module is rendered with `{activeTab === '<tab>' && <View … />}`, so only one module is mounted at a time and its local UI state is lost when you switch tabs.
3. **Lazy loading** — every routed view is a `next/dynamic` import with `loading: loadingView`; `loadingView` renders `<ViewLoadingSkeleton />`. The chunk for a tab is fetched on first activation.
4. **Data** — list data is passed down as props (`orders`, `setOrders`, `dbConnected`, `showToast`, …). Mutations, lookups of secondary collections and self-contained modules call `apiFetch()` from inside the view. `AdminWorkspace` pre-fetches `TAB_ENDPOINTS[tab]` when a tab opens and hydrates `CORE_ENDPOINTS` (`/api/settings`, `/api/notifications`) at boot.
5. **Offline / unconfigured database** — when `dbConnected` is `false`, the mutation helpers fall back to the local React state so the UI stays usable; the data is then sample state, not persisted.
6. **Authorisation** — the tab is filtered in the sidebar by `canAccessAdminTab()` (`TAB_REQUIRED_CAPABILITY`) and the API independently enforces `requireWorkspacePermission(module, action)`. The two are **not** always the same pair — see §6.

## 2. Pages (9 `page.tsx` files)

| # | Route | File | Type | Behaviour |
|---|---|---|---|---|
| 1 | `/` | `app/(admin)/page.tsx` | Server component | Renders nothing; redirects `?tab=<nav tab>` to the canonical section path and otherwise leaves the dashboard to the shell. |
| 2 | `/<section>` | `app/(admin)/[section]/page.tsx` | Server component | Validates the slug against `ADMIN_TAB_TO_PATH` (26 entries minus `/`), follows `PATH_ALIAS_REDIRECTS`, `notFound()` on an unknown slug. `dynamicParams = false`. |
| 3 | `/login` | `app/login/page.tsx` | Client shell | `metadata` (vi) + `<LoginView />`. The only public workspace entry point. |
| 4 | `/portal` | `app/portal/page.tsx` | Client shell | `<CustomerPortal />`, authenticated customer self-service (`/api/v1/portal/my-*`). |
| 5 | `/supplier` | `app/supplier/page.tsx` | Client shell | `<SupplierPortal />`, supplier purchase-order tracking. |
| 6 | `/privacy` | `app/privacy/page.tsx` | Server component | `force-dynamic`; `loadLegalDocument('privacy-policy')` → `<LegalDocumentView />`; title uses tenant brand. |
| 7 | `/privacy-policy` | `app/privacy-policy/page.tsx` | Re-export | Re-exports 6 (`default`, `generateMetadata`). |
| 8 | `/terms` | `app/terms/page.tsx` | Server component | Same pattern for `terms-of-service`. |
| 9 | `/terms-of-service` | `app/terms-of-service/page.tsx` | Re-export | Re-exports 8. |

The two legal documents are read from the repository at request time (`force-dynamic`); they do not query MongoDB.

## 3. Admin workspace modules

30 files exist in `components/admin/views/`: **26 tab views** (now including dynamically loaded `DashboardView.tsx` and `LanguagesView.tsx`, plus `ModuleRegistryPanel.tsx`), **1 child panel** (`AccountsPanel`, rendered inside `RolesView`) and **2 panels that nothing imports** (`SeedStudioPanel`, `SystemMaintenancePanel`).

`Capability` is the sidebar gate from `TAB_REQUIRED_CAPABILITY`; `API` is the module/action pair the route handler enforces.

### 3.1 Business group

| Module | Path | View | Capability | API (module.action) |
|---|---|---|---|---|
| Dashboard | `/` | `DashboardView.tsx` | — (any signed-in user) | `orders.view` (`/api/analytics/dashboard`) |
| POS | `/pos` | `PosView.tsx` | `pos.view` | `orders.create`, `finance.create`, `promotions.edit` |
| Orders | `/orders` | `OrdersView.tsx` | `orders.view` | `orders.view/create/edit` |
| Shipping | `/shipping` | `ShippingView.tsx` | `shipping.view` | `shipping.view/create/edit/delete` |
| Quotations | `/quotations` | `QuotationsView.tsx` | `orders.view` | `orders.view/create/edit/delete` |
| Products | `/products` | `ProductsView.tsx` | `products.view` | `products.view/create/edit/delete` |
| Inventory | `/inventory` | `InventoryView.tsx` | `inventory.view` | `inventory.view/create/edit/delete` |
| Customers | `/customers` | `CustomersView.tsx` | `customers.view` | `customers.*`, `customer-segments` → `customers.*` |
| Inquiries | `/inquiries` | `InquiriesView.tsx` | `customers.view` | `customers.view/create/edit/delete` |
| Promotions | `/promotions` | `PromotionsView.tsx` | `promotions.view` | `promotions.*` |
| Purchasing | `/purchasing` | `PurchasingView.tsx` | `purchasing.view` | `purchasing.*`, `suppliers` → `purchasing.*` |
| Finance | `/finance` | `FinanceView.tsx` | `finance.view` | `finance.view/create/edit/delete` |
| Staff | `/staff` | `StaffView.tsx` | `staff.view` | `staff.*`, `hr/attendances`, `hr/payrolls` → `staff.*` |
| Reports | `/reports` | `ReportsView.tsx` | `orders.view` | none — computed from props |

**Dashboard.** `dashAnalytics` starts `null` and is filled from `GET /api/analytics/dashboard` (guarded with `orders.view`) whenever the tab becomes active and the user is signed in. Also renders recent content and audit entries held by the shell. Export actions are client-side CSV/JSON.

**POS.** Cash-counter screen. Receives `products`, `categories`, `customers`, `promotions` and the company header from the shell; creates orders with `POST /api/orders` (`orders.create`) and finance rows with `POST /api/finance` (`finance.create`); redeeming a voucher bumps `usedCount` with `PATCH /api/promotions/{id}` (`promotions.edit`). Stock is decremented locally after a successful sale.

**Orders.** Server-paginated list (`GET /api/orders`), create (`POST`), status/payment transitions (`PATCH /api/orders/{id}`, 409 when the order was cancelled concurrently), bulk status/payment (`POST /api/orders/bulk`, `orders.edit`). Cancelling restores stock locally when `dbConnected` is false. No hard delete is exposed. Search, status filter, list/card toggle, CSV/JSON export, printable invoice.

**Shipping.** Self-contained: `GET /api/shipping/carriers`, `GET/POST /api/shipping/shipments`, `POST /api/shipping/calculate`, `DELETE` on carriers and shipments (`shipping.delete`, therefore root-only). Shows a 503-style empty state when no carrier is configured.

**Quotations.** `GET/POST /api/quotations`, `PATCH`/`DELETE /api/quotations/{id}`, and conversion to an order via `POST /api/quotations/{id}/convert` (`orders.create`). All under the `orders` module even though the sidebar gate is also `orders.view`.

**Products.** `GET/POST /api/products`, `PATCH/DELETE /api/products/{id}`, bulk operations `POST /api/products/bulk` — that route enforces `products.edit` **and** an additional `requireRootUser` check for its destructive branch. Media picker resolves images through `/api/media/file/...`.

**Inventory.** Two tabs: warehouses (`GET/POST /api/warehouses`, `PATCH/DELETE /api/warehouses/{id}`) and the stock ledger (`GET /api/inventory/movements`, `POST /api/inventory/movements`, `GET /api/inventory/balances`). Recording a movement also writes an audit entry through the shell.

**Customers.** Customer CRUD (`/api/customers`) plus segments (`/api/customer-segments`), both mapped to the `customers` module. Order history is read from the props already loaded.

**Inquiries.** Wholesale/warranty inquiries (`/api/inquiries`, all under `customers.*`); assignment uses the staff list held by the shell.

**Promotions.** Voucher CRUD (`/api/promotions`), usage counters, and the discount configuration from `configForm`.

**Purchasing.** Purchase orders (`/api/purchasing`, plus `POST /api/purchasing/{id}/receive`) and suppliers (`/api/suppliers`) — both under `purchasing.*`. Receiving updates product stock locally and in the API.

**Finance.** Transactions (`/api/finance` CRUD), receivables (`GET /api/finance/debts`), payment posting (`POST /api/finance/payments`, `finance.create`). Marks the related order paid.

**Staff.** Staff CRUD (`/api/staff`), attendance (`/api/hr/attendances` GET/POST/DELETE) and payroll (`/api/hr/payrolls` GET/POST, `/api/hr/payrolls/{id}` PATCH/DELETE) — all under `staff.*`, so `delete` is root-only.

**Reports.** No network calls: revenue, margin, top products, staff and stock charts are derived in the browser from the arrays the shell already holds (`orders`, `products`, `financeTxs`, `customers`, `staff`, `stockMovements`, `configForm`). Consequence: the report reflects whatever the shell last loaded, not a server aggregate.

### 3.2 Content group

| Module | Path | View | Capability | API (module.action) |
|---|---|---|---|---|
| Content | `/posts` | `PostsView.tsx` | `content.view` | `content.*` |
| Pages | `/pages` | `PagesView.tsx` | `content.view` | `content.*` |
| Redirects | `/redirects` | `RedirectsView.tsx` | `content.view` | `content.*`, `GET /api/seo/audit` |
| Categories | `/categories` | `CategoriesView.tsx` | `content.view` | `content.*` |
| Menus | `/menus` | `MenusView.tsx` | `content.view` | `content.*` (menus + menu groups) |
| Media | `/media` | `MediaView.tsx` | `content.view` | `content.*`, `POST /api/media/sync` |

**Content.** Bilingual post editor (vi/en) with the configured rich-text editor; `GET/POST /api/posts`, `PATCH/DELETE /api/posts/{id}`. Receives `isLoadingList`, `onRefresh`, `createSignal` and `previewRequest` from the shell so the command palette can trigger a refresh, a new-post dialog or a preview without remounting the view.

**Pages.** Static pages with SEO fields; `GET/POST /api/pages`, `PATCH/DELETE /api/pages/{id}`; same editor configuration as Content.

**Redirects.** Redirect CRUD (`/api/redirects`) plus an SEO audit view (`GET /api/seo/audit`, `content.view`). The richest in-view loading state of the group.

**Categories.** Tree CRUD for product and post categories (`/api/categories`, `PATCH/DELETE /api/categories/{id}`); parent selection is validated client-side against the same tree.

**Menus.** Navigation items (`/api/menus` CRUD) and menu groups (`/api/menus/groups`, `/api/menus/groups/{id}`, `content.create/edit/delete`). Links can point at pages, posts or categories from the props.

**Media.** Asset library with a 300-item first load (`/api/media?limit=300`), upload/metadata (`POST /api/media`, `PATCH/DELETE /api/media/{id}`) and remote sync (`POST /api/media/sync`). `onOpenProviders` switches to the `infra-providers` tab for storage configuration.

### 3.3 System group

| Module | Path | View | Capability | API (module.action) |
|---|---|---|---|---|
| Notifications | `/notifications` | `NotificationsView.tsx` | — (any signed-in user) | `orders.view/create/edit/delete`, public `push-config` |
| Audit | `/audit` | `AuditLogView.tsx` | `audit.view` | `audit.view` (read by the shell) |
| Roles & accounts | `/roles` | `RolesView.tsx` + `AccountsPanel.tsx` | `settings.view` | `staff.*` (roles), `settings.*` (accounts) |
| AI Providers | `/ai-providers` | `ProvidersView.tsx` (`group="ai"`) | `settings.view` | `settings.view/edit` |
| Storage & Integrations | `/infra-providers` | `ProvidersView.tsx` (`group="infra"`) | `settings.view` | `settings.view/edit` |
| Company config | `/settings` | `SettingsView.tsx` | `settings.view` | `workspace_settings.view` (GET), `settings.edit` (PUT) |
| Languages | `/languages` | `LanguagesView.tsx` | `settings.view` | `GET /api/languages` (public), `POST`/`PATCH` → `settings.edit` |

**Notifications.** Notification feed (`/api/notifications`, `PATCH/DELETE /api/notifications/{id}`) plus the public push-config probe (`/api/v1/public/push-config`) to show whether web push is configured. Note the data lives under the `orders` module while the tab itself is open to every signed-in workspace user — an invoice/order notification stream.

**Audit.** Read-only log passed in as `logs` from the shell (`auditLogs`); the view performs no fetch of its own. Server writes go through `POST /api/audit` (`audit.create`).

**Roles & accounts.** Two panels: roles (`GET/POST /api/roles`, `PATCH/DELETE /api/roles/{id}` → `staff.*`) and accounts (`GET/POST /api/accounts`, `PATCH/DELETE /api/accounts/{id}` → `settings.view/edit/delete`, so only root can delete an account). Account writes call `invalidateWorkspaceAuthCache()` so the 15-second RBAC cache is dropped immediately. The sidebar gate (`settings.view`) and the role API gate (`staff.view`) differ.

**Providers.** One component, two modes selected by `group`: `GET /api/providers?category=ai|infra`, model listing (`POST /api/providers/models`, `settings.edit`) and a connection test (`POST /api/providers/test`, `settings.view`). Secrets are written through the server; the view never receives plaintext keys.

**Company config.** Branding, legal identity, tax and invoice settings, held as `companyForm`/`configForm` in the shell; saving is the shell's `handleSaveSettings` → `PUT /api/settings` (`settings.edit`). "Manage languages" switches to the languages tab.

**Languages.** Dynamically loaded `LanguagesView.tsx`: reads `/api/languages` (public, used for i18n hydration), adds with `POST /api/languages`, toggles with `PATCH /api/languages/{code}` — both `settings.edit`. `PRESET_EXTRA_LANGUAGES` seeds the add dialog.

### 3.4 View files that no route renders

| File | Status | What it contains |
|---|---|---|
| `SeedStudioPanel.tsx` | **Not imported anywhere** (`Verified`: `grep` across `app/` and `components/`) | Demo-data seeding UI that calls `GET/POST /api/system/seed`, which is root-only. |
| `SystemMaintenancePanel.tsx` | **Not imported anywhere** | Migration/snapshot/readiness tooling calling `/api/system/maintenance`, `/api/system/migrate`, `/api/system/snapshot` (root-only), `/api/ready`, `/api/v1/openapi` and service endpoints. |

Consequence: seeding and maintenance are reachable **only through the API**, not through the admin UI. Both panels are dead files today; they are kept as reference and must not be described as shipped screens.

## 4. Loading, empty and error states

- **Chunk loading** — `ViewLoadingSkeleton` (from `components/tm-ui/ViewLoadingSkeleton.tsx`) while a dynamically imported view loads.
- **Empty lists** — every `GridList`-based view renders `EmptyState` with `t('emptyTitle')` / `t('emptyDesc')` when the filtered list is empty; a view may override `emptyTitle`, `emptyDescription` and `emptyAction`. `EmptyState` is also used directly by Categories, Customers, Inquiries, Notifications, Pages, Pos, Quotations, Reports, Roles, Shipping and Staff.
- **In-view busy flags** — Finance, Inventory, Media, Posts, Providers, Redirects, Shipping, Staff and AccountsPanel keep a local `loading`/`saving` flag; the pure list views (Orders, Products, Purchasing, Promotions, Menus, Audit) mutate optimistically and report failures only through the toast.
- **Errors** — surfaced as toasts (`showToast`) or as inline notices; no view has an error boundary of its own.
- **Database unconfigured** — `dbConnected === false` makes mutations update local state only; the shell shows the connection state in the sidebar/footer.

## 5. The shell's shared responsibilities

`AdminWorkspace.tsx` (≈3,000 lines) is the single owner of: auth (`useAuth`), permission matrix and tab filtering (`filterAdminNavGroups`), route↔tab sync, entity arrays, `dbConnected`, audit recording (`recordAudit`), command palette, quick-settings slideover, dashboard and languages markup, and the ~30 `dynamic()` imports. Any change to a module's data flow starts there, not in the view.

## 6. Known inconsistencies found while writing this

| # | Observation | Evidence | Status |
|---|---|---|---|
| 1 | Sidebar capability ≠ API module for Roles (`settings.view` vs `staff.*`) and Notifications (`null` vs `orders.*`) | `lib/adminRbac.ts`, `app/api/roles/route.ts`, `app/api/notifications/route.ts` | Documented |
| 2 | `GET /api/settings` checks `workspace_settings.view` while `PUT /api/settings` checks `settings.edit`; `/languages` mutations check `settings.edit` | `app/api/settings/route.ts`, `app/api/languages/route.ts` | Documented |
| 3 | Reports are computed in the browser from shell state, so they are only as fresh as the last list load | `ReportsView.tsx` (no `apiFetch`) | Documented |
| 4 | `SeedStudioPanel` and `SystemMaintenancePanel` are unreachable from the UI | no import site | Open |
| 5 | No automated test exercises any screen (`F-05`); `scripts/verify-core.mjs` only checks routes over HTTP and needs a running server | `package.json`, `scripts/verify-core.mjs` | Open |

## 7. Verification status

| Claim | Label |
|---|---|
| 27 view files, 9 `page.tsx`, 24 tab views, 2 unrouted panels | `Verified` (file listing + import grep) |
| Route slugs, alias redirects, `notFound` behaviour | `Verified` (`lib/adminRoutes.ts`, `[section]/page.tsx`) |
| Tab capability map | `Verified` (`lib/adminRbac.ts`) |
| API module/action per endpoint | `Verified` (guard calls in `app/api/**/route.ts`) |
| Which view calls which endpoint | `Verified` (`apiFetch` arguments in the views) |
| Empty/loading behaviour | `Verified` in source (`GridList.tsx`, `EmptyState.tsx`, `ViewLoadingSkeleton.tsx`) |
| Any screen actually renders or behaves as described | `Not tested` — the app was not started |

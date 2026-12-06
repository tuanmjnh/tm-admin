# 05 — Component & State Management Architecture

> **Source Reference (`nuxt4-cms`)**: `app/layouts/*`, `app/middleware/auth.global.ts`, `app/pages/**` (94 pages), `app/components/**` (193 components), `app/composables/**` (66 composables), `app/stores/*.ts` (23 Pinia stores).
>
> **Target Goal (`tm-admin`)**: Apply `nuxt4-cms`'s clean per-domain modularization ("Store = state, Composable = manager, Component = shelf") to dismantle `tm-admin`'s 3,716-line `AdminWorkspace.tsx` god-component and 1,000–2,400-line view monoliths into Next.js App Router segments, TanStack Query v5, React Hook Form + Zod v4, and upgraded `components/tm-ui/` primitives.

---

## 1. Source Pattern (`nuxt4-cms`) vs Current `tm-admin` Bottleneck

In `nuxt4-cms`:
- Routes lazy-load per page (`app/pages/<domain>/**`), and each domain fetches only what it needs via dedicated composables (`useAdminOrder`, `useAdminItem`, `useAdminInventory`, `useFinanceReport`, `useAdminQuotation`, `useShipping`, etc.) backed by domain stores (`orders.ts`, `item.ts`, `quotations.ts`, `suppliers.ts`, etc.).

In current `tm-admin`:
1. `AdminWorkspace.tsx` (3,716 lines) holds `22+ useState` arrays and executes **`Promise.all` across 22 `/api/*` endpoints simultaneously on mount** (`posts`, `settings`, `categories`, `products`, `orders`, `customers`, `suppliers`, `purchasing`, `finance`, `staff`, `notifications`, `media`, `menus`, `audit`, `warehouses`, `movements`, `pages`, `promotions`, `roles`, `inquiries`, `quotations`, `customer-segments`).
2. Views like `ProductsView.tsx` (2,420 lines), `InventoryView.tsx` (1,587 lines), `ProvidersView.tsx` (72 KB), `SettingsView.tsx` (66 KB), `StaffView.tsx` (61 KB), and `ShippingView.tsx` (60 KB) mix API calls, 15+ local form `useState` hooks, modal state, CSV import/export, and list rendering inside single files.

---

## 2. Target Frontend Architecture (`app/` + `features/` + `components/`)

### 2.1. Route-Based Code Splitting (`tm-admin/app/(admin)/`)
Replace the monolithic `AdminWorkspace.tsx` switchboard with Next.js nested layouts and per-route pages:

```text
app/(admin)/
  layout.tsx                 # Lightweight AppShell (Sidebar, Topbar, CommandPalette, QuickSettings, NotificationDrawer)
  page.tsx                   # Dashboard (loads analytics query only)
  pos/page.tsx               # POS Terminal
  orders/page.tsx            # Orders Feature
  quotations/page.tsx        # Quotations Feature
  shipping/page.tsx          # Shipping & Carriers Feature
  products/page.tsx          # Products Catalog Feature
  inventory/page.tsx         # Inventory & Warehouses Feature
  purchasing/page.tsx        # Suppliers & Purchase Orders Feature
  customers/page.tsx         # Customers & Segments Feature
  promotions/page.tsx        # Promotions Feature
  finance/page.tsx           # Cashbook & Debts Feature
  reports/page.tsx           # Financial & Operational Reports Feature
  staff/page.tsx             # HR, Attendance & Payroll Feature
  posts/page.tsx             # Blog Posts Feature
  pages/page.tsx             # Static Pages Feature
  categories/page.tsx        # Categories & Attributes/Keywords Feature
  menus/page.tsx             # Navigation Menu Builder Feature
  media/page.tsx             # Media Library Feature
  inquiries/page.tsx         # Inquiries Inbox Feature
  notifications/page.tsx     # Notifications Center Feature
  audit/page.tsx             # Audit Logs Feature
  roles/page.tsx             # Roles & Accounts Feature
  ai-providers/page.tsx      # AI Providers Feature
  infra-providers/page.tsx   # Infra Providers Feature
  settings/page.tsx          # Company & System Config Feature
  languages/page.tsx         # Languages & Localization Feature
```

- **Bootstrap Only in `layout.tsx`**: Only `auth/me`, `settings` (`company + config`), `languages`, and `notifications/unread-count` load once in the shell via TanStack Query (`staleTime: 5 * 60_000`).
- **On-Demand Feature Loading**: Domain data loads **only when the user navigates to that route**, using `useInfiniteQuery` with cursor pagination.

### 2.2. Feature-Sliced Directory Layout (`tm-admin/features/<domain>/`)
Break every >400-line view into modular domain slices (mirroring `nuxt4-cms/app/components/<domain>/` + `composables/<domain>/`):

```text
features/
  products/
    api/products.queries.ts      # queryKeys + useProductsInfiniteQuery + useCreateProductMutation
    schemas/product.schema.ts    # Zod v4 schema (aligned with nuxt4-cms/shared/schemas/item.ts)
    components/
      ProductsPage.tsx           # Orchestrator (<250 lines)
      ProductFormModal.tsx       # React Hook Form + Tabs (General, Media, Variants, SupplierPricing, SEO)
      ProductVariantsEditor.tsx  # Options -> Matrix generator + SKU/Barcode/Price per variant
      ProductDetailSlideover.tsx # Quick preview + stock summary + supplier prices
      BarcodeLabelModal.tsx      # JsBarcode/QR sheet print preview
      ProductImportModal.tsx     # 3-step CSV/JSON/Sheets import wizard
  orders/
    api/orders.queries.ts
    schemas/order.schema.ts
    components/
      OrdersPage.tsx
      OrderCreateModal.tsx
      OrderDetailSlideover.tsx   # Items, payments, shipping timeline, actions
      OrderShipModal.tsx         # Carrier rate estimate + dispatch
      OrderInvoicePrint.tsx      # DocumentTemplate printable view
  ... (same pattern for pos, quotations, inventory, purchasing, finance, hr, content, system)
```

---

## 3. State Management Strategy (TanStack Query + Zustand + RHF)

### 3.1. Server State (`@tanstack/react-query`)
- **Query Key Factory (`lib/queryKeys.ts`)**:
  ```ts
  export const queryKeys = {
    bootstrap: ['bootstrap'] as const,
    products: (filters?: Record<string, unknown>) => ['products', filters] as const,
    orders: (filters?: Record<string, unknown>) => ['orders', filters] as const,
    inventory: (filters?: Record<string, unknown>) => ['inventory', filters] as const,
    finance: (filters?: Record<string, unknown>) => ['finance', filters] as const,
    dashboard: (range: string) => ['dashboard', range] as const,
  };
  ```
- **Cross-Module Cache Invalidation Matrix**:
  - `createOrder` / `cancelOrder` / `convertQuotation` → invalidates `['orders']`, `['products']`, `['inventory']`, `['customers']`, `['finance']`, `['dashboard']`.
  - `receivePurchaseOrder` → invalidates `['purchasing']`, `['products']`, `['inventory']`, `['suppliers']`, `['finance']`, `['dashboard']`.
  - `createStockMovement` → invalidates `['inventory']`, `['products']`, `['dashboard']`.
  - `payPayroll` → invalidates `['hr']`, `['finance']`, `['dashboard']`.
  - `updateSettings` / `updateLanguages` → invalidates `['bootstrap']`.

### 3.2. Client Ephemeral State (`zustand`)
- **`usePosCartStore`**: Multi-tab POS carts (walk-in tab 1, tab 2, held drafts) matching `nuxt4-cms` `usePosSession`, persisted safely in `sessionStorage` (cart items only, never auth tokens).
- **`useWorkspaceUiStore`**: Sidebar collapsed state, per-route `viewMode` (`'list' | 'grid'`), persisted column preferences.

### 3.3. Form State (`react-hook-form` + `zod`)
Replace manual `draftName`, `draftSku`, `draftPrice`, ... `useState` chains with typed `useForm<FormValues>({ resolver: zodResolver(schema) })` matching `nuxt4-cms`'s `UForm` + `shared/schemas/*.ts`:
- Centralized `<FormField>` wrapper displaying `AppInput` / `AppTextarea` / `AppSelect` + label + required mark + character counter + localized Zod error message.
- `<LocalizedFieldGroup>` for multi-language fields (`title.vi`, `title.en`, `slug.*`, `description.*`) inside one form state with per-locale completion indicators.

---

## 4. `components/tm-ui/` & `components/ui/` Reusable Inventory & Upgrades

Strictly follow `tm-admin/AGENTS.md` ("Component Reuse First") — enhance `components/tm-ui/` primitives rather than duplicating UI in views:

| Component | `nuxt4-cms` Source Reference | Target Optimization in `tm-admin/components/tm-ui/` |
|---|---|---|
| `Page.tsx` | `BasePage` / `UDashboardPanel` | Add optional `breadcrumbs`, `tabs` header bar, and `bulkActionsBar` slot when `selectedIds.length > 0` |
| `GridList.tsx` | `app/components/gridList/Index.vue` (`GridList`) | Keep `viewMode: 'list' | 'grid'`, sorting, multi-select, `RowActions` (`...`), desktop right-click ContextMenu, and mobile long-press `BottomActionSheet`. Add **`hasNextPage` / `onLoadMore` infinite scroll sentinel** (`IntersectionObserver`), **`skeletonCount` shimmer rows**, and optional **drag-reorder handle** (`@dnd-kit`). *(Do NOT include `SwipeCard` / swipe-to-action gestures.)* |
| `TreeMenu.tsx` | `app/components/shared/HeTreeMenu.vue` (`@he-tree/vue`) | Upgrade reordering to `@dnd-kit/sortable` drag-and-drop (`before | inside | after` nesting with cycle prevention) |
| `RichTextEditor.tsx` | `app/components/editor/tiptap/index.vue` + `Tinymce.vue` | Upgrade core from `execCommand` to **`@tiptap/react` v3** (`StarterKit`, `Table`, `Link`, `Image`, `TextAlign`, `Youtube`, `Underline`), slash commands (`/`), and direct **`MediaPickerModal`** multi-image/gallery insertion |
| `MediaPickerModal.tsx` | `app/components/media/*` | Add drag-and-drop multi-file upload, folder tree sidebar, and Cloudinary/R2/S3 signed upload progress |
| `ResponsiveModal.tsx` & `ResponsiveSlideover.tsx` | `app/components/base/{ResponsiveModal,ResponsiveSlideover,ConfirmModal}.vue` | Add `dirtyGuard` prop (warns before closing unsaved form) and `size="sm" | "md" | "lg" | "xl" | "full"` presets |
| `AppInput`, `AppPasswordInput`, `AppTextarea`, `AppSelect` | `app/components/inputs/*` | Add `CurrencyInput` (formatted integer minor-unit input) and `SearchableCombobox` (Radix Popover + async product/customer/supplier search) |
| **New Shared Composites** | `nuxt4-cms/app/components/{code,shared,system/import,base/HistoryModal}.vue` | Add `LocalizedFieldGroup.tsx`, `BarcodePreview.tsx` (`jsbarcode` + `qrcode`), `QrScannerModal.tsx` (`@zxing/browser`), `DataImportModal.tsx` (CSV/JSON/Google Sheets preview & error drawer), `HistoryTimelineSlideover.tsx` (field-level `old → new` diff viewer) |

---

## 5. Client-Server Boundary & Auth Propagation

- All browser API calls MUST route through `lib/apiClient.ts` (`apiFetch`), attaching the in-memory Bearer token from `AuthProvider` and retrying once via `POST /api/auth/refresh` on `401` before redirecting to `/login`.
- Client components NEVER store tokens in `localStorage` or `sessionStorage`, and NEVER import from `@/server/*` or `mongoose`.

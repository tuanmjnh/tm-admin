# 06 — UI Design System & User Interaction Specification

> **Source Reference**: `nuxt4-cms` UX workflows (`app/components/gridList/Index.vue`, `commerce/pos/*`, `commerce/quotations/*`, `base/{ResponsiveModal,ResponsiveSlideover,ConfirmModal}.vue`) aligned with `tm-admin/AGENTS.md` & `tm-admin/docs/architecture/UI_ARCHITECTURE_GUIDE.md`.
>
> **Target Goal (`tm-admin`)**: Establish a clean, high-speed, consistent Linear Flat Glassmorphism & Bento UI design language and interaction contract across desktop and mobile.

---

## 1. Visual Design System & CSS Tokens (`tm-admin/app/globals.css`)

### 1.1. Aesthetic Philosophy: Linear Flat Glassmorphism & Bento UI
- **Surface Hierarchy**:
  - Canvas: `--tm-canvas` (`#f5f7fb` light / `#0b101d` dark)
  - Glass Surface: `--tm-surface` (`rgba(255, 255, 255, 0.72)` light / `rgba(20, 27, 45, 0.62)` dark)
  - Solid Surface (modals/popovers): `--tm-surface-solid` (`#ffffff` / `#111829`)
  - Subtle Surface (table headers/inputs): `--tm-surface-subtle` (`#eef1f6` / `#161f33`)
  - Borders: Hairline-only (`--tm-hairline`, `--tm-hairline-strong`), flat panels (`--tm-panel-shadow: none`), panel radius `--tm-radius-panel: 0.75rem`.
- **Dual-Mode & Theme Personalization (`QuickSettingsSlideover`)**:
  - `color-scheme: light` on `:root` and `color-scheme: dark` on `.dark`.
  - 6 Accent palettes (`indigo`, `blue`, `emerald`, plus `amber`/`rose`/`violet` via `data-accent="..."`).
  - Toggleable Glass Blur (`AppBackdrop`), Interface Density (`compact | comfortable`), and Font Scale.
  - **Strict Dark/Light Rule**: Every hover state MUST use CSS variables or explicit `dark:hover:` pairs (e.g., `hover:bg-slate-200/70 dark:hover:bg-white/10`). Never leave bare `hover:bg-slate-*`.

### 1.2. Typography & Numerical Alignment
- **UI Font**: `Be Vietnam Pro` (`--font-body`) supporting Vietnamese diacritics and English cleanly.
- **Monospace / Data Font**: `JetBrains Mono` (`--font-mono`) with `font-mono tabular-nums` on **all** prices, stock quantities, SKU/order codes, timestamps, and percentages so columns align vertically.
- **Heading Scale**:
  - Hero `h1`: `text-base sm:text-lg font-medium`
  - Page `h1`: `text-sm sm:text-base font-medium`
  - Section `h2`: `text-xs sm:text-sm font-medium`
  - Card `h3`: `text-xs font-medium`

### 1.3. Strict `Button` & Badge Discipline
- **Buttons (`tm-admin/components/ui/button.tsx`)**:
  - Always `font-normal` (`400`), `rounded-md` (`0.375rem`), heights `h-7` (`sm`), `h-8` (`md`), `h-9` (`lg`), or square icon sizes (`icon-sm`, `icon`, `icon-lg`).
  - **Never** use `rounded-xl`, `font-bold`, or `font-semibold` on buttons.
  - Variants: `default` (`btn-glass-primary` for primary submit/save), `secondary` / `outline` (`btn-glass`), `ghost` (`btn-glass-ghost` for cancel/close/icon actions), `destructive` (`btn-glass-danger` for delete/cancel/disconnect).
- **Zero Clutter Rule**:
  - Hide unconfigured or disconnected integrations (AI/Infra/Shipping providers) from filters and dashboard KPIs until connected.
  - Avoid pill/badge overload inside table rows; use `StatusBadge` exclusively for canonical lifecycle states (`active`, `pending`, `confirmed`, `shipping`, `completed`, `cancelled`, `paid`, `unpaid`).

### 1.4. Layout Shell & Bento Grid
- Shell uses `h-dvh overflow-hidden flex` with independent scrollable Sidebar and Main Content (`min-h-0`, `max-w-[1600px]`, `6px` custom scrollbar).
- `BentoGrid` + `BentoCard` enforce `p-4 sm:p-5` padding (`p-5 sm:p-6` on Hero cards); always pass flex alignment classes via `bodyClassName`, never `className`.

---

## 2. Core UI Interaction Patterns (`Thao tác UI`)

### 2.1. Async Loading, Re-Entrancy Lock & Feedback
Every async action button or form submission MUST enforce:
1. **Visual Spinner + Disabled State**: `<Button disabled={isSubmitting}>` with spinner icon while `isSubmitting` / `mutation.isPending` is true.
2. **Re-Entrancy Guard**: Handler starts with `if (submitting) return;` (prevents duplicate orders/payments on slow networks or double-clicks).
3. **Skeleton Loading**: Replace blocking full-screen spinners inside lists/dashboards with `GridList` skeleton rows and `BentoCard` pulse placeholders.
4. **Sonner Toasts**: Non-blocking notifications (`sonner`) with translated messages (`t(err.statusMessage)`) and optional Undo / View links.

### 2.2. List, Toolbar, Filter & Bulk Selection UX (`Page` + `GridList`)
1. **Toolbar Anatomy (`Page.tsx`)**:
   - **Left**: Debounced Search Input (`300ms` debounce, `maxLength`, clear `X` button).
   - **Right**: `FilterPopover` (collapses >1 secondary filters into a Radix Portal popover so mobile/narrow screens never break layout), `ViewModeToggle` (`list` ↔ `grid` persisted per route), and primary/secondary `HeaderActions` (desktop buttons + overflow `DropdownMenu`).
   - **URL Query Sync**: Sync `q`, `status`, `warehouseId`, `dateRange`, `sort` to URL searchParams (`useSearchParams` / `router.replace`) so filtered views survive refresh and can be shared.
2. **Dual View Mode (`list` / `grid`)**:
   - **List Mode**: Sticky header columns with sort indicators (`asc | desc`), compact tabular rows, trailing `RowActions` (`...`) column pinned on the right.
   - **Grid Mode**: Responsive CSS grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`) with card summary and `RowActions` pinned at top-right corner.
3. **Bulk Multi-Select Bar**:
   - Selecting ≥ 1 checkbox reveals a floating/sticky contextual **Bulk Action Bar** (`N selected` + `Export CSV/XLSX`, `Change Status`, `Soft Delete` / `Root Hard Delete`, `Clear Selection`).
4. **Infinite Cursor Pagination (`ListFooter`)**:
   - `IntersectionObserver` triggers `fetchNextPage()` automatically near the bottom, plus a fallback "Load More" button; `ListFooter` shows clean total count (`124 items`) and spinner only while fetching.

### 2.3. Desktop & Mobile Context Menus (No `SwipeCard`)
Standardized action invocation across Desktop and Mobile inside `GridList` (strictly without `SwipeCard` / swipe gestures):
- **Desktop (`>= 768px`)**:
  - Click `...` (`RowActions`) → Radix `DropdownMenu` rendered via Portal (never clipped by `overflow-hidden`).
  - Right-click anywhere on a row/card (`onContextMenu`) → floating Portal Context Menu positioned within viewport bounds (`clientX`, `clientY` clamped to window edges).
- **Mobile / Touch (`< 768px`)**:
  - Tap `...` (`RowActions`) OR **Long-press (`500ms`)** on a row/card → triggers subtle haptic feedback (`navigator.vibrate?.(12)`) and opens **`BottomActionSheet`** for comfortable one-handed thumb interaction.
  - **Mobile Bottom Bar**: `MobileBarContext` surfaces key page actions at thumb level on `< 768px` viewports.

### 2.4. Forms, Multi-Locale Editing & Overlays
1. **Overlay Selection Rules**:
   - **Read / Quick Inspect / Quick Edit** (Order detail, Stock adjustment, Quick Settings, Audit Diff): Use `ResponsiveSlideover` (right drawer) so the user keeps visual context of the list behind it.
   - **Complex Multi-Tab Creation / Editing** (Product with Variants & SEO, Quotation builder, Post/Page with RichTextEditor): Use `ResponsiveModal` (`size="lg" | "xl"`, automatically switches to full-screen sheet on mobile `< 640px`).
   - **Destructive / Irreversible Actions** (Delete, Cancel Order, Disconnect Carrier, Void Voucher, Reset Password): **MUST** confirm via `ConfirmModal` (with item code/name echoed clearly). Hard-delete actions are hidden for non-`root` users in both UI and API.
2. **Form Ergonomics**:
   - All inputs use `AppInput` / `AppTextarea` (with live `length / maxLength` counter and inline Zod error text), `AppPasswordInput` (eye toggle centered strictly on the `<input>` box), and Radix `AppSelect` (never native `<select>`).
   - **Multi-Locale Tabs (`LocalizedFieldGroup`)**: Locale pills (`VI`, `EN`, ...) with indicator dots showing whether required fields (`title`, `slug`) are filled in each enabled language, plus one-click "Generate Slug from Title".
   - **Dirty-State Guard**: Closing a modal/slideover with unsaved edits prompts a lightweight discard confirmation.

### 2.5. Specialized High-Speed Workflows
1. **POS Counter Interaction (`/pos`)** (modeled after `nuxt4-cms/app/pages/commerce/pos/index.vue`):
   - **Keyboard-Wedge Barcode Listener**: Global listener captures rapid barcode scanner input + `Enter` without requiring focus inside the search box, adding the matching SKU/variant directly to the active cart tab (with visual pulse) or incrementing quantity.
   - **Camera QR/Barcode Scanner Modal**: One-tap camera icon (`@zxing/browser`, replacing `vue-qrcode-reader`) for mobile tablets.
   - **Multi-Tab Held Carts**: Switch between concurrent walk-in customers (`Customer #1`, `Customer #2`), apply customer segment discount/coupon, pick payment method (`Cash`, `Transfer`, `Split`), and hit `F9` / `Ctrl+Enter` for instant idempotent checkout + thermal receipt print (`react-to-print`).
2. **Quotation & Invoice Printout UX (`/quotations`, `/orders`)** (modeled after `nuxt4-cms/app/components/commerce/quotations/{PrintView,ExportActions,TemplateModal}.vue`):
   - Live template switcher (`DocumentTemplate` selector) + toggleable columns (SKU, thumbnail, unit, bank QR code, total in Vietnamese/English words) + 1-click **Print**, **Export PDF**, and **Export Excel (`.xlsx`)**.
3. **Tree & Gallery Drag-and-Drop (`/menus`, `/categories`, `/media`, `/products`)**:
   - Drag handle (`GripVertical`) with clear drop-line indicator (`before | inside | after`), keyboard `Space` + `ArrowUp/Down` support (`@dnd-kit`), and automatic optimistic save with rollback toast on failure.

### 2.6. Global Keyboard Shortcuts & Accessibility (WCAG 2.2 AA)
| Shortcut | Action |
|---|---|
| `Cmd/Ctrl + K` | Open `CommandPalette` (jump to any route, search orders/products/customers, toggle Dark/Light mode or Locale) |
| `Esc` | Close top-most Portal overlay (`DropdownMenu` → `Popover` → `ConfirmModal` → `Slideover` → `Modal`) |
| `Cmd/Ctrl + Enter` | Submit active Form / Modal / POS Checkout |
| `/` (when no input focused) | Focus current page search bar |

- **Accessibility**: Full Radix focus trapping inside modals/drawers, visible `focus-visible:ring-2` rings, mandatory `aria-label` on every icon-only button, `role="status"` live regions for async toast/table updates, and 100% i18n coverage (`vi` + `en` in `lib/i18n/messages.ts` — zero hardcoded UI strings).

---

## 3. Per-Module High-Velocity UI Interactions & Productivity Accelerators

> Every module below maps verified quick-action patterns from `nuxt4-cms` and specifies the target UX accelerators to implement in `tm-admin` so operators spend fewer clicks and zero redundant page reloads.

### 3.1. Global Workspace & Dashboard (`/`)
- **Command Palette (`Cmd/Ctrl + K`)**: Instant fuzzy jump to any route, quick action (`Create Order`, `New Product`, `Open POS`, `Toggle Theme`, `Switch Locale vi/en`), and live search across recent Orders/Products/Customers.
- **Bento KPI Drill-Down & Period Switcher**: 1-click presets (`Today`, `7D`, `30D`, `This Month`, `Custom Range`) updating charts smoothly without page reload; clicking any KPI card (`Low Stock`, `Pending Orders`, `Unpaid Invoices`) navigates straight to the pre-filtered list view (`?status=pending`).
- **Quick Settings Slideover**: Instant theme (`light/dark/system`), 6 accent palettes, density (`compact/comfortable`), glass blur toggle, and cache refresh without leaving the active workflow.

### 3.2. Content Module (`Posts`, `Pages`, `Categories`, `Attributes`, `Keywords`)
- **Source (`nuxt4-cms`)**: `PostQuickEdit.vue`, `PageQuickEdit.vue`, `QuickSync.vue`, `SeoForm.vue`, `EditModeSwitch.vue`, `EditorTypeSwitch.vue`, `CategoryHeTree.vue`, `HistoryModal.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Optimistic Quick-Edit Slideover**: Clicking `Quick Edit` opens a `ResponsiveSlideover` pre-hydrated immediately from the list row (zero loading flash) while refreshing full details in the background; edits title, slug, status, categories, featured/popular display flags, and tags without loading the heavy full-page editor.
  2. **1-Click `QuickSync` (Lightning Button)**: Automatically mirrors `thumbnail` → `banner` / `gallery` / `og:image`, and `title` + `excerpt` → `seo.metaTitle` + `seo.metaDescription` (with toggleable sync rules + manual resync trigger).
  3. **Auto-Fill Secondary Locales**: Optional toggle (`autoFillLocalizedField`) copies missing `en` (or secondary language) fields from the default locale on submit so writers are never blocked when publishing fast.
  4. **Inline Slug Generator & Uniqueness Check**: Auto-slugifies Vietnamese/Unicode titles in real time (`toSlug`), checks uniqueness on blur, and warns if changing a published slug will auto-create a 301 `Redirect`.
  5. **Format-Specific Inline Panels**: Switching format (`standard | gallery | video | audio | quote | link`) dynamically reveals only the relevant media/embed inputs (YouTube/Vimeo/TikTok URL auto-preview).
  6. **Bulk Status Bar**: Select multiple rows → 1-click `Publish`, `Move to Draft`, `Archive`, or `Soft Delete` (plus `HistoryTimelineSlideover` to inspect field-level diffs).

### 3.3. Navigation Menu Builder (`/menus`)
- **Source (`nuxt4-cms`)**: `HeTreeMenu.vue`, `system/menu/{ItemForm,LinkTypeSelect,SourcePicker,Settings}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Drag-and-Drop Nesting (`TreeMenu` + `@dnd-kit`)**: Drag menu items `before | inside | after` with cycle-prevention and expand-on-hover over collapsed parent nodes.
  2. **Live `SourcePicker` Search**: Instead of typing URLs manually, pick directly from published `Pages`, `Posts`, `Categories`, or `Products` via searchable combobox, auto-populating localized title and slug URL.
  3. **1-Click Visibility & Permission Toggle**: Inline eye icon toggles `isVisible` optimistically; badge/dropdown sets `public | auth | guest` without opening the full edit form.
  4. **Auto-Add Pages Shortcut**: Bulk-import missing top-level `StaticPages` into the selected menu position (`header | footer`).

### 3.4. Media Library (`/media`)
- **Source (`nuxt4-cms`)**: `media/{UploadCard,UploadReview,Gallery,RenameModal,ImagePreview}.vue`, `media/cloudinary/{FolderTree,FileGrid,CloudUpload}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Global Dropzone & Clipboard Paste (`Ctrl + V`)**: Drop files anywhere on `/media` or paste screenshots directly from clipboard into an upload review queue (`UploadReview`) before confirming upload.
  2. **Batch Upload with Per-File Progress**: Parallel signed uploads to Cloudinary / Cloudflare R2 / S3 with instant cancel/retry per file.
  3. **Quick Copy URL & Inline Rename**: 1-click Copy CDN URL / Copy Markdown / Rename modal / Lightbox zoom preview (`ImagePreview`) from row/card actions.
  4. **Embedded `MediaPickerModal`**: Reusable inside Products, Posts, Pages, Categories, and Company Settings — supports search, folder filter, multi-select (for galleries), and instant upload-and-select in one flow.

### 3.5. Products & Catalog (`/products`)
- **Source (`nuxt4-cms`)**: `products/items/{QuickEdit,SkuInput,Variations,VariantsList,InputPricing,SerialList,FormMediaSeo}.vue`, `code/{BarcodeGenerator,QrcodeGenerator}.vue`, `shared/QuickSyncOptions.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Instant `QuickEdit` Slideover + Nested Sub-Drawers**: Edit price, stock, status, UOM, and categories right from the list; jump directly via compact icon buttons into sub-drawers (`Pricing Tiers`, `Variant Matrix`, `Gallery`, `SEO`) without opening the full multi-tab modal.
  2. **Smart `SkuInput`**: 1-click wand (`Auto-Generate SKU` from product prefix + variant attributes), real-time uniqueness validation on blur (checking both DB and sibling variants), and inline QR Code preview popup.
  3. **Cartesian Variant Matrix Generator + Bulk Apply**: Select `Options` (e.g., Size × Color) → auto-generate all SKU combinations → **Bulk Apply** toolbar sets Price, Cost Price, Compare-At Price, or Stock across all or selected variants in 1 click.
  4. **Multi-Supplier Price Comparison Tab**: View all linked suppliers (`supplierPrices[]`), highlight cheapest / preferred supplier, calculate savings %, and 1-click set preferred supplier.
  5. **Barcode Label Print Studio**: Select 1 or multiple products → configure copies per SKU, toggle Price/SKU/Name/Barcode vs QR → live A4/thermal label sheet preview & 1-click print.
  6. **Inline Stock Quick-Adjust**: Dedicated quick `+ / -` stock adjustment slideover creating a `StockMovement` directly without navigating to `/inventory`.

### 3.6. POS Counter Terminal (`/pos`)
- **Source (`nuxt4-cms`)**: `app/pages/commerce/pos/index.vue`, `commerce/pos/CartPanel.vue`, `app/composables/commerce/usePosSession.ts`, `code/Reader.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Zero-Focus Barcode Wedge Listener**: Global `keydown` scanner capture detects rapid barcode input + `Enter` even when focus isn't in the search box, adding the exact product/variant (or incrementing qty) with visual highlight.
  2. **Camera Barcode/QR Scanner**: 1-click camera modal (`@zxing/browser`) for tablet/mobile counter checkouts.
  3. **Flattened Variant Grid**: Variable products can display variants directly or open a 1-tap `ProductVariantPicker` showing live `available` stock per branch warehouse.
  4. **Multi-Tab Held Carts**: Maintain parallel walk-in carts (`Cart #1`, `Cart #2`, ...) with `zustand` persistence so staff can park an unpaid customer while checking out the next.
  5. **Quick Customer Pick & Inline Create**: Search customer by phone/name in 1 field, or create a walk-in customer inline without leaving `/pos`; auto-applies customer segment discount & validates promo codes.
  6. **1-Key Checkout & Instant Thermal Receipt (`F9` / `Ctrl+Enter`)**: Quick cash denomination chips (`50k`, `100k`, `200k`, `500k`, `Exact`), automatic change calculation, `X-Idempotency-Key` protection, and immediate 80mm receipt print modal (`react-to-print`).

### 3.7. Orders & Shipping (`/orders`, `/shipping`)
- **Source (`nuxt4-cms`)**: `commerce/orders/{Details,CloneOrderModal,ShipModal,ShipmentTrackingTimeline,Invoice,CreateConfirmation,CompleteConfirmation}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **2-Click `CloneOrderModal`**: Search any past order (debounced infinite scroll) and clone all items, customer, and shipping address into a new draft order for fast repeat B2B/phone ordering.
  2. **1-Click Lifecycle Transitions**: Contextual primary action button in `Details` slideover & `RowActions` advances `Confirm` → `Ship` → `Complete` (guarded by `ConfirmModal` on `Cancel` or `Return`).
  3. **Smart `ShipModal` Rate Comparison**: Calls `POST /api/shipping/calculate` across all connected carriers (`Viettel Post`, `VNPost`, `SPX Express`, `Manual`) in parallel, displays fee + ETA side-by-side, and creates waybill + prints label in one flow.
  4. **Live `ShipmentTrackingTimeline`**: Vertical carrier event timeline inside `OrderDetailSlideover` with a `Sync Tracking` button (10-min server throttle + force option).
  5. **Quick Payment Recording**: Record partial/full cash or bank transfer payment directly inside Order Details, auto-generating `FinanceTransaction` and updating `paymentStatus`.

### 3.8. Quotations & Print Templates (`/quotations`)
- **Source (`nuxt4-cms`)**: `commerce/quotations/{Details,ExportActions,PrintView,ProductSelectorModal,TemplateModal}.vue`, `useQuotationExport.ts`.
- **Quick Actions & UX Accelerators**:
  1. **Live Margin Guardrail**: While editing line `unitPrice` or `discount`, display real-time `estimatedCost` and `estimatedProfit` (margin %) — visible to staff only, stripped for customer portal.
  2. **Multi-Product Picker Modal**: Batch-select multiple products/variants with checkboxes and add them all to the quotation in one action.
  3. **1-Click Convert to Order**: Prominent `Convert to Order` button on confirmed/accepted quotes opens a confirmation showing stock availability per warehouse and converts atomically.
  4. **Customizable Print & Multi-Format Export**: Switch `DocumentTemplate` live, toggle columns (SKU, thumbnail, UOM, bank QR, total in words), and export via **Print**, **PDF**, or formatted **Excel (`.xlsx`)** in 1 click.

### 3.9. Inventory, Stock & Warehouses (`/inventory`)
- **Source (`nuxt4-cms`)**: `inventory/stock/{AdjustmentForm,ItemDetails}.vue`, `pages/inventory/stock/{import,export,transfer}.vue`, `products/items/SerialList.vue`.
- **Quick Actions & UX Accelerators**:
  1. **3-Tab Instant Workspace (`Stock Balances` | `Movements Ledger` | `Warehouses`)**: Switch seamlessly without losing filter context; warehouse pills filter per-branch `onHand`, `reserved`, and `available` ($O(1)$ indexed `Inventory` reads).
  2. **Quick Stock Action Slideovers (`Import` / `Export` / `Transfer` / `Adjust`)**: Pre-filled warehouse selector, barcode/SKU scan to add multiple lines, live current-stock → projected-stock preview, and paired 2-way inter-warehouse transfer validation.
  3. **Batch IMEI / Serial Scanner**: When `product.hasImei` is true, paste newline-separated serials or scan sequentially with camera/scanner with duplicate/count validation (`scanned / quantity`).
  4. **Low-Stock Filter Chip**: 1-click filter pill `Low Stock Only` (`available <= lowStockThreshold`) with quick shortcut `Create PO` pre-filling low-stock items for that warehouse.

### 3.10. Purchasing & Suppliers (`/purchasing`)
- **Source (`nuxt4-cms`)**: `inventory/purchase-orders/{OrderDetails,CompleteConfirmation}.vue`, `inventory/suppliers/{SupplierForm,SupplierDetails,ItemSelector}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Supplier Catalog Pre-Fill**: Selecting a `Supplier` when creating a PO prioritizes their `itemsSupplied[]` and auto-fills last agreed `importPrice` & `MOQ`.
  2. **Fast Goods Receipt Reconciliation Drawer**: Open `Receive Goods` on an ordered PO → 1-click **"Receive All Remaining"** button fills all `receivedQuantity` fields automatically, allows per-line partial/rejected overrides + IMEI entry, and posts stock-in + supplier payable atomically.
  3. **1-Click Settle Supplier Payable**: From Supplier Details or PO Details, trigger `Pay Debt` modal pre-filled with remaining unpaid balance (`clamped >= 0`).

### 3.11. Customers, Segments & Inquiries (`/customers`, `/inquiries`)
- **Source (`nuxt4-cms`)**: `commerce/customers/{QuickEdit,CustomerDetails,OrdersModal}.vue`, `commerce/Segment/FormBase.vue`.
- **Quick Actions & UX Accelerators**:
  1. **360° Customer Slideover**: Shows lifetime metrics (`totalOrders`, `totalSpent`, `loyaltyPoints`, `debt`), address book with copy-to-clipboard, segment badge, and inline `OrdersModal` history without navigating away.
  2. **Quick-Edit Customer**: Inline slideover to update phone, default address, segment, or note.
  3. **Inquiry Triage Actions**: 1-click status transitions (`New → In Progress → Resolved`), `Assign to Me`, and `Convert Inquiry → Quotation` pre-filling customer info and message notes!

### 3.12. Finance, Cashbook & Reports (`/finance`, `/reports`)
- **Source (`nuxt4-cms`)**: `finance/{PartnerLedger,PartnerSelect,TransactionDetails,TransactionForm}.vue`, `pages/finance/{center,debts,reports}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Quick Receipt / Expense Voucher (`+ Thu` / `+ Chi`)**: Separate quick buttons pre-select `type: 'in'` or `'out'`, searchable `PartnerSelect` (Customer / Supplier / Employee), and auto-link unpaid `Order` or `PurchaseOrder` references to auto-fill remaining debt amount.
  2. **Partner Running Ledger Slideover**: Clicking any Customer or Supplier in Debts opens `PartnerLedger` showing chronological debit/credit rows and running cumulative balance.
  3. **Report Export & Period Compare**: P&L, Revenue Chart, Top Products, and Inventory Valuation support 1-click CSV / Excel export and date-range comparison.

### 3.13. HR, Staff, Attendance & Payroll (`/staff`)
- **Source (`nuxt4-cms`)**: `hr/{StaffForm,SalaryForm}.vue`, `pages/hr/{attendance,payroll,staff}/index.vue`.
- **Quick Actions & UX Accelerators**:
  1. **Monthly Attendance Grid**: Interactive day-by-staff matrix (`Present`, `Late`, `Leave`, `Absent`) with 1-click status cycling on cells and **"Mark All Present Today"** bulk button.
  2. **1-Click Monthly Payroll Generation & Disbursement**: Select `Month/Year` → auto-calculates `totalWorkDays` from `Attendance` + `baseSalary` + `allowances` → batch `Generate Payrolls` → 1-click `Mark Paid` (atomically writes `FinanceTransaction` `salary` voucher).

### 3.14. System, Security, Import & Notifications (`/roles`, `/settings`, `/notifications`, `/profile`)
- **Source (`nuxt4-cms`)**: `system/import/{ImportSourceSelector,ImportPreviewTable,ImportErrorSlideover}.vue`, `profile/{SecurityTwoFactor,SecurityPasskeys,SecuritySessions}.vue`, `notification/{NotifyPopover,NotifySlideover,PushSettings}.vue`.
- **Quick Actions & UX Accelerators**:
  1. **RBAC Matrix Toggle Grid (`/roles`)**: Check/uncheck whole module row (`All Actions`) or whole action column (`All View`) in 1 click; preset templates (`Cashier`, `Warehouse Staff`, `Content Editor`, `Accountant`).
  2. **3-Step Data Import Wizard**: Paste tabular data, upload CSV/JSON, or paste a Google Sheets URL → live `ImportPreviewTable` highlights invalid rows inline → `ImportErrorSlideover` pinpoints exact cell errors before commit.
  3. **Self-Service Security Center (`/profile` / Account Drawer)**: 1-click TOTP QR setup + copyable recovery codes, register/rename Passkey biometric device, and 1-click **"Revoke All Other Devices"** (`UserSession` list with browser/OS icons).
  4. **Header Notification Popover + Slideover**: Unread badge counter, 1-click `Mark All Read`, category filters, deep-link jump (`actionUrl` → opens exact Order/PO/Inquiry), and browser Web Push permission toggle.


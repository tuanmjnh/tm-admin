# TM-Admin Feature Parity Matrix (Nuxt 4 CMS → Next.js 15 App Router)

> **Historical / partly out of sync with current code** (for example `server/auth/tmHub.ts` does not exist; auth is standalone). For the verified screen, route and API matrix, read [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) and [`../audit/MASTER.md`](../audit/MASTER.md).

Status legend:
- `existing`: Implemented end-to-end with UI, server API, MongoDB model, and bilingual i18n (`vi`/`en`).
- `partial`: Core workflow implemented; external third-party provider credentials optional via server env.

| Domain (Spec §6) | Module / Feature | Status | Target Files (Next.js App Router) |
| --- | --- | --- | --- |
| §6.1 System & Access | Unified Sign-In, First-Run Admin Claim & Role Routing | `existing` | `app/login/page.tsx`, `components/auth/LoginView.tsx`, `app/api/auth/*`, `server/auth/session.ts` |
| §6.1 System & Access | TM-Hub SSO Adapter | `partial` | `server/auth/tmHub.ts`, `docs/migration/04-auth-permission-mapping.md` |
| §6.1 System & Access | Roles, Granular Permission Matrix & System Accounts | `existing` | `components/admin/views/RolesView.tsx`, `components/admin/views/AccountsPanel.tsx`, `app/api/roles/*`, `app/api/accounts/*` |
| §6.1 System & Access | Audit Trail & Security Logging | `existing` | `components/admin/views/AuditLogView.tsx`, `app/api/audit/route.ts`, `server/models/AuditLog.ts` |
| §6.1 System & Access | Quick Settings Slideover (Theme, Accent, Density, Cache) | `existing` | `components/admin/QuickSettingsSlideover.tsx`, `components/tm-ui/ThemeProvider.tsx` |
| §6.2 Content | Posts, Static Pages, Categories & Navigation Menus | `existing` | `components/admin/views/PagesView.tsx`, `CategoriesView.tsx`, `MenusView.tsx`, `app/api/posts/*`, `app/api/pages/*`, `app/api/menus/*` |
| §6.2 Content | Media Library & Safe HTML Sanitization | `existing` | `components/admin/views/MediaView.tsx`, `lib/sanitizeHtml.ts`, `app/api/media/*` |
| §6.3 Catalog | Products, Multi-Locale SEO, Pricing & Barcode Printing | `existing` | `components/admin/views/ProductsView.tsx`, `lib/barcode.ts`, `app/api/products/*` |
| §6.3 Catalog | Bulk CSV & JSON Import / Export | `existing` | `lib/csvImport.ts`, `lib/csvExport.ts`, `ProductsView.tsx`, `CustomersView.tsx` |
| §6.4 Commerce / POS | Orders Lifecycle, POS Counter Checkout & Promotions | `existing` | `components/admin/views/OrdersView.tsx`, `PosView.tsx`, `PromotionsView.tsx`, `app/api/orders/*`, `app/api/promotions/*` |
| §6.4 Commerce / POS | Customers & Segments | `existing` | `components/admin/views/CustomersView.tsx`, `app/api/customers/*` |
| §6.5 Inventory / Purchasing | Multi-Warehouse Stock, Ledger Movements & Non-Negative Invariant | `existing` | `components/admin/views/InventoryView.tsx`, `app/api/inventory/*`, `app/api/warehouses/*` |
| §6.5 Inventory / Purchasing | Suppliers & Purchase Orders (Auto Stock-In on Receive) | `existing` | `components/admin/views/PurchasingView.tsx`, `app/api/suppliers/*`, `app/api/purchasing/*` |
| §6.6 Finance | Cashbook Vouchers, Payables/Receivables & P&L Reports | `existing` | `components/admin/views/FinanceView.tsx`, `ReportsView.tsx`, `app/api/finance/*` |
| §6.7 HR | Staff Directory, Attendance & Monthly Payroll | `existing` | `components/admin/views/StaffView.tsx`, `app/api/staff/*` |
| §6.8 Portals | Customer Self-Service Portal & Order Lookup | `existing` | `app/portal/page.tsx`, `components/portal/CustomerPortal.tsx`, `app/api/v1/public/orders/lookup/route.ts` |
| §6.8 Portals | Supplier Self-Service Portal & PO Lookup | `existing` | `app/supplier/page.tsx`, `components/portal/SupplierPortal.tsx`, `app/api/v1/public/supplier/orders/route.ts` |
| §6.9 Notifications | In-App Notifications & Customer Inquiries Inbox | `existing` | `components/admin/views/NotificationsView.tsx`, `InquiriesView.tsx`, `app/api/notifications/*`, `app/api/inquiries/*` |
| §6.10 Company & Config | Company Brand Profile, System Config, Multi-Currency & i18n | `existing` | `components/admin/views/SettingsView.tsx`, `app/api/settings/route.ts`, `app/api/languages/*`, `server/models/Company.ts`, `server/models/SystemConfig.ts` |
| §7 External APIs | Public Read APIs + Authenticated Service APIs (`/api/v1/*`) | `existing` | `app/api/v1/public/*`, `app/api/v1/service/*`, `docs/api/public-api-contract.md`, `docs/api/service-api-contract.md` |

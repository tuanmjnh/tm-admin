# nuxt4-cms — Comprehensive Technical Reference

> **Status:** Frozen reference. Do **not** modify this codebase. All future development, modularization, and refactoring take place in `d:\Applications\tm-flow`.

---

## 1. Project Overview & Architecture

`nuxt4-cms` is a full-featured, multi-tenant enterprise CMS & ERP system built with Nuxt 4 in SPA mode (`ssr: false`). It integrates authentication (JWT, TOTP, WebAuthn Passkeys), product/catalog management, omnichannel commerce (Orders, POS, Quotations), warehouse inventory, finance, human resources (attendance, payroll), content publishing, media library, and system administration.

- **App Type:** Single Page Application (SPA, `ssr: false`)
- **Port:** 3000
- **Primary Color:** `blue`
- **Package Manager:** `pnpm@10.32.1`
- **Database:** MongoDB via Mongoose 9.x (shared connection with `nuxt4-website`)

---

## 2. Tech Stack

| Category | Technology | Details |
|---|---|---|
| **Framework** | Nuxt 4 (`^4.x`) | Vue 3 Composition API, `<script setup lang="ts">` |
| **UI Library** | `@nuxt/ui` (`^4.12.0`) + Tailwind CSS v4 | Semantic colors, dark/light mode, custom icons via Iconify |
| **Icons** | `@iconify-json/lucide`, `@iconify-json/simple-icons` | Lucide icons as primary icon set |
| **Database** | MongoDB + `mongoose` (`^9.3.0`) | Connection pooling, auto-reconnect, lean queries |
| **Auth & Security** | `jsonwebtoken`, `bcrypt`, `otplib`, `@simplewebauthn/server` | JWT tokens, TOTP 2FA, FIDO2/WebAuthn Passkeys |
| **State Management** | `pinia` (`^0.11.3`), `pinia-plugin-persistedstate` | Domain-driven Pinia stores |
| **Validation** | `zod` (`^4.3.6`) | Synchronous form & API input schema validation |
| **i18n** | `@nuxtjs/i18n` (`^10.x`) | English (`en.json`) & Vietnamese (`vi.json`, default) |
| **Content Editor** | TipTap v3, TinyMCE | Rich-text WYSIWYG editor integration |
| **Charts & Analytics** | `@unovis/vue` | Data visualization for dashboards and reports |
| **Push Notifications** | Firebase Admin (`@firebase/messaging`) + Web Push (`web-push`) | FCM tokens & VAPID web push |
| **File / Media** | Cloudinary API + `@nuxt/image` | Image optimization and cloud storage |
| **Export / Docs** | `exceljs`, `jspdf` | Spreadsheet import/export, invoice/quotation PDF generation |
| **Barcode / QR** | `bwip-js`, `qrcode` | Product barcode and QR code generation |
| **PWA** | `@vite-pwa/nuxt` | Configurable per tenant via env variables |

---

## 3. Directory Structure

```
nuxt4-cms/
├── app/
│   ├── app.vue                          # Root app component with UApp wrapper
│   ├── app.config.ts                    # UI color palettes, toaster, system status mappings
│   ├── spa-loading-template.html        # Pre-hydration animated SPA loader
│   ├── assets/css/main.css              # Tailwind CSS v4, custom glassmorphism, CSS vars
│   ├── layouts/
│   │   ├── default.vue                  # Main Admin layout (collapsible sidebar, header, breadcrumbs)
│   │   ├── auth.vue                     # Split screen login / TOTP / Passkey layout
│   │   ├── customer.vue                 # Customer self-service portal layout
│   │   └── supplier.vue                 # Supplier portal layout
│   ├── pages/                           # 80+ route views (see Section 4)
│   ├── components/                      # Modular UI components (22 directories)
│   │   ├── base/                        # ConfirmModal, BasePage, ImageLightbox
│   │   ├── gridList/                    # Custom LazyGridList, pagination controls, filters
│   │   ├── editor/                      # Rich text editor integrations (TipTap/TinyMCE)
│   │   ├── inputs/                      # Specialized form controls (Currency, Tags, DateRange)
│   │   ├── layout/                      # Sidebar, Header, MobileNav, UserMenu, Breadcrumbs
│   │   └── [module]/                    # Domain components (commerce, inventory, hr, etc.)
│   ├── composables/                     # 69 composables across 14 domain directories
│   ├── stores/                          # 23 Pinia domain stores
│   └── middleware/                      # auth, guest, role guards
├── server/
│   ├── api/
│   │   ├── auth/                        # Login, logout, refresh, me, passkey/*, totp/*, profile/*
│   │   └── v1/
│   │       ├── admin/                   # Full enterprise CRUD for all modules
│   │       ├── customer/                # Customer self-service portal endpoints
│   │       ├── supplier/                # Supplier portal endpoints
│   │       ├── notify/                  # Notification subscription & FCM integration
│   │       ├── public/                  # Public unauthenticated endpoints
│   │       └── root/                    # Superadmin database seed & recalculation
│   ├── models/                          # 45 Mongoose schema models
│   ├── services/                        # 29 backend business logic services
│   ├── middleware/                      # Server-side auth verification & session tracking
│   ├── plugins/                         # Nitro database initialization plugin
│   └── utils/                          # mongo.database, authCookies, cache, pagination, etc.
├── shared/
│   ├── schemas/                         # 29 Zod validation schemas
│   ├── types/                           # 28 TypeScript declaration files
│   ├── utils/                           # constants, helper, ua, jsonTransform
│   └── google/                          # Google Sheets, Drive, Docs, Gmail API client SDKs
├── i18n/locales/
│   ├── vi.json                          # Vietnamese locale (primary)
│   └── en.json                          # English locale
├── public/                              # PWA icons, favicon.svg, favicon.ico
└── .env.*                               # Multi-tenant environment files
```

---

## 4. Complete Application Pages (Route Map)

### 4.1. Authentication (`layouts/auth.vue`)
- `/login` — Username/password login + Passkey start
- `/totp` — Two-factor TOTP 6-digit verification code screen
- `/register` — Account registration (when enabled)

### 4.2. Core Admin (`layouts/default.vue`)
- `/` — Main Executive Dashboard with summary stats, revenue charts, recent orders
- `/profile` — User profile, password change, active sessions, TOTP/Passkey security settings

### 4.3. Products & Catalog (`/products/*`)
- `/products/items` — Master product catalog (list, filters, bulk delete, export)
- `/products/items/[id]` — Product detail / creation editor (attributes, options, images, SEO, pricing)
- `/products/categories` — Nested hierarchy category tree & management
- `/products/attributes` — Dynamic product attributes (Color, Size, Material, etc.)
- `/products/options` — Variant options
- `/products/keywords` — Tagging and keyword taxonomy
- `/products/pricing` — Price rules and bulk pricing adjustments

### 4.4. Commerce & Sales (`/commerce/*`)
- `/commerce/orders` — Order management (Pending, Confirmed, Shipping, Delivered, Cancelled, Returned)
- `/commerce/pos` — Point-of-Sale barcode scanner interface with real-time checkout
- `/commerce/quotations` — Sales quotations, PDF export, quote-to-order conversion
- `/commerce/customers` — Customer directory with purchase history and metrics
- `/commerce/customers/[id]` — Customer 360-degree view (orders, quotations, addresses, notes)
- `/commerce/segments` — Customer segmentation rules (VIP, Wholesale, Retail, churn risks)

### 4.5. Content & CMS (`/content/*`)
- `/content/posts` — Blog posts & news articles (7 formats: standard, gallery, audio, video, link, quote, dynamic)
- `/content/posts/[id]` — Post editor with rich text, featured image, SEO meta
- `/content/pages` — Static landing pages
- `/content/pages/[id]` — Page editor
- `/content/categories` — Content taxonomy categories
- `/content/attributes` & `/content/keywords` — Content tags and meta attributes

### 4.6. Inventory & Supply Chain (`/inventory/*`)
- `/inventory/stock` — Multi-warehouse stock tracking, low stock alerts, stock adjustments
- `/inventory/purchase-orders` — PO creation, receiving workflows, cost tracking
- `/inventory/suppliers` — Supplier registry and product catalog associations
- `/inventory/warehouses` — Warehouse locations and storage zones

### 4.7. Finance (`/finance/*`)
- `/finance` — Financial overview, revenue vs expense, cash flow reports
- `/finance/payments` — Inbound & outbound payments (cash, bank transfer, gateways)
- `/finance/transactions` — Ledger transactions, balance audits

### 4.8. Human Resources (`/hr/*`)
- `/hr/staff` — Employee profiles, job titles, department assignments, emergency contacts
- `/hr/attendance` — Time tracking, check-in/out logs, shift management
- `/hr/payroll` — Salary configs, monthly payroll calculations, payslip generation

### 4.9. Settings & System Administration
- `/settings/company` — Organization profile, addresses, tax code, bank accounts
- `/settings/connect` — Third-party integrations (Cloudinary, Google, Firebase, Webhooks)
- `/settings/mail` — SMTP server config, email notification templates
- `/settings/media` — Central media asset library (Cloudinary upload, folder organization)
- `/settings/menu` & `/settings/menu/[id]` — Navigation menu builder (Header, Footer, Mobile)
- `/settings/shipping` — Shipping carriers (GHTK, GHN, ViettelPost, custom rates)
- `/system/config` — Key-value system configurations grouped by category
- `/system/data` — System lookup tables, default constants
- `/system/import` — Bulk Excel/CSV import for items, customers, inventory
- `/system/roles` — Role-based access control (RBAC) permission matrices
- `/system/routes` — Dynamic navigation routes and menu visibility permissions
- `/system/users` & `/system/users/[id]` — User accounts, role assignment, active session termination
- `/notifications` & `/notify` — User notifications center

### 4.10. Portals
- `/customer/*` — Customer self-service dashboard, order history, quotation requests
- `/supplier/*` — Supplier portal for viewing purchase orders and updating items

---

## 5. Complete Mongoose Models (45 Models)

| # | Model | Collection / Purpose | Key Schema Fields |
|---|---|---|---|
| 1 | `User` | Users / Staff accounts | `username`, `email`, `password`, `name`, `avatar`, `roles[]`, `status`, `totp_secret`, `totp_enabled`, `webauthn_credentials[]`, `deviceTokens[]` |
| 2 | `UserSession` | Active login sessions | `userId`, `sessionId`, `deviceType`, `browser`, `os`, `ip`, `isActive`, `expiresAt`, `lastActivity` |
| 3 | `WebAuthnCredential`| Passkey credentials | `userId`, `credentialId`, `publicKey`, `counter`, `transports[]`, `deviceBrand` |
| 4 | `Role` | RBAC roles | `code`, `name`, `permissions[]`, `isDefault`, `isSystem`, `description` |
| 5 | `SystemRoute` | Nav routes & menus | `path`, `name`, `icon`, `roles[]`, `parent`, `order`, `isMenu`, `isActive`, `badge` |
| 6 | `SystemConfig` | System configs | `key`, `value`, `type`, `group`, `label`, `isPublic`, `description` |
| 7 | `SystemData` | Lookup datasets | `key`, `value`, `type`, `description`, `isSystem` |
| 8 | `Company` | Enterprise info | `name`, `legalName`, `taxCode`, `email`, `phone`, `addresses[]`, `bankAccounts[]`, `logo`, `favicon` |
| 9 | `Connect` | 3rd-party credentials| `provider`, `credentials`, `settings`, `isActive`, `status` |
| 10 | `Item` | Product catalog | `sku`, `name`, `slug`, `description`, `categories[]`, `price`, `salePrice`, `cost`, `stock`, `images[]`, `attributes[]`, `options[]`, `status`, `seoTitle`, `seoDescription` |
| 11 | `ItemCategory` | Product taxonomy | `name`, `slug`, `parent`, `image`, `order`, `status`, `description` |
| 12 | `Attribute` | Product attributes | `name`, `slug`, `values[]`, `type`, `isRequired`, `sortOrder` |
| 13 | `Option` | Variant options | `name`, `values[]`, `type`, `displayType` |
| 14 | `Keywords` | SEO / Tagging | `name`, `slug`, `type` (`item` \| `post` \| `page`), `count` |
| 15 | `ItemSerial` | Serial / IMEI tracking | `itemId`, `serialNumber`, `warehouseId`, `status`, `orderId`, `poId` |
| 16 | `Order` | Sales orders | `orderNo`, `customerId`, `items[]`, `status`, `totalAmount`, `discount`, `tax`, `shippingFee`, `payment`, `shipping`, `history[]` |
| 17 | `Quotation` | Sales quotations | `quoteNo`, `customerId`, `items[]`, `status`, `totalAmount`, `validUntil`, `convertedOrderId`, `note` |
| 18 | `Customer` | Customer CRM | `name`, `email`, `phone`, `addresses[]`, `segments[]`, `totalOrders`, `totalSpent`, `debt`, `notes[]` |
| 19 | `CustomerSegment`| VIP / Retail rules | `name`, `conditions[]`, `discountRate`, `color` |
| 20 | `Cart` | Customer cart | `customerId`, `sessionId`, `items[]`, `updatedAt` |
| 21 | `Post` | Blog & articles | `title`, `slug`, `content`, `excerpt`, `categories[]`, `tags[]`, `format`, `status`, `thumbnail`, `authorId`, `publishedAt`, `seo` |
| 22 | `Page` | Static pages | `title`, `slug`, `content`, `status`, `layout`, `seoTitle`, `seoDescription` |
| 23 | `Content` | Shared content base | Unified schema backing posts, pages, and rich documents |
| 24 | `ContentCategory`| CMS categories | `name`, `slug`, `parent`, `type`, `order`, `status` |
| 25 | `Media` | Media library | `filename`, `url`, `type`, `size`, `cloudinaryId`, `folder`, `alt`, `dimensions` |
| 26 | `Inventory` | Stock levels | `itemId`, `warehouseId`, `quantity`, `reserved`, `available`, `minStock`, `maxStock` |
| 27 | `InventoryTransaction`| Stock movements | `itemId`, `warehouseId`, `type` (`in` \| `out` \| `adjust` \| `transfer`), `quantity`, `referenceNo`, `note` |
| 28 | `Warehouse` | Stock locations | `name`, `code`, `address`, `isDefault`, `managerId`, `isActive` |
| 29 | `Supplier` | Vendors / Suppliers | `name`, `code`, `email`, `phone`, `address`, `contactPerson`, `products[]`, `debt` |
| 30 | `PurchaseOrder` | Inventory POs | `poNo`, `supplierId`, `warehouseId`, `items[]`, `status`, `totalCost`, `receivedDate` |
| 31 | `Payment` | Invoices / Payments | `orderId`, `customerId`, `amount`, `method`, `status`, `transactionId`, `gateway` |
| 32 | `PaymentTransaction`| Gateway transactions| `paymentId`, `gateway`, `transactionNo`, `rawResponse`, `status` |
| 33 | `Shipment` | Delivery parcels | `orderId`, `carrierCode`, `trackingCode`, `status`, `shippingFee`, `codAmount`, `weight` |
| 34 | `ShippingCarrier` | Carrier configs | `code`, `name`, `apiKey`, `apiSecret`, `token`, `isActive`, `settings` |
| 35 | `StaffProfile` | HR staff detail | `userId`, `employeeCode`, `department`, `position`, `joinDate`, `baseSalary`, `bankInfo` |
| 36 | `Attendance` | Time check-in | `staffId`, `date`, `checkIn`, `checkOut`, `workingHours`, `status` (`present` \| `late` \| `leave`) |
| 37 | `SalaryConfig` | Salary structure | `staffId`, `baseSalary`, `allowances[]`, `insurance`, `taxDeduction` |
| 38 | `Payroll` | Monthly salary runs | `month`, `year`, `records[]`, `totalPaid`, `status` (`draft` \| `approved` \| `paid`) |
| 39 | `Notification` | User notifications | `userId`, `type`, `title`, `message`, `isRead`, `link`, `data`, `createdAt` |
| 40 | `NotificationTask`| Scheduled pushes | `title`, `body`, `filters`, `scheduledAt`, `status`, `sentCount` |
| 41 | `Menu` | Navigation menus | `name`, `position` (`header` \| `footer` \| `mobile`), `items[]`, `isActive` |
| 42 | `MenuItem` | Menu nodes | `label`, `url`, `icon`, `target`, `children[]`, `order` |
| 43 | `Redirect` | 301/302 Redirects | `sourcePath`, `targetPath`, `statusCode`, `count`, `isActive` |
| 44 | `Counter` | Auto-increment IDs | `key` (`order`, `quotation`, `po`, etc.), `seq` |
| 45 | `History` | Audit trail | `collectionName`, `documentId`, `action` (`create` \| `update` \| `delete`), `changedBy`, `diff`, `timestamp` |

---

## 6. Server Services Architecture (29 Services)

```
server/services/
├── auth.service.ts                 # JWT generation/verification, passkey registration/login
├── session.service.ts              # Active session management and token invalidation
├── user.service.ts                 # User CRUD, role assignments, password reset
├── route.service.ts                # Dynamic navigation route compilation per user role
├── attributes.service.ts           # Product attribute parsing & validation
├── item.service.ts                 # Catalog CRUD, pricing calculation, inventory sync
├── keywords.service.ts             # Keyword extraction and autocomplete
├── commerce.service.ts             # Order lifecycle, POS checkout calculations
├── quotation.service.ts            # Quotation calculations, conversion to orders
├── customer.service.ts             # Customer 360, segment evaluation
├── inventory.service.ts            # Warehouse stock calculations, low-stock notifications
├── purchaseOrder.service.ts        # PO receiving, cost updates
├── shipping.service.ts             # Carrier webhooks & shipment rate calculation
├── payment.service.ts              # Payment processing, gateway reconciliation
├── transaction.service.ts          # Ledger entries and balance updates
├── financeReport.service.ts        # P&L calculation, cash flow reporting
├── hr.service.ts                   # Staff, attendance time logs, payroll calculation
├── content.service.ts              # Posts, pages, category trees
├── media.service.ts                # Asset metadata management
├── cloudinary.service.ts           # Cloudinary SDK wrapper (upload, delete, optimize)
├── notification.service.ts         # Central notification dispatcher
├── notification.mongodb.service.ts # In-app notification persistence
├── notification.firebase.service.ts# FCM push notification dispatcher
├── push.service.ts                 # Web push VAPID notification delivery
├── mail.service.ts                 # Nodemailer email sender
├── inbox.service.ts                # Customer contact form submissions
├── config.service.ts               # Cached system config store
├── import.service.ts               # Bulk Excel/CSV parser and validator
└── history.service.ts              # Audit log diff recording
```

---

## 7. Pinia Stores (23 Domain Stores)

The application uses fine-grained Pinia stores located in `app/stores/`:

| Store | Purpose |
|---|---|
| `attributes.ts` | Product attributes, sorting, and values |
| `company.ts` | Enterprise identity, branding, bank accounts |
| `connect.ts` | Third-party integrations state |
| `contentCategory.ts` | CMS categories cache & hierarchy |
| `customers.ts` | Customer directory, filters, detail state |
| `customerSegment.ts` | Customer segment rules and discounts |
| `item.ts` | Product catalog pagination, filters, active item |
| `ItemCategory.ts` | Nested product categories tree |
| `ItemCategoryAttributes.ts` | Attribute mappings per category |
| `keywords.ts` | System keywords and tagging |
| `mail.ts` | Mail templates and SMTP status |
| `media.ts` | Media library gallery, folders, selected assets |
| `menu.ts` | Navigation menus (Header/Footer/Sidebar) |
| `options.ts` | Variant options list |
| `orders.ts` | Order listings, status transitions, batch actions |
| `pages.ts` | CMS static pages management |
| `payments.ts` | Payment methods and transaction records |
| `posts.ts` | Blog post drafts, published articles, formats |
| `quotations.ts` | Quotations pipeline and conversion |
| `roles.ts` | User roles and permission flags |
| `suppliers.ts` | Supplier directory and PO history |
| `users.ts` | User management and active sessions |
| `warehouses.ts` | Warehouse locations and stock levels |

---

## 8. Frontend Composables (69 Composables)

Grouped by directory under `app/composables/`:

- **`commerce/`**: `useAdminCustomer`, `useAdminCustomerSegment`, `useAdminOrder`, `useAdminQuotation`, `useDocumentTemplate`, `usePosSession`, `useQuotationExport`, `useShipping`
- **`content/`**: `useAdminContentCategory`, `useAdminPage`, `useAdminPost`
- **`core/`**: `useAPI`, `useAppRoutes`, `useContentLocale`, `useCurrency`, `useDateTime`, `useDeviceBreakpoints`, `useNotify`, `usePageSeo`, `useSystemStorage`, `useWebPush`, `useWebsite`
- **`customer/`**: `useCustomerCatalog`, `useCustomerDashboard`, `useCustomerOrder`, `useCustomerQuotation`
- **`finance/`**: `useFinanceReport`, `usePayment`, `useTransaction`
- **`hr/`**: `useAdminAttendance`, `useAdminPayroll`, `useAdminSalary`, `useAdminStaff`
- **`inventory/`**: `useAdminInventory`, `useAdminSupplier`, `useAdminWarehouse`
- **`products/`**: `useAdminItem`, `useAdminItemCategory`, `useAdminOption`, `useAdminPricing`
- **`public/`**: `useCompany`, `useSupplierDashboard`
- **`services/`**: `useCloudinary`
- **`shared/`**: `useAdminAttributes`, `useAdminKeyword`, `useAppStatus`, `useDashboard`, `useNavMenu`
- **`system/`**: `useAdminCompany`, `useAdminConnect`, `useAdminDashboard`, `useAdminImport`, `useAdminMail`, `useAdminMenu`, `useAdminNotification`, `useAdminRole`, `useAdminUser`, `useAuth`, `usePasskey`, `usePermission`, `useSystemConfig`, `useSystemData`, `useSystemRoute`
- **`ui/`**: `useAdminGridView`, `useDuplicateData`, `useFormError`, `useLoading`, `useResourceActions`

---

## 9. Key Patterns & Migration Strategy for TM Flow

| Feature in `nuxt4-cms` | Implementation in `nuxt4-cms` | Strategy for TM Flow (`d:\Applications\tm-flow`) |
|---|---|---|
| **Auth System** | Local JWT + bcrypt + TOTP + Passkey | **Replace** entirely with `tm-hub-client` SDK connecting to TM Hub (`apps/flow` uses HubClient for IAM) |
| **User/Role Data** | Stored in local MongoDB | **Migrate** to TM Hub API. Local DB only stores business data (Products, Orders, CMS) |
| **Monorepo / Layers** | Monolithic single project | **Refactor** into pnpm Monorepo: `packages/core` (Nuxt Layer) + `apps/flow` (CMS SPA) |
| **Color System** | Primary `blue` | **Rebrand** to Primary `emerald` + Secondary `cyan` |
| **BasePage & Header** | Basic layout wrapper | **Standardize** `BasePage.vue` with responsive desktop/mobile headers, sticky actions, and slots |
| **Multi-tenancy** | Multiple `.env.*` files | **Formalize** into individual tenant configs or separate apps under `apps/*` |
| **Database Models** | 45 Mongoose models | **Move** shared business models to `packages/core/server/models/` |
| **Shared Schemas** | 29 Zod schemas | **Move** to `packages/core/shared/schemas/` for reusability |
| **PWA & Branding** | Static icons in `/public` | **Separate** PWA assets per tenant |

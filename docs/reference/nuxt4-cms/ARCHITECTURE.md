# Nuxt4 CMS - Architecture Documentation

> Last verified against code: 2026-10-19

## Executive Summary

**Nuxt4 CMS** (version **1.3.0**) is an enterprise-grade integrated management system combining:
- **Content Management System (CMS)** - Multi-language posts, pages, categories
- **E-Commerce Platform** - Product catalog, orders, shopping cart, quotations, POS, shipping
- **Customer Relationship Management (CRM)** - Customer segmentation, loyalty tracking
- **Inventory Management** - Multi-warehouse stock, SKU variants, purchase orders, suppliers
- **Finance Module** - Payments (mock gateway + manual), transaction ledger, P&L/revenue reports
- **Human Resources** - Staff profiles, salary, payroll, attendance
- **Multi-Tenant Connectors** - Connected Apps (Google/Cloudinary providers) via the Connect module

The system runs a **Nuxt 4 (Vue 3) SPA frontend** (`ssr: false`) with a **Nitro/H3 server**, **MongoDB** (Mongoose), **Cloudinary** media storage, and **JWT** authentication.

**Verified code inventory** (counts taken directly from the repository):

| Artefact | Count / Location |
|----------|------------------|
| Pages | 94 (`app/pages/**/*.vue`) |
| Components | 193 (`app/components/**/*.vue`) |
| Composables | 66 (`app/composables/**/*.ts`) |
| Pinia stores | 23 (`app/stores/*.ts`) |
| API handlers | 364 (`server/api/**/*.ts`) |
| Mongoose models | 43 (`server/models/*.ts`) |
| Server services | 29 (`server/services/*.ts`) + modules (`totp`, `webauthn`, `shipping`) |
| Server middleware | 2 files: `0.mongodb.ts`, `1.auth.ts` |
| Key dependencies | `nuxt ^4.4.2`, `mongoose ^9.3.0`, `@nuxt/ui ^4.5.1`, `@simplewebauthn/server ^14.0.3`, `otplib ^13.5.0` |

---

## Table of Contents
1. [Project Purpose & Main Features](#project-purpose--main-features)
2. [Architecture Overview](#architecture-overview)
3. [Request/Response Lifecycle](#requestresponse-lifecycle)
4. [Key Design Patterns](#key-design-patterns)
5. [Core Modules & Responsibilities](#core-modules--responsibilities)
6. [API Structure & Endpoints](#api-structure--endpoints)
7. [Database Models & Schema](#database-models--schema)
8. [Frontend Structure](#frontend-structure)
9. [Module Interactions & Data Flows](#module-interactions--data-flows)
10. [Key Services & Business Logic](#key-services--business-logic)
11. [Integration Points](#integration-points)
12. [Workflows & Processes](#workflows--processes)
13. [Scalability Considerations](#scalability-considerations)
14. [Deployment Architecture](#deployment-architecture)
15. [Configuration & Settings](#configuration--settings)
16. [Technology Stack Summary](#technology-stack-summary)
17. [Related Documentation](#related-documentation)

---

## Project Purpose & Main Features

### Primary Purpose
A fully-featured management platform for:
- Publishing multi-language content
- Managing products, variants and inventory
- Processing orders (admin, portal and POS channels)
- Managing suppliers and purchase orders
- Tracking customer interactions and segments
- Financial reporting and transaction management
- Employee management
- Notifications across all modules

### Main Features

#### 1. **System Management**
- CRUD for users, roles and permission routes
- Dynamic menu builder (`/admin/menu`, nested menu items with ordering)
- System route registry with per-route permission strings
- Database-driven configuration (`system_configs`) with RAM caching
- Reference data / enum management (`system_data`)
- Data import helpers (`/admin/system/import`)
- Entity-level audit history (`history.get.ts` endpoints on most resources)

#### 2. **Content Management**
- Multi-language blog posts and pages (localized title/slug/content/excerpt maps)
- Hierarchical pages with parent-child relationships and templates
- Content formats: standard, gallery, video, audio, quote, link, dynamic
- Categories with hierarchy, slugs and icons
- Publishing workflow: draft → published/scheduled/archived
- Content statistics: views, likes, shares, comments
- SEO fields per entity (title, description, keywords, `robots` meta)
- Admin pages are `noindex, nofollow` by default; public content is `index, follow`

#### 3. **Product Management**
- Simple and variant-based products with per-variant SKU, price and stock
- Multi-language titles and descriptions
- Attributes (top-level `/admin/attributes`) and options (preset values)
- Product categories with attributes and ordering
- Supplier price tracking per item/variant (MOQ, lead time, preferred flag)
- Barcode / QR code support (`jsbarcode`, `easyqrcodejs`, `vue-qrcode-reader`)
- Serial / IMEI tracking (`ItemSerial` model, `items/[id]/serials.get.ts`)
- Bulk import and SKU availability checks

#### 4. **Commerce & Orders**
- Shopping cart for the customer portal (`/api/v1/customer/cart`)
- Checkout endpoints (`/api/v1/customer/checkout`, `/api/v1/public/checkout`)
- Order channels: `admin`, `portal`, `pos`
- Order actions: confirm, ship, cancel, return, status update
- Payment status tracking: unpaid → partial → paid
- Order item snapshots (prices/attributes captured at order time)
- POS quick search + checkout (`/admin/commerce/pos/search`, `/checkout`)

#### 5. **Inventory Management**
- Multi-warehouse stock records with compound unique key (item, variant, warehouse)
- Stock reservation for orders (`quantityReserved` vs `quantityOnHand`)
- Inventory transaction audit trail (inbound, outbound, adjustment, return)
- Bin locations, low-stock thresholds, total-stock sync back to `Item.stock`

#### 6. **Purchase Orders & Suppliers**
- Supplier purchase orders with per-item ordered/received/rejected quantities
- PO status workflow: draft → confirmed → partially_received → received → cancelled
- IMEI code tracking on ordered items
- Supplier records with item relationships, price/lead-time agreements

#### 7. **Finance**
- Payment records with mock payment links and gateway webhook processing
- Manual payment confirmation (cash / bank transfer)
- Transaction ledger (in/out) with categories, partners and source references
- Reports: P&L, revenue chart, stats, top products, top debtors, debt details,
  inventory value, partner transactions, category breakdowns

#### 8. **Customer Management**
- Customer profiles with addresses and loyalty points
- Customer segments with criteria
- Order history and lifetime metrics (total orders, total spent, last order)

#### 9. **HR**
- Staff profiles (`/admin/hr/staff`)
- Salary configuration (`/admin/hr/salary`), payroll and attendance endpoints

#### 10. **Notifications**
- In-app notification inbox (MongoDB-backed, read/unread/archived)
- Web Push subscriptions (VAPID keys, service worker `public/push-sw.js`)
- Firebase Cloud Messaging (FCM) - provider selectable via system config
  (`notification_provider`: `firebase` | `mongodb`)
- Scheduled notification tasks (`NotificationTask` model)

#### 11. **Authentication & Security**
- JWT authentication: access token (`JWT_EXPIRE`, default `1h`) and refresh token
  (`JWT_REFRESH_EXPIRE`, default `7d`) issued by `/api/auth/*`
- Role-based access control: `User → Role → Role.allowedRoutes` permission strings
  checked against request path + method
- Password hashing with bcrypt; password change/reset endpoints
- Multi-device session tracking (`auth/profile/sessions`, `UserSession` model)
- Cloudflare Turnstile verification on the public checkout endpoint
- Server middleware chain: `0.mongodb.ts` (connection) then `1.auth.ts` (JWT)

#### 12. **SEO & Meta**
- Localized slugs and SEO paths (`fullPath`) for content and products
- `useSeoMeta` output: title, `ogTitle`, `ogSiteName`, `twitterTitle`, `robots`
- Per-record `robots` directive stored in SEO schemas
- i18n (English / Vietnamese) with localized routes

#### 13. **PWA**
- `@vite-pwa/nuxt` with web manifest, icons and install support
- Offline shell / service worker and push notification display (`push-sw.js`)

#### 14. **Media & Connectors**
- Cloudinary media library (folders, files, rename, delete, upload signatures)
- Connect providers (Google OAuth) for Gmail-based mail and related services
- Company settings and mail inbox/outbox (`/admin/settings/mail`)

---

## Architecture Overview

### High-Level Architecture Diagram
```
┌─────────────────────────────────────────────────────────────┐
│              Frontend (Nuxt 4 SPA, ssr: false)               │
│  ┌─────────────────────────────────────────────────────────┐│
│  │ Pages (14 domains) → Components → Composables → Stores  ││
│  │ UI: Nuxt UI 4 + Tailwind CSS 4 · Pinia · i18n (en/vi)   ││
│  └─────────────────────────────────────────────────────────┘│
└──────────────────────────────────┬──────────────────────────┘
                                   │  $fetch  (Authorization: Bearer <token>)
                        Nitro / H3 routing (/api)
                                   │
┌──────────────────────────────────┴──────────────────────────┐
│                  Backend (Node.js / Nitro)                   │
│  ┌─────────────────────────────────────────────────────────┐│
│  │ server/middleware: 0.mongodb.ts → 1.auth.ts             ││
│  │      ↓                                                   ││
│  │ server/api: /api/auth/*, /api/v1/{admin,customer,        ││
│  │             supplier,public,notify,system,root}          ││
│  │      ↓                                                   ││
│  │ server/services (27 business-logic services)             ││
│  │      ↓                                                   ││
│  │ server/models (40 Mongoose schemas)                      ││
│  └─────────────────────────────────────────────────────────┘│
└──────────────────────────────────┬──────────────────────────┘
                                   │
                 ┌─────────────────┼──────────────────┐
                 │                 │                  │
            MongoDB          Cloudinary API      External APIs
         (primary +          (images/media)   (Google/Gmail, Firebase
          history DB)                            FCM, Turnstile, mock
                                                 payment gateway)
```

### Architectural Layers (5-Layer Detail)

#### Layer 1: Presentation Layer (Frontend)

```
┌──────────────────────────────────────────┐
│      PRESENTATION LAYER (Vue 3)          │
├──────────────────────────────────────────┤
│  Pages (route components)                │
│  ├─ app/pages/system, content, products  │
│  ├─ app/pages/commerce, inventory, ...   │
│  ├─ app/pages/customer, supplier, ...    │
│  │                                        │
│  Components (189 reusable UI files)      │
│  ├─ app/components/<domain>/*.vue        │
│  │                                        │
│  Route middleware                        │
│  └─ app/middleware/auth.global.ts        │
└──────────────────────────────────────────┘
```

**Responsibilities:**
- Render UI from store state, handle interactions, validate input before submit
- Redirect unauthenticated users (global route middleware)
- Layouts: `default`, `auth`, `customer`, `supplier` (`app/layouts/`)

#### Layer 2: Application Layer (Composables & Stores)

```
┌──────────────────────────────────────────┐
│    APPLICATION LAYER (client logic)      │
├──────────────────────────────────────────┤
│  Composables (62) - orchestration        │
│  ├─ useAuth(), usePermission()           │
│  ├─ useAdminOrder(), useAdminItem()      │
│  ├─ useInventory... (useAdminInventory)  │
│  └─ usePayment(), useWebPush(), ...      │
│                                           │
│  Pinia stores (22) - state only          │
│  ├─ users, roles, orders, item, ...      │
│  ├─ customers, payments, posts, ...      │
│  └─ persisted via pinia-plugin-...       │
└──────────────────────────────────────────┘
```

**Responsibilities:**
- Fetch data via `$fetch` (Nuxt auto-imported), validate, orchestrate service calls
- Manage state in Pinia stores (getters/setters only, no business rules)
- Handle errors and surface toasts/loading UI

#### Layer 3: API Layer (Nitro server)

```
┌──────────────────────────────────────────┐
│         API LAYER (Nitro / H3)           │
├──────────────────────────────────────────┤
│  server/middleware                       │
│  ├─ 0.mongodb.ts  - ensure DB connection │
│  └─ 1.auth.ts     - JWT verification     │
│                                           │
│  server/api handlers (331 files)         │
│  ├─ /api/auth/*                          │
│  ├─ /api/v1/admin/*                      │
│  ├─ /api/v1/{customer,supplier,public}   │
│  └─ /api/v1/{notify,system,root}         │
│                                           │
│  Validation: Zod schemas (shared/schemas)│
└──────────────────────────────────────────┘
```

**Responsibilities:**
- Authenticate requests, parse bodies, validate with Zod, enforce permissions,
  delegate to services, format `{ success, data, message }` responses

#### Layer 4: Service Layer (Business Logic)

```
┌──────────────────────────────────────────┐
│    SERVICE LAYER (server/services)       │
├──────────────────────────────────────────┤
│  auth.service / user.service /           │
│  session.service / route.service         │
│  commerce.service / inventory.service /  │
│  purchaseOrder.service / customer.service│
│  payment.service / transaction.service / │
│  financeReport.service / content.service │
│  notification.service (+ firebase &      │
│  mongodb providers) / push.service /     │
│  cloudinary.service / google.service /   │
│  mail.service / config.service /         │
│  dashboard.service / hr.service / ...    │
└──────────────────────────────────────────┘
```

**Responsibilities:**
- Implement business rules, coordinate multi-model writes, run MongoDB
  transactions/sessions where needed, create audit/history records

#### Layer 5: Data Layer (Database)

```
┌──────────────────────────────────────────┐
│        DATA_LAYER (MongoDB)              │
├──────────────────────────────────────────┤
│  server/models/*.ts  (40 schemas)        │
│  ├─ User, Role, SystemRoute, SystemConfig│
│  ├─ Content, Item, Order, Inventory, ... │
│  │                                        │
│  Connections (server/utils/mongo.database│
│  via 0.mongodb.ts middleware):           │
│  ├─ primary DB (MONGODB_URI / NAME)      │
│  ├─ history DB (MONGODB_HISTORY_URI)     │
│  └─ notification DB (optional)           │
└──────────────────────────────────────────┘
```

**Responsibilities:**
- Persist data, schema-level validation, compound unique indexes, audit history

### Frontend Responsibility Split (Clean Architecture)

The project separates frontend concerns strictly:

- **Store** (Pinia): state warehouse only (getters/setters, computed values)
- **Composable**: warehouse manager (API calls, validation, orchestration)
- **Component**: display shelf (requests data from composables, renders UI)

```
Component (Display)
    ↓ requests data
Composable (Manager)
    ↓ validates & orchestrates
Store (State) / server service
    ↓ reads/writes
Database
```

---

## Request/Response Lifecycle

### Complete Request Lifecycle

```
┌─ User action in browser
│
├─ PRESENTATION LAYER
│  ├─ app/middleware/auth.global.ts checks session
│  ├─ component validates form input
│  └─ composable called
│
├─ APPLICATION LAYER (composable)
│  ├─ $fetch('/api/v1/...', { headers: Authorization: Bearer <token> })
│  ├─ catch / map error payload
│  └─ store updated (optimistic or after response)
│
├─ SERVER MIDDLEWARE
│  ├─ 0.mongodb.ts ensures a DB connection
│  └─ 1.auth.ts extracts + verifies JWT, attaches user
│
├─ API HANDLER (server/api/**/*.ts)
│  ├─ readBody / getQuery
│  ├─ Zod schema parse (shared/schemas)
│  └─ call service method
│
├─ SERVICE LAYER (server/services/*.ts)
│  ├─ business rules & side effects
│  ├─ persist via Mongoose models
│  └─ write history/notifications as needed
│
├─ RESPONSE
│  ├─ { success: true, data, message } (or error payload)
│  └─ composable resolves → store updated → component re-renders
└─ UI updates
```

### Example: Create Order Flow (verified endpoints)

```
1. COMPONENT (app/pages/commerce/orders/...)
   ├─ validate form, show loading state
   └─ call composable

2. COMPOSABLE (app/composables/commerce/useAdminOrder.ts)
   ├─ $fetch('/api/v1/admin/commerce/orders', { method: 'POST' })
   ├─ handle error payload
   └─ update orders store

3. HANDLER (server/api/v1/admin/commerce/orders/index.post.ts)
   ├─ auth handled by server/middleware/1.auth.ts
   ├─ validate body (Zod)
   └─ await commerceService.createOrder(...)

4. SERVICE (server/services/commerce.service.ts)
   ├─ validate items & pricing
   ├─ snapshot items into the order document
   ├─ inventoryService.reserveStock() → Inventory.quantityReserved++
   ├─ create Order (orderStatus: pending, paymentStatus: unpaid)
   └─ notificationService.createAndSend(...)

5. DATABASE (MongoDB)
   ├─ insert order + inventory update (session/transaction where applicable)
   └─ return _id

6. RESPONSE CHAIN
   handler returns order → composable updates store → component displays
```

---

## Key Design Patterns

### 1. Layered Architecture
Strict dependency direction: `pages/components → composables/stores → server/api →
server/services → server/models`. Each layer only talks to the layer below it.

### 2. Service Module Pattern
Business logic lives in exported service singletons (`paymentService`,
`inventoryService`, `commerceService`, ...). Handlers stay thin; services are
reused across endpoints (order create vs POS checkout vs portal checkout).

### 3. Store / Composable / Component Separation
Stores never call the API; composables own fetching and validation; components
own rendering. This is the "warehouse / manager / shelf" split described above.

### 4. Middleware Chain
- Server: `0.mongodb.ts` → `1.auth.ts` (numbered for deterministic order)
- Client: `auth.global.ts` route guard
Permission checks are path+method strings resolved from `Role.allowedRoutes`
(see [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md)).

### 5. Snapshot Pattern
`Order.items[]` and `PurchaseOrder.items[]` copy name, SKU, price, attributes
and thumbnail at write time so later catalog edits never change historical
documents.

### 6. Counter-Based Code Generation
Sequential, human-readable codes (`ORD-YYMM-00001`, `PMT-...`, `PO-...`) are
produced by `generateCodeCounter()` against the `counters` collection.

### 7. Pluggable Notification Provider
`notificationService.getProvider()` returns Firebase or MongoDB-backed delivery
based on `notification_provider` config; push (VAPID) and inbox persistence are
independently toggleable via `notification_*` config flags.

### 8. RAM Config Cache
`configService` caches `system_configs` in memory, reloads on write, and falls
back to built-in defaults - avoiding a DB read per request.

---

## Core Modules & Responsibilities

### 1. **System Module** (`/api/v1/admin/system/` + `/api/v1/admin/menu/`)
**Responsibility**: Platform configuration, user management, access control, routing

**Sub-components**:
- **Users** (`system/users/`)
  - User types: system, supplier, customer (plus `isRoot` flag)
  - Profile with avatar, fullname, contact; status enable/disable
  - Per-user sessions listing, revoke and patch (`[id]/sessions.*`)
  - Password change/reset endpoints; bulk `check` and `authors` lookups
- **Roles** (`system/roles/`)
  - Permission matrix per role (`allowedRoutes`), default role flags, sorting
- **Routes** (`system/routes/`)
  - Path + method permission registry, ordering, group/module labels
- **Config** (`system/config/`)
  - Get/list/patch config keys, defaults endpoint, history
- **Data** (`system/data/`) - reference enums/options (UOM, statuses, currencies)
- **Import** (`system/import/`) - data import helpers
- **Menu** (`/api/v1/admin/menu/` - **top-level, not under /system**)
  - Menu trees, items, ordering, per-item settings

**Representative endpoints** (matches files on disk):
```
GET    /api/v1/admin/system/users            # list (index.get)
POST   /api/v1/admin/system/users            # create
POST   /api/v1/admin/system/users/list       # paginated/filtered list
PATCH  /api/v1/admin/system/users/status     # bulk status change
GET    /api/v1/admin/system/users/{id}       # detail
PUT    /api/v1/admin/system/users/{id}       # update
DELETE /api/v1/admin/system/users/{id}       # delete
POST   /api/v1/admin/system/users/{id}/change-password
POST   /api/v1/admin/system/users/{id}/reset-password
GET    /api/v1/admin/system/users/{id}/sessions
GET    /api/v1/admin/system/roles            # + POST, PATCH, list, sort
GET    /api/v1/admin/system/config           # + POST, list, GET /{key}, /defaults
GET    /api/v1/admin/system/routes           # + POST, PATCH, list, order
GET    /api/v1/admin/menu                    # + POST, PATCH, sort, [id]...
```

---

### 2. **Content Module** (`/api/v1/admin/content/`)
**Responsibility**: Multi-language content publishing, SEO metadata

**Sub-components**:
- **Posts** - multi-language title/content/excerpt, categories/tags, author,
  status (draft/published/scheduled/archived), views/likes statistics
- **Pages** - parent-child hierarchy, templates, per-page SEO
- **Categories** - hierarchy, localized slugs, icon/color, ordering

**Models**: `Content` (unified post/page schema), `ContentCategory`, `Keywords`

**Key Features**:
- Localized fields stored as `Map<string,string>` (`title`, `slug`, `content`)
- SEO path (`fullPath`) computation and `robots` directive
- Rich text editing: Tiptap and TinyMCE (`app/components/editor/`)
- Media via Cloudinary; content previews and scheduling

**Endpoints** (each resource has index/list/post/patch/delete, `check`, `order`,
and `[id]` get/put/delete/history):
```
GET|POST     /api/v1/admin/content/posts
POST         /api/v1/admin/content/posts/list
GET|PUT|DELETE /api/v1/admin/content/posts/{id}
GET          /api/v1/admin/content/posts/{id}/history
(same pattern for content/pages and content/categories)
```

---

### 3. **Products Module** (`/api/v1/admin/products/`, attributes & keywords top-level)
**Responsibility**: Product catalog with variants, pricing, supplier relationships

**Sub-components**:
- **Items** (`products/items/`) - simple/variant products, per-variant SKU,
  barcode/QR, stock summary, supplier prices, serials, import helpers
  (`check`, `variants`, `serials`, `supplier-price`, `suppliers`,
  `supplier-comparison`, `suggestion`)
- **Categories** (`products/categories/`) - hierarchy + category attributes
- **Options** (`products/options/`) - preset values (sizes, colors...)
- **Pricing** (`products/pricing/`) - price tiers / updates
- **Attributes** (`/api/v1/admin/attributes/` - **top-level, not under
  /products**) - attribute definitions, groups, sorting, availability `check`
- **Keywords** (`/api/v1/admin/keywords/` - **top-level**) - SEO keywords/tags

**Models**: `Item`, `ItemCategory`, `Attribute`, `Option`, `ItemSerial`

**Endpoints**:
```
GET|POST     /api/v1/admin/products/items
POST         /api/v1/admin/products/items/list
POST         /api/v1/admin/products/items/check
GET|PUT|DELETE /api/v1/admin/products/items/{id}
POST         /api/v1/admin/products/items/{id}/variants
GET          /api/v1/admin/products/items/{id}/serials
POST         /api/v1/admin/products/items/{id}/supplier-price
GET          /api/v1/admin/products/items/{id}/suppliers
GET|POST|PATCH|DELETE /api/v1/admin/attributes   (+ /list, /sort, /{id})
GET|POST|PATCH|DELETE /api/v1/admin/keywords     (+ /list, /{id})
```

---

### 4. **Commerce Module** (`/api/v1/admin/commerce/`)
**Responsibility**: Orders, quotations, shipping, customers, segments, POS

**Sub-components**:
- **Orders** (`commerce/orders/`) - lifecycle actions: `confirm`, `ship`,
  `cancel`, `update-status`, `return`, per-order `payments`, `history`
- **Quotations** (`commerce/quotations/`) - turn-based negotiation, pricing analysis,
  quote-to-order conversion (`convert`), sanitized customer portal
- **Shipping** (`settings/shipping/`, `shipping/`) - carrier connections (Viettel Post,
  VNPost, SPX Express) + manual/self-managed delivery, rates calculation, waybill tracking
- **Customers** (`commerce/customers/`) - profiles, addresses, loyalty, metrics
- **Segments** (`commerce/segments/`) - grouping with criteria, sorting
- **POS** (`commerce/pos/`) - `search` (product lookup) and `checkout`

**Models**: `Order`, `Quotation`, `ShippingCarrier`, `Shipment`, `Customer`, `CustomerSegment`, `Cart`

**Endpoints**:
```
GET|POST     /api/v1/admin/commerce/orders
POST         /api/v1/admin/commerce/orders/list
GET          /api/v1/admin/commerce/orders/{id}
PUT          /api/v1/admin/commerce/orders/{id}          # update order data
PATCH        /api/v1/admin/commerce/orders/{id}/update-status
POST         /api/v1/admin/commerce/orders/{id}/confirm
POST         /api/v1/admin/commerce/orders/{id}/ship     # supports carrier & manual
POST         /api/v1/admin/commerce/orders/{id}/cancel
POST         /api/v1/admin/commerce/orders/return        # NOT /{id}/return
GET          /api/v1/admin/commerce/orders/{id}/payments
GET|POST     /api/v1/admin/commerce/quotations           (+ list, product-search, /{id}, convert)
GET|POST     /api/v1/admin/settings/shipping             (+ status, disconnect, /{code})
POST         /api/v1/admin/shipping/rates
GET          /api/v1/admin/shipping/shipments            (+ /{id}/track, /{id}/cancel)
GET|POST     /api/v1/admin/commerce/customers            (+ list, /{id})
GET|POST|PATCH|DELETE /api/v1/admin/commerce/segments    (+ list, sort)
POST         /api/v1/admin/commerce/pos/search
POST         /api/v1/admin/commerce/pos/checkout
```

---

### 5. **Inventory Module** (`/api/v1/admin/inventory/`)
**Responsibility**: Multi-warehouse stock, purchase orders, suppliers

**Sub-components**:
- **Stock** (`inventory/stock/`) - list/create-update stock, per-item detail
- **Warehouses** (`inventory/warehouses/`) - CRUD, check, sort, staff assignment
- **Purchase Orders** (`inventory/purchase-orders/`) - CRUD, status via PUT `[id]`
- **Suppliers** (`inventory/suppliers/`) - CRUD, check, sort, supplied items
- **Transactions** (`inventory/transactions/`) - audit log (GET)
- **SKU helper** (`inventory/sku.get.ts`)

**Models**: `Inventory`, `InventoryTransaction`, `Warehouse`, `Supplier`,
`PurchaseOrder`, `ItemSerial`

**Endpoints**:
```
GET|POST     /api/v1/admin/inventory/stock        (+ /list, /{id})
GET|POST|PATCH|DELETE /api/v1/admin/inventory/warehouses (+ check, list, sort)
GET|POST     /api/v1/admin/inventory/purchase-orders
GET|PUT|DELETE /api/v1/admin/inventory/purchase-orders/{id}   # PUT = update/status
GET|POST|PATCH|DELETE /api/v1/admin/inventory/suppliers (+ check, list, sort)
GET          /api/v1/admin/inventory/transactions
GET          /api/v1/admin/inventory/sku
```

---

### 6. **Finance Module** (`/api/v1/admin/finance/`)
**Responsibility**: Payment records, ledger, financial reporting

**Sub-components**:
- **Payments** (`finance/payments/`) - list payments, gateway webhook receiver.
  Payment links are generated by `paymentService.createPaymentUrl()` which is a
  **mock gateway** implementation (see [Integration Points](#integration-points))
- **Transactions** (`finance/transactions/`) - ledger list + create
- **Reports** (`finance/reports/`) - `pnl`, `revenue-chart`, `stats`,
  `top-products`, `top-debtors`, `debt-details`, `inventory`,
  `inventory-value`, `partner-transactions`, `categories`

**Models**: `Payment`, `PaymentTransaction`

**Endpoints**:
```
GET          /api/v1/admin/finance/payments
POST         /api/v1/admin/finance/payments/webhook
GET|POST     /api/v1/admin/finance/transactions
GET          /api/v1/admin/finance/reports              # overview
GET          /api/v1/admin/finance/reports/pnl
GET          /api/v1/admin/finance/reports/revenue-chart
GET          /api/v1/admin/finance/reports/stats
GET          /api/v1/admin/finance/reports/debt-details
GET          /api/v1/admin/finance/reports/top-debtors
GET          /api/v1/admin/finance/reports/inventory-value
GET          /api/v1/admin/finance/reports/partner-transactions
```
> Note: there is **no** `POST /finance/payments` (link creation is service-level)
> and **no** `/finance/debts` resource - debt data is served by the report
> endpoints above.

---

### 7. **Notification Module** (`/api/v1/admin/notifications/` + `/api/v1/notify/`)
**Responsibility**: In-app notifications, push subscriptions, scheduled tasks

- Admin CRUD: `GET|POST|PATCH|DELETE /api/v1/admin/notifications` (+ `stats`,
  `/{id}` get/delete)
- User-facing API (`/api/v1/notify/`):
  ```
  GET    /api/v1/notify            # list my notifications
  PATCH  /api/v1/notify/read       # mark read
  POST   /api/v1/notify/read-all   # mark all read
  DELETE /api/v1/notify            # delete
  POST   /api/v1/notify/subscribe  # store push subscription
  POST   /api/v1/notify/unsubscribe
  ```
- **No SSE endpoint exists** - live updates are delivered via Web Push / FCM.
- Models: `Notification`, `NotificationTask`

**Notification triggers**: order created/status changed, payment success or
failure, low stock, PO received, user assignments - each resolved through
`notificationService.createAndSend()` with config flags
(`notification_enabled`, `notification_push_enabled`, `notification_db_enabled`).

---

### 8. **HR Module** (`/api/v1/admin/hr/`)
**Responsibility**: Staff management, salary, payroll, attendance
```
GET|POST|PATCH|DELETE /api/v1/admin/hr/staff   (+ /{id}, history)
GET|POST              /api/v1/admin/hr/salary  (+ /{id}/history)
GET                   /api/v1/admin/hr/payroll
GET                   /api/v1/admin/hr/attendance
```
**Models**: `StaffProfile`, `SalaryConfig`, `Payroll`, `Attendance`

---

### 9. **Supporting Admin Modules**
- **Dashboard** - `GET /api/v1/admin/dashboard` (+ `dashboard.service.ts`)
- **Media** - `/admin/media/config`, `/admin/media/items`,
  `/admin/media/cloudinary/{signature,folders,files}`
- **Settings** - `/admin/settings/company`, `/admin/settings/connect`
  (Google OAuth provider connect/auth/callback/token), `/admin/settings/mail`
  (Gmail inbox, send, message get/delete)
- **Keywords** - `/admin/keywords` (see Products)

---

### 10. **Customer Portal** (`/api/v1/customer/`)
```
GET|POST|PUT|DELETE /api/v1/customer/cart
POST                /api/v1/customer/checkout
GET                 /api/v1/customer/dashboard
GET                 /api/v1/customer/items (+ /{id})
GET|POST            /api/v1/customer/orders
GET                 /api/v1/customer/orders/{id}
POST                /api/v1/customer/orders/cancel
```

### 11. **Supplier Portal** (`/api/v1/supplier/`)
```
GET /api/v1/supplier/dashboard
GET /api/v1/supplier/items
```
> The supplier API surface is intentionally minimal (dashboard + supplied items);
> purchase-order collaboration happens through admin inventory endpoints.

### 12. **Public API** (`/api/v1/public/`) - no authentication
```
POST /api/v1/public/commerce/checkout   # guest checkout (Turnstile-verified)
GET  /api/v1/public/company
GET  /api/v1/public/data                # public reference data
GET  /api/v1/public/icons
GET  /api/v1/public/menus/{position}
GET  /api/v1/public/resolve/{...slug}   # URL resolution
GET  /api/v1/public/system/config       # public config subset
```
> There are **no** `/public/items`, `/public/posts` or `/public/pages` routes in
> this codebase; catalog/content reads for portals go through
> `/api/v1/customer/items` and admin/public data endpoints.

### 13. **Root / Seed API** (`/api/v1/root/`)
```
GET    /api/v1/root/seed                # list seedable modules
POST   /api/v1/root/seed/{module}       # seed one module
DELETE /api/v1/root/seed/{module}       # reset one module
GET    /api/v1/root/recalc              # recalculation utilities
```
Seeding is performed **via API endpoints**, not a CLI script. Seedable modules
(17): `system-configs`, `routes`, `roles`, `users`, `keywords`,
`customer-segments`, `attributes`, `item-categories`, `content-categories`,
`posts`, `pages`, `items`, `warehouses`, `suppliers`, `purchase-orders`,
`customers`, `orders`.

**Default dev credentials** (from `server/data/seed-data/users.ts`):
| Account | Email | Password |
|---------|-------|----------|
| Root (`isRoot`) | `root@example.com` | `Bd%u&kSdW%qU#104` (root password differs from the others) |
| Admin | `admin@example.com` | `password123` |

All other seeded accounts (manager, editors, customers, suppliers, staff) use
`password123`.

---

## API Structure & Endpoints

### API Organization

The server exposes exactly two top-level prefixes: `/api/auth/*` and
`/api/v1/*`. Under `server/api/v1/` there are seven groups:
`admin`, `customer`, `supplier`, `public`, `notify`, `system`, `root`.

```
server/api/
├── auth/                              # authentication & profile (24 handlers)
│   ├── login.post.ts                  # POST /api/auth/login (password + 2FA challenge)
│   ├── register.post.ts               # POST /api/auth/register
│   ├── refresh.post.ts                # POST /api/auth/refresh
│   ├── logout.post.ts                 # POST /api/auth/logout
│   ├── me.get.ts                      # GET  /api/auth/me
│   ├── routes.get.ts                  # GET  /api/auth/routes
│   ├── totp/                          # TOTP 2FA (Authenticator)
│   │   ├── setup.post.ts              # POST /api/auth/totp/setup (QR code & secret)
│   │   ├── verify.post.ts             # POST /api/auth/totp/verify (activate & recovery codes)
│   │   ├── disable.post.ts            # POST /api/auth/totp/disable
│   │   └── login.post.ts              # POST /api/auth/totp/login (challenge verify)
│   ├── passkey/                       # WebAuthn / Passkeys (biometrics / FIDO2)
│   │   ├── register/                  # start.post.ts, finish.post.ts
│   │   ├── login/                     # start.post.ts, finish.post.ts
│   │   ├── list.get.ts                # GET  /api/auth/passkey/list
│   │   └── delete.delete.ts           # DELETE /api/auth/passkey/delete
│   └── profile/                       # GET|PUT profile, password,
│       ├── sessions/                  #   sessions list/patch, [id] patch/delete
│       └── fcm-token.post.ts          # register FCM device token
│
└── v1/
    ├── admin/                         # admin API (JWT + role permissions)
    │   ├── system/    users, roles, routes, config, data, import
    │   ├── menu/      menu trees + nested items
    │   ├── content/   posts, pages, categories
    │   ├── products/  items, categories, options, pricing
    │   ├── attributes/  product attributes (top-level)
    │   ├── keywords/    SEO keywords (top-level)
    │   ├── commerce/  orders, customers, segments, pos
    │   ├── inventory/ stock, warehouses, purchase-orders,
    │   │              suppliers, transactions, sku
    │   ├── finance/   payments, transactions, reports/*
    │   ├── notifications/
    │   ├── hr/        staff, salary, payroll, attendance
    │   ├── dashboard/
    │   ├── media/     config, items, cloudinary/{signature,folders,files}
    │   └── settings/  company, connect, mail
    │
    ├── customer/                      # customer portal (JWT)
    │   ├── cart/  checkout/  dashboard/  items/  orders/
    │
    ├── supplier/                      # supplier portal (JWT)
    │   ├── dashboard/  items/
    │
    ├── public/                        # anonymous
    │   ├── checkout/  company/  data/  icons/
    │   ├── menus/{position}/  resolve/{...slug}/  system/config
    │
    ├── notify/                        # in-app notification inbox + push
    │   ├── index.get / index.delete / read.patch
    │   ├── read-all.post / subscribe.post / unsubscribe.post
    │
    ├── system/                        # reserved group (currently no handlers)
    │
    └── root/                          # root-only utilities
        ├── seed/  index.get, [module].post, [module].delete
        └── recalc/ index.get
```

### HTTP Method Conventions (Nuxt file routing)

| File | Route |
|------|-------|
| `index.get.ts` | `GET /...` |
| `index.post.ts` | `POST /...` |
| `index.put.ts` | `PUT /...` |
| `index.patch.ts` | `PATCH /...` |
| `index.delete.ts` | `DELETE /...` |
| `list.post.ts` | `POST /.../list` (paginated/filtered list) |
| `check.post.ts` | `POST /.../check` (uniqueness/existence checks) |
| `history.get.ts` | `GET /.../history` (audit trail) |
| `[id]/index.get.ts` | `GET /.../{id}` |
| `[id]/index.put.ts` | `PUT /.../{id}` |
| `[id]/index.delete.ts` | `DELETE /.../{id}` |
| `[id]/index.patch.ts` | `PATCH /.../{id}` (where present) |
| `webhook.post.ts` | `POST /.../webhook` |
| `[...slug].get.ts` | `GET /.../{...slug}` (catch-all, public resolve) |

> Note: updates use **PUT** on `[id]` in most resources; `PATCH` appears for
> partial operations (status, config, specific fields).

### Standard Request/Response Format

**Request** (collection or list):
```json
{
  "field1": "value1",
  "pagination": { "page": 1, "limit": 20, "search": "query" }
}
```

**Success** (2xx):
```json
{ "success": true, "data": { }, "message": "Operation successful" }
```

**Paginated list**:
```json
{ "success": true, "data": [ ], "nextCursor": "cursor-value", "total": 150 }
```

**Error** (4xx/5xx):
```json
{
  "success": false,
  "message": "Error message",
  "statusCode": 400,
  "statusMessage": "error.validation",
  "data": { }
}
```

### Authentication Headers
```
Authorization: Bearer <accessToken>
```
Access token TTL `1h` (default), refresh token TTL `7d` (default), both from
`runtimeConfig`. Refresh flow: `POST /api/auth/refresh`.

### Pagination
- **Cursor-based** (default): `_id`/timestamp cursor with `nextCursor`
- **Skip/limit**: optional for backward compatibility

---

## Database Models & Schema

There are **43 model files** in `server/models/` (plus `Schemas.ts` for shared definitions):
`Attendance, Attribute, Cart, Company, Connect, Content, ContentCategory,
Counter, Customer, CustomerSegment, History, Inventory, InventoryTransaction,
Item, ItemCategory, ItemSerial, Keywords, Media, Menu, MenuItem, Notification,
NotificationTask, Option, Order, Payment, PaymentTransaction, Payroll,
PurchaseOrder, Quotation, Redirect, Role, SalaryConfig, Schemas (shared field defs),
Shipment, ShippingCarrier, StaffProfile, Supplier, SystemConfig, SystemData, SystemRoute, User,
UserSession, Warehouse, WebAuthnCredential`.

The shapes below are representative (localized fields use `Map<string,string>`).

### Core Tables

**User** (`users`)
```json
{
  "email": "string (unique, lowercase)",
  "username": "string (unique, lowercase)",
  "password": "string (hashed with bcrypt)",
  "name": "string",
  "profile": { "fullName": "string", "avatar": "string (URL)", "phone": "string", "address": "object" },
  "type": "system|supplier|customer",
  "role": "string (role code, e.g. ADMIN)",
  "roleId": "ObjectId (ref: roles)",
  "isRoot": "boolean",
  "isActive": "boolean",
  "isDeleted": "boolean",
  "totpSecret": "string (AES-256-GCM encrypted, excluded in JSON)",
  "totpEnabled": "boolean (default: false)",
  "recoveryCodes": ["string[] (SHA-256 hashed, excluded in JSON)"],
  "warehouseId": "ObjectId (ref: warehouses)",
  "supplierId": "ObjectId (ref: suppliers)",
  "customerId": "ObjectId (ref: customers)",
  "fcmTokens": ["string[]"],
  "lastLoginAt": "timestamp",
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

**WebAuthnCredential** (`webauthn_credentials`) - FIDO2 / Passkey public key credentials
```json
{
  "user": "ObjectId (ref: users)",
  "credentialId": "string (unique index, base64url)",
  "publicKey": "string (base64url)",
  "counter": "number",
  "transports": ["string[] (internal, usb, nfc, ble, hybrid)"],
  "deviceName": "string",
  "aaguid": "string",
  "createdAt": "timestamp",
  "lastUsedAt": "timestamp"
}
```

**UserSession** (`user_sessions`) - device/IP login sessions per user

**Role** (`roles`)
```json
{
  "code": "string (unique, uppercase)",
  "title": "string",
  "description": "string",
  "color": "string (hex)",
  "icon": "string",
  "allowedRoutes": ["ObjectId[] (ref: system_routes)"],
  "types": ["string[]"],
  "isDefault": "boolean",
  "sort": "number"
}
```

**SystemRoute** (`system_routes`)
```json
{ "path": "string", "permission": "string", "description": "string", "module": "string", "sort": "number" }
```

**SystemConfig** (`system_configs`)
```json
{
  "key": "string (unique)",
  "value": "any",
  "type": "string|number|boolean|json|image",
  "group": "branding|system|integrations|...",
  "isPublic": "boolean",
  "description": "string"
}
```

**SystemData** (`system_data`) - options/enums (UOM, currencies, statuses)

**Seed roles** (`server/data/seed-data/roles.ts`, 13 codes):
`ROOT, ADMIN, MANAGER, CONTENT_APPROVER, CONTENT_EDITOR, CONTENT_WRITER,
PRODUCT_MANAGER, SALES_STAFF, WAREHOUSE_MANAGER, ACCOUNTANT, HR_MANAGER,
CUSTOMER, SUPPLIER`.

### Content Tables

**Content** (`contents`)
```json
{
  "type": "post|page|item|project|service",
  "format": "standard|gallery|video|audio|quote|link|dynamic",
  "title": "Map<string, string> (localized)",
  "slug": "Map<string, string> (localized)",
  "fullPath": "Map<string, string> (SEO path)",
  "content": "Map<string, string> (HTML)",
  "excerpt": "Map<string, string>",
  "thumbnail": "string|object (Cloudinary file)",
  "parent": "ObjectId (ref: contents)",
  "template": "string",
  "gallery": ["object[]"],
  "media": [{ "type": "video|audio|iframe|embed", "url": "string", "duration": "number", "thumbnail": "string" }],
  "categories": ["ObjectId[] (ref: content_categories)"],
  "tags": [{ "title": "string", "slug": "string" }],
  "status": "draft|published|scheduled|archived",
  "author": { "userId": "ObjectId", "name": "string", "avatar": "string" },
  "seo": { "title": "Map<string,string>", "description": "Map<string,string>", "keywords": ["string[]"], "robots": "string" },
  "views": "number",
  "likes": "number",
  "publishedAt": "timestamp",
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

**ContentCategory** (`content_categories`) - localized title/slug/description,
parent, icon, color, sort

**Keywords** (`keywords`) - shared SEO keyword records

### Product Tables

**Item** (`items`)
```json
{
  "title": "Map<string, string>",
  "slug": "Map<string, string>",
  "description": "Map<string, string>",
  "sku": "string (unique)",
  "type": "simple|variable",
  "status": "draft|published|scheduled|archived",
  "basePrice": "number",
  "salePrice": "number",
  "lastImportPrice": "number",
  "stock": "number (aggregated from warehouses)",
  "reserved": "number",
  "minStock": "number",
  "categories": ["ObjectId[] (ref: item_categories)"],
  "uom": "string",
  "supplierPrices": [{ "supplierId": "ObjectId", "price": "number", "moq": "number", "leadTime": "number", "isPreferred": "boolean" }],
  "variants": [{
    "sku": "string",
    "attributes": [{ "k": "color", "v": "red" }],
    "basePrice": "number",
    "salePrice": "number",
    "stock": "number",
    "reserved": "number",
    "thumbnail": "string",
    "barcode": "string",
    "qrCode": "string"
  }],
  "thumbnail": "string|object (Cloudinary)",
  "shipping": { "weight": "number (grams)", "length": "number", "width": "number", "height": "number" },
  "seo": { "robots": "string", "keywords": ["string[]"] },
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

**ItemCategory** (`item_categories`) - hierarchy + attribute references
**Attribute** (`attributes`) - code, localized title, type, options, group
**Option** (`options`) - preset values used for variant generation
**ItemSerial** (`item_serials`) - IMEI/serial records linked to item/variant

### Commerce Tables

**Order** (`orders`)
```json
{
  "code": "string (unique, e.g. ORD-2601-00001)",
  "customerId": "ObjectId (ref: customers)",
  "userId": "ObjectId (creator)",
  "channel": "admin|portal|pos",
  "orderStatus": "pending|processing|shipped|completed|cancelled",
  "items": [{
    "itemId": "ObjectId", "variantId": "ObjectId", "supplierId": "ObjectId",
    "itemName": "string (snapshot)", "sku": "string (snapshot)",
    "attributes": "object (snapshot)", "price": "number (snapshot)",
    "quantity": "number", "thumbnail": "string (snapshot)"
  }],
  "itemsPrice": "number",
  "shippingFee": "number",
  "discountAmount": "number",
  "totalAmount": "number",
  "currency": "string (VND)",
  "paymentStatus": "unpaid|partial|paid",
  "paidAmount": "number",
  "paymentMethod": "cash|bank_transfer|online_gateway",
  "shippingAddress": { "fullName": "string", "phone": "string", "street": "string", "ward": "string", "district": "string", "city": "string", "country": "string" },
  "shippingInfo": {
    "shipmentId": "ObjectId (ref: shipments)",
    "carrierCode": "string (viettel_post|vnpost|spx_express|manual)",
    "carrierName": "string",
    "trackingNumber": "string",
    "shipmentStatus": "string",
    "currentLocation": "string",
    "shippingFeePaidToCarrier": "number"
  },
  "note": "string",
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

**Quotation** (`quotations`) - Turn-based pricing negotiation & quote-to-order pipeline
```json
{
  "code": "string (unique, e.g. QUO-2601-00001)",
  "version": "number (auto-increments on revision/resend)",
  "customerId": "ObjectId (ref: customers)",
  "userId": "ObjectId (creator)",
  "assignedStaffId": "ObjectId (ref: users)",
  "channel": "admin|portal",
  "status": "draft|submitted|quoted|revision_requested|confirmed|converted|rejected|expired|cancelled",
  "validUntil": "number (epoch ms)",
  "warehouseId": "ObjectId (ref: warehouses)",
  "convertedOrderId": "ObjectId (ref: orders)",
  "items": [{
    "itemId": "ObjectId", "variantId": "ObjectId", "supplierId": "ObjectId (admin-only)",
    "itemName": "string", "sku": "string", "attributes": "object", "thumbnail": "string", "uom": "string",
    "importPrice": "number (admin-only)", "basePrice": "number", "quotedPrice": "number",
    "requestedPrice": "number|null", "quantity": "number", "note": "string"
  }],
  "itemsPrice": "number",
  "discountAmount": "number",
  "shippingFee": "number",
  "totalAmount": "number",
  "estimatedCost": "number (admin-only)",
  "estimatedProfit": "number (admin-only)",
  "shippingAddress": "ShippingAddressSchema",
  "customerNote": "string", "adminNote": "string", "internalNote": "string (admin-only)",
  "isDeleted": "boolean"
}
```

**ShippingCarrier** (`shipping_carriers`) - Carrier integration settings & encrypted credentials
```json
{
  "code": "viettel_post|vnpost|spx_express|manual (unique)",
  "title": "string", "description": "string", "logo": "string",
  "environment": "sandbox|production",
  "isConnected": "boolean", "isActive": "boolean", "isDefault": "boolean",
  "credentials": { "username", "password", "appId", "appSecret", "accessToken", "webhookSecret" },
  "warehouseMappings": [{ "warehouseId", "carrierStoreId", "senderName", "senderPhone", "provinceCode", "districtCode", "wardCode", "address" }],
  "settings": { "defaultServiceCode", "payer": "shop|customer", "autoCompleteOrderOnDelivered": "boolean", "defaultNote": "string" }
}
```

**Shipment** (`shipments`) - Waybill records, tracking numbers & location timeline
```json
{
  "code": "string (unique, e.g. SHP-2601-00001)",
  "orderId": "ObjectId (ref: orders)", "orderCode": "string",
  "warehouseId": "ObjectId (ref: warehouses)",
  "carrierCode": "viettel_post|vnpost|spx_express|manual", "carrierName": "string",
  "serviceCode": "string", "serviceName": "string",
  "trackingNumber": "string (indexed)",
  "status": "ready_to_pick|picking|picked|in_transit|out_for_delivery|delivered|delivery_failed|returning|returned|cancelled",
  "codAmount": "number", "shippingFee": "number", "weight": "number", "dimensions": "object",
  "currentLocation": "string", "estimatedDeliveryAt": "number", "deliveredAt": "number", "labelUrl": "string",
  "trackingLogs": [{ "timestamp": "number", "status": "string", "location": "string", "description": "string" }]
}
```

**Customer** (`customers`) - userId, code, addresses[], customerSegment,
loyaltyPoints, metrics (totalOrders, totalSpent, lastOrderAt), isActive

**CustomerSegment** (`customer_segments`) - code, title, description, criteria

**Cart** (`carts`) - portal cart persisted server-side

### Inventory Tables

**Inventory** (`inventories`)
```json
{
  "itemId": "ObjectId (required)",
  "variantId": "ObjectId (optional)",
  "warehouseId": "ObjectId (required)",
  "sku": "string (denormalized)",
  "quantityOnHand": "number",
  "quantityReserved": "number",
  "binLocation": "string",
  "lowStockThreshold": "number",
  "indexes": { "unique": "(itemId, variantId, warehouseId)" }
}
```

**Warehouse** (`warehouses`) - code, title, address, contact, capacity,
status, staffIds[]

**PurchaseOrder** (`purchase_orders`)
```json
{
  "code": "string (unique)",
  "supplierId": "ObjectId",
  "warehouseId": "ObjectId (destination)",
  "items": [{
    "itemId": "ObjectId", "variantId": "ObjectId", "sku": "string",
    "orderedQuantity": "number", "receivedQuantity": "number",
    "rejectedQuantity": "number", "purchasePrice": "number",
    "imeiCodes": ["string[]"]
  }],
  "totalAmount": "number",
  "status": "draft|ordered|receiving|pending|completed|cancelled",
  "paymentStatus": "unpaid|partial|paid",
  "paidAmount": "number",
  "expectedDeliveryDate": "timestamp",
  "reconcileNote": "string",
  "createdBy": "ObjectId"
}
```

**Supplier** (`suppliers`) - code, companyName, contact info, itemsSupplied[],
status

**InventoryTransaction** (`inventory_transactions`) - code, item/variant/
warehouse refs, `type: import|export|return_in|return_out|transfer_in|transfer_out|adjustment_inc|adjustment_dec`,
`source: order|purchase_order|manual`, referenceId/referenceModel, quantity,
unitCost, note, createdBy

### Finance Tables

**Payment** (`payments`)
```json
{
  "code": "string (unique, e.g. PMT-YYMM-00001)",
  "orderId": "ObjectId",
  "customerId": "ObjectId",
  "method": "cash|bank_transfer|online_gateway",
  "amount": "number",
  "currency": "string (VND)",
  "content": "string",
  "status": "pending|success|failed",
  "gatewayTransactionId": "string",
  "gatewayResponse": "object (webhook payload)",
  "paymentUrl": "string (mock gateway URL)",
  "expiredAt": "timestamp",
  "paidAt": "timestamp"
}
```

**PaymentTransaction** (`payment_transactions`) - ledger entry: code, amount,
`type: in|out`, category (sale/purchase/other), method, source
(order/purchase_order/manual), reference, partner (customer/supplier), status,
note, createdBy

### Notification / HR / Utility Tables

- **Notification** (`notifications`) - userId, title, message,
  type (system/order/inventory/payment/action), priority, actionUrl, readAt,
  archivedAt
- **NotificationTask** (`notification_tasks`) - schedule + trigger conditions
- **StaffProfile**, **SalaryConfig**, **Payroll**, **Attendance** - HR
- **Counter** (`counters`) - auto-increment code generator state
- **Menu** / **MenuItem** - navigation trees
- **Media** (`medias`) - file metadata
- **Connect** (`connects`) - connected third-party providers (Google, ...)
- **Company** (`companies`) - company profile
- **History** - per-entity change audit (stored in dedicated history DB when
  `MONGODB_HISTORY_URI` is configured)
- **Redirect** - URL redirects used by public resolve

### Database Indexes (performance)

```
users:                unique(email), unique(username); search(type, isActive)
roles:                unique(code)
orders:               unique(code); search(customerId, orderStatus, paymentStatus, createdAt)
inventories:          unique(itemId, variantId, warehouseId)
inventory_transactions: search(itemId, warehouseId, type, createdAt)
purchase_orders:      unique(code); search(supplierId, status, createdAt)
items:                unique(sku); search(categories, status)
system_configs:       unique(key)
```

---

## Frontend Structure

### Directory Layout

```
app/
├── pages/            # 87 route files across 14 domains
├── components/       # 189 components in 22 directories
├── composables/      # 62 composables in 13 directories
├── stores/           # 22 Pinia stores
├── layouts/          # default.vue, auth.vue, customer.vue, supplier.vue
├── middleware/       # auth.global.ts (only route middleware)
└── app.vue, spa-loading-template.html
```

### Component Organization (real directories)

```
/app/components/
├── base/          ConfirmModal, Divider, ErrorBoundary, LoadingOverlay,
│                  LoadingSpinner, OptimizedImage, ResponsiveModal,
│                  ResponsiveSlideover, ...
├── shared/        SeoForm, LanguageSelector, Status, HistoryModal,
│                  CategoryHeTree, CategoryUTree, DateRangePicker, ...
├── inputs/        JsonEditor, form inputs, ...
├── editor/        Tinymce.vue + tiptap/ (EditorImageNode, EditorYoutubePopover,
│                  EditorMediaGalleryNode, ...)
├── code/          code display helpers
├── gridList/      list/grid view helpers
├── system/        connect/, data/, import/, menu/, roles/, routes/, users/
├── content/       posts/pages/categories UI
├── products/      items, variations, categories, attributes, keywords
├── attributes/    attribute management
├── keywords/      keyword management
├── commerce/      orders, customers, segments, POS
├── inventory/     stock, warehouses, purchase orders, suppliers
├── finance/       payments, transactions, reports
├── hr/            staff, salary, payroll, attendance
├── customer/      customer portal UI
├── company/       company settings UI
├── mail/          Gmail inbox UI
├── media/         media library / Cloudinary browser
├── notification/  notification bell/list
├── dashboard/     dashboard widgets
└── profile/       profile & sessions UI
```

### Composables (62 files, 13 directories)

```
/app/composables/
├── core/       useAuth, usePermission, useSystemConfig, useSystemData,
│               useSystemRoute, usePageSeo, useContentLocale, useWebPush,
│               useLoading, useNotify, useDeviceBreakpoints, useSystemStorage, ...
├── system/     useAdminUser, useAdminRole, useAdminMenu, useAdminNotification,
│               useAdminCompany, useAdminConnect, useAdminMail, ...
├── content/    useAdminPost, useAdminPage, useAdminContentCategory
├── products/   useAdminItem, useAdminItemCategory, useAdminAttributes,
│               useAdminOption, useAdminPricing, useAdminKeyword, ...
├── commerce/   useAdminOrder, useAdminCustomer, useAdminCustomerSegment,
│               usePosSession, ...
├── inventory/  useAdminInventory, useAdminWarehouse, useAdminSupplier, ...
├── finance/    usePayment, useTransaction, useFinanceReport
├── hr/         useAdminStaff, useAdminSalary, useAdminPayroll, useAdminAttendance
├── customer/   useCustomerCatalog, useCustomerOrder, useCustomerDashboard
├── public/     useWebsite, useCompany, useAppRoutes, ...
├── services/   service adapters
├── shared/     useCurrency, useDateTime, useFormError, useResourceActions, ...
└── ui/         UI helpers
```

### Pinia Stores (22 files)

```
/app/stores/
users.ts        roles.ts        orders.ts       customers.ts
customerSegment.ts              item.ts         ItemCategory.ts
ItemCategoryAttributes.ts       attributes.ts   options.ts
keywords.ts    contentCategory.ts               posts.ts
pages.ts        payments.ts     media.ts        menu.ts
suppliers.ts    warehouses.ts   company.ts      connect.ts
mail.ts
```
> Note: state lives in stores; all API calls are made from composables.

### Pages & Routes (14 domains, 87 files)

```
app/pages/
├── index.vue, login.vue (root level)
├── system/      10 files   users, roles, routes, config, menu, import, ...
├── content/     12 files   posts, pages, categories, ...
├── products/    10 files   items, categories, attributes, options, ...
├── commerce/    10 files   orders, customers, segments, pos
├── inventory/   10 files   stock, warehouses, purchase-orders, suppliers
├── finance/      6 files   payments, transactions, reports, center
├── settings/     9 files   general, integrations, company, connect, mail
├── hr/           4 files   staff, salary, payroll, attendance
├── customer/     6 files   portal pages
├── root/         3 files   root-only utilities (seed controls)
├── notifications/ 1 file   inbox
├── notify/       1 file   notify page
├── supplier/     1 file   supplier portal
└── profile/      1 file   profile
```

### Layouts

```
Default/Admin layout (app/layouts/default.vue)
┌─────────────────────────────────────┐
│         Header / Navigation         │
├──────────────┬──────────────────────┤
│   Sidebar    │    Main Content      │
│   (Menu)     │    (NuxtPage)        │
├──────────────┴──────────────────────┤
│         Footer / Status Bar         │
└─────────────────────────────────────┘
```
Separate layouts exist for the auth screens, customer portal and supplier portal.

---

## Module Interactions & Data Flows

### Module Dependency Map

```
SYSTEM MODULE (foundation)
├─ provides auth (JWT) to all modules
├─ provides RBAC (routes/roles) to all modules
└─ provides config/data/menus to all modules

PRODUCTS (catalog)
├─ used by COMMERCE (item info in order snapshots)
├─ used by INVENTORY (stock per item/variant)
└─ used by CONTENT (product references)

COMMERCE
├─ uses PRODUCTS (item details)
├─ uses INVENTORY (reserve stock)
├─ uses FINANCE (payment records/ledger)
└─ uses NOTIFICATION (order updates)

INVENTORY
├─ used by COMMERCE (reserve/release stock)
├─ used by purchase orders (goods receipt)
└─ feeds FINANCE (cost/stock valuation)

PURCHASE ORDERS / SUPPLIERS (inbound)
├─ push stock inbound (InventoryTransaction)
└─ create payables (PaymentTransaction)

FINANCE
├─ tracks COMMERCE payments
├─ tracks inbound (PO) payments
└─ aggregates reports (P&L, debtors, revenue)

NOTIFICATION
└─ emits on commerce, finance, inventory and task events
   (in-app inbox + Web Push + FCM)
```

### 1. **Order Creation Flow** (Commerce → Inventory → Finance)

```
Admin/customer/POS creates order
         ↓
useAdminOrder.createOrder()
         ↓
POST /api/v1/admin/commerce/orders
         ↓
commerceService.createOrder()
  ├─ validate items & prices
  ├─ snapshot items into the order document
  ├─ inventoryService.reserveStock()   → Inventory.quantityReserved++
  ├─ calculate totals (itemsPrice, shippingFee, discountAmount, totalAmount)
  └─ create Order (orderStatus: pending, paymentStatus: unpaid)
         ↓
Notification created/sent (config-gated)
         ↓
Payment created via paymentService.createPaymentUrl() (mock gateway URL,
15-minute expiry) or recorded manually (cash/bank transfer)
         ↓
Gateway callback → POST /api/v1/admin/finance/payments/webhook
  ├─ match gatewayTransactionId
  ├─ set Payment.status = success|failed
  ├─ create PaymentTransaction ledger entry (on success)
  ├─ update Order.paymentStatus → paid
  └─ release/update reserved stock
         ↓
Order ready for fulfillment (confirm → ship → deliver)
```

### 2. **Purchase Order & Inbound Stock Flow** (Inventory → Products)

```
Create PO  POST /api/v1/admin/inventory/purchase-orders
  ├─ supplier + destination warehouse + items (orderedQuantity)
  └─ status: draft
         ↓
Confirm PO → status: confirmed
         ↓
Goods arrive → receiving against PO
  ├─ update receivedQuantity / rejectedQuantity, IMEI codes
  └─ PUT /api/v1/admin/inventory/purchase-orders/{id}
         ↓
Stock inbound  POST /api/v1/admin/inventory/stock
  ├─ InventoryTransaction (type: inbound, source: purchase_order)
  ├─ Inventory.quantityOnHand += received
  └─ inventoryService.syncTotalStock() → Item.stock
         ↓
Low stock check → NotificationTask / notification service
PO status → partially_received | received
```

### 3. **Customer Portal Flow**

```
Login  POST /api/auth/login → access + refresh tokens
         ↓
Browse  GET /api/v1/customer/items (filters)
         ↓
Cart    POST/PUT/DELETE /api/v1/customer/cart
         ↓
Checkout POST /api/v1/customer/checkout  (or
         POST /api/v1/public/checkout with Turnstile token)
  ├─ create Order (channel: portal)
  ├─ reserve inventory
  └─ create Payment (mock link) or cash on delivery
         ↓
Track   GET /api/v1/customer/orders, /orders/{id}
        + notifications via /api/v1/notify
```

### 4. **Content Publishing Flow** (Content → Website)

```
Admin creates/edits post  (useAdminPost)
         ↓
POST /api/v1/admin/content/posts
  ├─ save localized fields (Map<string,string>)
  ├─ generate slug + fullPath per locale
  ├─ upload media (Cloudinary)
  ├─ save SEO fields (title, description, keywords, robots)
  └─ status: draft | published | scheduled
         ↓
Published content served to frontends with SEO meta (usePageSeo/useSeoMeta)
         ↓
Analytics: views/likes counters on the content document
```

### 5. **Financial Reporting Flow**

```
Orders paid / POs paid / manual entries
  → PaymentTransaction records (type in|out)
         ↓
GET /api/v1/admin/finance/reports/* (date range, partner, category filters)
         ↓
Aggregations: revenue, expenses, P&L, top products, top debtors,
debt details, inventory value, partner transactions
         ↓
Dashboard (GET /api/v1/admin/dashboard) or export
```

---

## Key Services & Business Logic

All 27 services live in `server/services/` and are exported as singletons.

| Service | Responsibility |
|---------|----------------|
| `auth.service.ts` | JWT issue/verify/refresh, permission checks, root checks |
| `user.service.ts` | login/register, bcrypt hashing, user cache |
| `session.service.ts` | device sessions, IP tracking, multi-device limits |
| `route.service.ts` | system route registry + permission resolution |
| `config.service.ts` | system config with RAM cache and defaults |
| `history.service.ts` | per-entity audit history (dedicated history DB) |
| `commerce.service.ts` | order create/update/cancel/return, POS, metrics |
| `inventory.service.ts` | reserve/release/modify stock, sync totals, audit |
| `purchaseOrder.service.ts` | PO lifecycle and goods receipt |
| `customer.service.ts` | customer profiles, segments, loyalty metrics |
| `payment.service.ts` | mock payment link creation + webhook processing |
| `transaction.service.ts` | ledger entries (income/expense) |
| `financeReport.service.ts` | P&L, revenue, debtors, inventory value reports |
| `content.service.ts` | posts/pages/categories, slugs, publishing |
| `attributes.service.ts` | attributes/options catalog |
| `keywords.service.ts` | keyword/tag management |
| `import.service.ts` | bulk import helpers |
| `notification.service.ts` | orchestrates notification providers + push |
| `notification.firebase.service.ts` | FCM delivery |
| `notification.mongodb.service.ts` | DB-backed notification delivery |
| `inbox.service.ts` | in-app inbox (list/read/delete) |
| `push.service.ts` | Web Push (VAPID) delivery |
| `cloudinary.service.ts` | folders/files listing, signatures, delete |
| `google.service.ts` | Google OAuth token lifecycle for connect providers |
| `mail.service.ts` | Gmail API client (list/read/send/trash) |
| `dashboard.service.ts` | dashboard aggregates |
| `hr.service.ts` | staff, salary, payroll, attendance |

### Inventory Service Operations
```
reserveStock()       # on order creation: quantityReserved++
releaseStock()       # on order cancellation: quantityReserved--
modifyStock()        # inbound/outbound/adjustment/return with audit record
syncTotalStock()     # aggregate warehouse quantities → Item.stock / reserved
checkAvailability()  # sufficient on-hand minus reserved
trackTransaction()   # write InventoryTransaction audit row
```

### Permission Resolution
```
User → Role → allowedRoutes[] → permission strings
        e.g. "GET:/admin/orders", "POST:/admin/orders", "PATCH:/admin/users/:id"

server/middleware/1.auth.ts:
  1. extract token (Authorization header or auth cookie)
  2. verify JWT signature + expiry, attach user
  3. resolve role permissions
  4. match request method + path (exact, :param, * wildcard)
  5. allow → handler, else → 403
```

---

## Integration Points

### 1. **Cloudinary (media storage)**
```env
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CLOUDINARY_UPLOAD_PRESET=...
CLOUDINARY_FOLDER=...
```
- Media library endpoints under `/api/v1/admin/media/cloudinary/*`
  (signature, folders, files, rename, delete)
- Stores images on `Item.thumbnail`, `Item.variants[].thumbnail`,
  `Content.thumbnail`, user avatars, galleries
- Client uploads with a server-issued signature, then saves the returned URL

### 2. **Payment Gateway (mock implementation)**
> **Verified:** there is **no real Momo/Stripe integration** in the codebase.
> `paymentService.createPaymentUrl()` generates a mock payment URL
> (`https://payment-gateway-mock.com/pay/{transactionId}`) with a 15-minute
> expiry, and `processWebhook()` accepts a gateway callback (signature
> verification is stubbed). Momo/Stripe appear only in code comments as
> placeholders for a future real gateway.

```
1. Order created → paymentService.createPaymentUrl(order, method)
2. Payment row stored (code PMT-YYMM-#####, status: pending)
3. Gateway (or mock) calls POST /api/v1/admin/finance/payments/webhook
4. Service matches gatewayTransactionId → status success|failed
5. On success: PaymentTransaction ledger entry + Order.paymentStatus = paid
6. On failure: high-priority payment-failed notification to the customer
```
Manual methods (cash, bank transfer) are confirmed by staff through the
admin/commerce order payment endpoints - no gateway involved.

### 3. **Email via Gmail API (Google connect provider)**
- No SMTP/nodemailer usage. `mail.service.ts` uses the Gmail REST API with an
  access token from `google.service.ts`.
- Connect flow: `/api/v1/admin/settings/connect/{id}/auth|callback|token`
- Mailbox UI/endpoints: `/api/v1/admin/settings/mail` (list, read, send, delete)
- Env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`

### 4. **Web Push (PWA)**
```env
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@example.com
```
Subscription endpoints: `POST /api/v1/notify/subscribe` /
`unsubscribe`; delivery via `push.service.ts` and worker `public/push-sw.js`.

### 5. **Firebase Cloud Messaging**
`notification.firebase.service.ts` + `POST /api/auth/profile/fcm-token`.
Env keys: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`,
`FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_STORAGE_BUCKET`,
`FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`.
Provider selection: `notification_provider` = `firebase` | `mongodb`.

### 6. **Cloudflare Turnstile (bot protection)**
`POST /api/v1/public/checkout` verifies a Turnstile token against
`https://challenges.cloudflare.com/turnstile/v0/siteverify` using
`TURNSTILE_SECRET_KEY` (falls back to Cloudflare's test key when unset).

### 7. **Companion site / revalidation**
- `WEBSITE_URL` - separate frontend website (default `http://localhost:3001`)
- `REVALIDATE_SECRET` - shared secret for content revalidation callbacks
- `PUBLIC_API_BASE` (default `/api`), `PUBLIC_CMS_URL`

---

## Workflows & Processes

### 1. **Complete Order Processing Workflow**

```
STEP 1: ORDER CREATION
  Input: customer, items, channel (admin|portal|pos)
  Process:
    - validate items exist and stock is sufficient
    - snapshot items (name, sku, price, attributes, thumbnail)
    - subtotal → discount → shipping fee → total
    - reserve inventory (quantityReserved)
  Output: Order (orderStatus: pending, paymentStatus: unpaid)
  Side effects: notification to staff/customer (config-gated)

STEP 2: ORDER CONFIRMATION
  POST /api/v1/admin/commerce/orders/{id}/confirm
  Output: Order (orderStatus: confirmed) + customer notification

STEP 3: PAYMENT
  Option A - Online (mock gateway):
    - paymentService.createPaymentUrl() → Payment (pending, 15 min expiry)
    - webhook updates Payment → success|failed
    - success: ledger entry, paymentStatus → paid, customer metrics updated
  Option B - Cash / bank transfer:
    - staff records the payment manually, paymentStatus → paid
  Output: Payment (status: success) + PaymentTransaction

STEP 4: FULFILLMENT
  POST .../orders/{id}/ship  (and/or update-status)
  Output: Order (orderStatus: shipped|processing) + tracking note

STEP 5: DELIVERY
  PATCH .../orders/{id}/update-status → delivered
  Side effects: customer metrics (totalOrders, totalSpent, lastOrderAt),
  loyalty points

STEP 6: RETURN / REFUND (optional)
  POST /api/v1/admin/commerce/orders/return
  Process: validate eligibility → reverse items → restore inventory →
  create offsetting ledger entry
  Output: order/payment updated, InventoryTransaction (type: return)
```

### 2. **Inventory Replenishment Workflow**

```
STEP 1: LOW STOCK DETECTION
  stock < lowStockThreshold → notification (NotificationTask / service)

STEP 2: CREATE PURCHASE ORDER
  POST /api/v1/admin/inventory/purchase-orders  (status: draft)
  - supplier, destination warehouse, items with orderedQuantity, expected date

STEP 3: CONFIRM & SEND
  PUT .../purchase-orders/{id} → status: confirmed (+ supplier notification)

STEP 4: GOODS RECEIPT
  - receive quantities per item, scan IMEI/serials, reconcile discrepancies
  - PUT .../purchase-orders/{id} → partially_received | received

STEP 5: STOCK UPDATE
  POST /api/v1/admin/inventory/stock
  - InventoryTransaction (inbound, source: purchase_order)
  - quantityOnHand updated, Item.stock re-synced, low-stock cleared

STEP 6: PAYMENT & RECONCILIATION
  - match supplier invoice to PO
  - create PaymentTransaction (type: out, source: purchase_order)
  - update PO paymentStatus (unpaid → partial → paid)
```

### 3. **User Access Control Workflow**

```
REQUEST with Authorization: Bearer <token> (or auth cookie)
   ↓
server/middleware/0.mongodb.ts → ensure DB connection
   ↓
server/middleware/1.auth.ts
   - decode JWT, verify signature + expiry
   - load user (+ cache) and role
   - flatten Role.allowedRoutes → permission strings
   ↓
MATCH request "METHOD:/path" against permissions
   - exact match, :param segments, * wildcards
   - match → handler; no match → 403
   ↓
HANDLER runs service logic; history/audit rows recorded per entity
```

### 4. **Content Publishing Workflow**

```
STEP 1: DRAFT        POST /api/v1/admin/content/posts (status: draft)
STEP 2: EDIT         PUT  /api/v1/admin/content/posts/{id}
                     - localized fields, media upload (Cloudinary), SEO fields
STEP 3: PUBLISH      PATCH ... → status: published | scheduled (+ publishedAt)
STEP 4: SERVE        frontends read content and apply useSeoMeta
                     (title, ogTitle, robots per locale)
STEP 5: ANALYTICS    views/likes counters maintained on the document
```

---

## Scalability Considerations

### Horizontal Scaling
- The API is **stateless** (JWT access/refresh, no server-side session store), so
  multiple Nitro instances can run behind a load balancer
- Client-side rendering (`ssr: false`) keeps SSR load off the API tier
- Per-request DB connection handling is centralized in `0.mongodb.ts`, so new
  instances need no extra wiring

### Database Scaling
- Compound and unique indexes (see [Database Indexes](#database-indexes-performance))
- Cursor-based pagination avoids large skips on big collections
- Audit/history data can be isolated in a separate MongoDB
  (`MONGODB_HISTORY_URI`) to keep the primary DB lean
- Notifications optionally use their own DB (`MONGODB_NOTIFICATION_URI`)
- Natural scale-out path: read replicas for reporting aggregates, sharding for
  high-volume collections (`orders`, `inventory_transactions`, `notifications`)

### Caching Strategy
- `configService` caches system config in RAM (reload-on-write)
- `user.service` caches user lookups for permission checks
- Pinia stores cache list/detail responses client-side (with persisted state)
- Cloudinary CDN serves and transforms all images
- `route_load_mode` config controls how route permissions are loaded (static)

### Async / Decoupled Work
- Webhook-driven payment confirmation (gateway → `/finance/payments/webhook`)
- `NotificationTask` records for scheduled/conditional alerts
- `POST /api/v1/root/recalc` for batch recomputation utilities
- Push delivery (Web Push/FCM) is fire-and-forget relative to request handling

---

## Deployment Architecture

### Development Environment
```
pnpm dev            # Nuxt dev server (default http://localhost:3000)
pnpm dev:https      # same, HTTPS via bundled mkcert certificates
pnpm dev:vercel     # vercel dev (serverless emulation)

- Vite dev bundler with HMR (not Webpack)
- API served by the same Nitro server under /api (no separate API port/proxy)
- WEBSITE_URL may point at a companion frontend on :3001
```

### Build & Run Presets
```
pnpm build                 # default Nuxt build (.output)
pnpm build:node-server     # node-server preset → pnpm run:local
pnpm build:vercel          # Vercel preset
pnpm deploy:vercel         # deploy prebuilt output
pnpm generate              # static generation
```

### Production Topology
```
Vercel
├─ Static assets (JS/CSS/icons) served from CDN
├─ Nitro API as serverless functions (vercel preset)
└─ Environment variables from project settings (.env keys below)

MongoDB
├─ Primary DB (MONGODB_URI / MONGODB_NAME)
├─ History DB (MONGODB_HISTORY_URI / MONGODB_HISTORY_NAME)
└─ Notification DB (MONGODB_NOTIFICATION_URI, optional)

Media
└─ Cloudinary (delivery CDN + on-the-fly transforms)

External
├─ Google OAuth (connect provider / Gmail API)
├─ Firebase (FCM push)
├─ Cloudflare Turnstile (public checkout)
└─ Web Push (VAPID)
```

### Operational Notes
- `postinstall: nuxt prepare`; `prebuild` clears caches (rimraf of
  `.nuxt .vercel .output`, etc.)
- `REVALIDATE_SECRET` protects revalidation callbacks from the companion site
- No Docker/PM2 configuration exists in this repository; the supported targets
  are Vercel and plain Node (`node .output/server/index.mjs`)

---

## Configuration & Settings

### Environment Variables (from `.env.example`)
```env
# Runtime
NODE_ENV=development|production

# Database
MONGODB_URI=mongodb://localhost:27017
MONGODB_NAME=nuxt4-cms
MONGODB_HISTORY_URI=...
MONGODB_HISTORY_NAME=...
MONGODB_NOTIFICATION_URI=...

# JWT (runtimeConfig; system config can override expiry)
JWT_SECRET=<secret>
JWT_REFRESH_SECRET=<secret>
JWT_EXPIRE=1h
JWT_REFRESH_EXPIRE=7d          # fallback; system config default is 30d

# Encryption (AES-256-GCM symmetric encryption for TOTP secrets, carrier credentials)
CONFIG_ENCRYPTION_KEY=<secret>

# Sites
WEBSITE_URL=http://localhost:3001   # companion frontend
PUBLIC_API_BASE=/api
PUBLIC_CMS_URL=...
REVALIDATE_SECRET=<secret>

# Cloudinary
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
CLOUDINARY_UPLOAD_PRESET=...
CLOUDINARY_FOLDER=...

# Google OAuth (connect providers / Gmail)
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=...

# Web Push
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@example.com

# Firebase (FCM)
FIREBASE_PROJECT_ID=...  FIREBASE_CLIENT_EMAIL=...  FIREBASE_PRIVATE_KEY=...
FIREBASE_API_KEY=...     FIREBASE_AUTH_DOMAIN=...   FIREBASE_STORAGE_BUCKET=...
FIREBASE_MESSAGING_SENDER_ID=...  FIREBASE_APP_ID=...  FIREBASE_MEASUREMENT_ID=...

# Bot protection
TURNSTILE_SECRET_KEY=...

# PWA branding
PWA_ID=...  PWA_NAME=...  PWA_SHORT_NAME=...  PWA_DESCRIPTION=...
PWA_THEME_COLOR=...  PWA_BG_COLOR=...
```
> There are **no** payment-gateway environment variables (no Stripe/Momo keys)
> - payment processing is the in-code mock described above.

### System Configuration (database-driven)

Accessible via `useSystemConfig()` (client) and
`GET|POST /api/v1/admin/system/config` (admin). Defaults live in
`config.service.ts`; each key is registered with a group/subgroup. Groups:

| Group | Examples |
|-------|----------|
| `branding` | site_name, site_icon, site_favicon, site_description, site_footer_text, keywords, copyright |
| `system` | route_load_mode, maintenance/feature switches |
| `security` | jwt_expire (`1h`), jwt_refresh_expire (`30d`), password_reset policy |
| `Finance` | default_currency (VND), currency_display, thousand/decimal separators |
| `Date & Time` | date_format (`dd/MM/yyyy`), time_format (`HH:mm`), timezone (`Asia/Ho_Chi_Minh`) |
| `localization` | content_locales (`['vi','en']`), content_locale (`vi`) |
| `provider` / `notifications` | notification_enabled, notification_push_enabled, notification_db_enabled, notification_provider (`firebase`\|`mongodb`) |
| `Cloudinary` / `Google` / `storage` | integration credentials mirrored from env |
| `SEO`, `Products`, `Frontend`, `General` | misc behavior switches |

### Permission Model
```json
Role.allowedRoutes: [
  {
    "_id": "route-id",
    "path": "/admin/orders",
    "permissions": [
      "GET:/admin/orders",
      "GET:/admin/orders/:id",
      "POST:/admin/orders",
      "PATCH:/admin/orders/:id"
    ]
  }
]
```
Patterns: `GET:/admin/orders` (exact), `GET:/admin/orders/:id` (parameter),
`GET:/admin/orders/*` (wildcard), `ALL:/admin/orders` (all methods).

**Seeded roles** (13): `ROOT`, `ADMIN`, `MANAGER`, `CONTENT_APPROVER`,
`CONTENT_EDITOR`, `CONTENT_WRITER`, `PRODUCT_MANAGER`, `SALES_STAFF`,
`WAREHOUSE_MANAGER`, `ACCOUNTANT`, `HR_MANAGER`, `CUSTOMER`, `SUPPLIER`.
Root user (`isRoot`) bypasses permission checks.

---

## Technology Stack Summary

| Layer | Technology | Version (package.json) |
|-------|-----------|------------------------|
| Framework | Nuxt 4 (SPA, `ssr: false`) | `nuxt ^4.4.2` |
| UI | Vue 3, @nuxt/ui, Tailwind CSS | `vue ^3.5.30`, `@nuxt/ui ^4.5.1`, `tailwindcss ^4.2.1` |
| State | Pinia + persisted state | `@pinia/nuxt ^0.11.3`, `pinia-plugin-persistedstate 4.7.1` |
| i18n | @nuxtjs/i18n (en, vi) | `^10.2.3` |
| Icons | Iconify (lucide, simple-icons) | `@iconify-json/lucide ^1.2.98` |
| Editors | Tiptap, TinyMCE | `@tiptap/* ^3.20.3`, `tinymce ^8.3.2` |
| HTTP | Nuxt `$fetch` / H3 handlers | - |
| Server runtime | Nitro (Node.js) | bundled with Nuxt |
| Database | MongoDB + Mongoose | `mongoose ^9.3.0` |
| Auth | JWT + bcrypt | `jsonwebtoken ^9.0.3`, `bcrypt ^5.1.1` |
| Validation | Zod | `zod ^4.3.6` |
| Media | Cloudinary + @nuxt/image | `cloudinary ^2.9.0`, `@nuxt/image ^2.0.0` |
| Push | Web Push, Firebase | `web-push ^3.6.7`, `firebase ^12.11.0`, `firebase-admin ^13.7.0` |
| PWA | @vite-pwa/nuxt | `^1.1.1` |
| Device | @nuxtjs/device, ua-parser-js | `4.0.0`, `^2.0.9` |
| Barcode/QR | jsbarcode, easyqrcodejs, vue-qrcode-reader | `^3.12.3`, `^4.6.2`, `^5.7.3` |
| Hosting | Vercel functions/blob | `@vercel/functions ^3.4.3`, `@vercel/blob ^2.3.1` |
| Project version | package.json `version` | **1.2.10** |

> `@nuxtjs/robots` and `@nuxtjs/sitemap` are listed in `devDependencies` but are
> **not registered** in `nuxt.config.ts` `modules`, so no sitemap/robots.txt is
> generated by the app; robots directives are emitted as `<meta name="robots">`
> via `useSeoMeta`.

---

## Related Documentation

- [../README.md](../README.md) - project overview & setup
- [INDEX.md](INDEX.md) - documentation hub
- [API_REFERENCE.md](API_REFERENCE.md) - endpoint reference
- [QUICK_REFERENCE.md](QUICK_REFERENCE.md) - enums, patterns, commands
- [ENVIRONMENT.md](ENVIRONMENT.md) - environment variables & defaults
- [AUTH_SESSIONS.md](AUTH_SESSIONS.md) - auth, tokens, sessions, RBAC
- [CONNECT_PROVIDERS.md](CONNECT_PROVIDERS.md) - Google / Cloudinary connect
- [NOTIFICATIONS.md](NOTIFICATIONS.md) - in-app + Web Push + Firebase
- [PWA.md](PWA.md) - PWA & service worker
- [DEPLOYMENT.md](DEPLOYMENT.md) - Vercel & Node deployment

**Module docs** (`docs/modules/`):
- [modules/SYSTEM_MODULE.md](modules/SYSTEM_MODULE.md) - users, roles, routes, config, menus
- [modules/CATALOG_MODULE.md](modules/CATALOG_MODULE.md) - products, categories, attributes, pricing
- [modules/COMMERCE_MODULE.md](modules/COMMERCE_MODULE.md) - customers, segments, orders
- [modules/INVENTORY_MODULE.md](modules/INVENTORY_MODULE.md) - stock, warehouses, serials
- [modules/INBOUND_WORKFLOW.md](modules/INBOUND_WORKFLOW.md) - suppliers, purchase orders, goods receipt
- [modules/ORDER_WORKFLOW.md](modules/ORDER_WORKFLOW.md) - order lifecycle

---

## Summary

This platform provides:

1. **Multi-domain management** - content, products, orders, inventory, finance, HR in one system
2. **Enterprise controls** - RBAC with path+method permissions, audit history, multi-device sessions
3. **Layered architecture** - presentation → composables/stores → Nitro API → services → Mongoose models
4. **Scalable data tier** - indexed MongoDB, cursor pagination, isolated history/notification DBs
5. **Commerce ready** - order lifecycle, POS, mock-gateway payments with webhook processing, stock reservation
6. **Rich integrations** - Cloudinary, Google/Gmail connect, Firebase + Web Push, Turnstile
7. **SEO & i18n** - localized content, per-record robots directives, en/vi locales
8. **Progressive** - PWA with manifest, service worker and push support

The system is production-ready with validation (Zod), consistent response
contracts, audit trails and JWT-based security across all API groups.





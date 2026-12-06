# Upgrade Plan & Technical Specification for AI Coding Agent
> Target version: Nuxt4 CMS v1.3.0  
> Specification Date: 2026-10-19  
> Scope: (1) Reconcile existing documentation discrepancies, (2) Quotation Module, (3) Carrier Shipping Integration Module, (4) Update all `docs/*.md` to reflect real code.

---

## 0. Mandatory Architectural Principles (AI Agent Guardrails)

Before implementing code or editing documentation, the AI Agent must strictly comply with core project standards:
1. **Package Manager**: Use ONLY `pnpm` (`pnpm@10.32.1`), never `npm`.
2. **5-Layer Architecture & Separation of Concerns**:
   - **Pinia Store (`app/stores/*.ts`)**: Use Setup Store syntax (`defineStore('name', () => { ... })`). Holds only reactive state (`ref`, `reactive`), cursor pagination (`cursor`, `limit`, `canLoadMore`), and setter/reset functions; **never make API calls inside stores**.
   - **Composable (`app/composables/<domain>/*.ts`)**: Orchestrates API requests using `$fetch('/api/...')`, handles errors, triggers user notifications/toasts, and mutates Pinia stores.
   - **Component & Page (`app/components/`, `app/pages/`)**: Renders data from stores and composables, captures user interaction events (`ssr: false`).
   - **API Handler (`server/api/**/*.ts`)**: Follows Nitro file-based routing (`index.get.ts`, `index.post.ts`, `list.post.ts`, `[id]/index.put.ts`...), validates incoming request payloads with Zod (`shared/schemas/*.ts`), delegates business logic to domain services, and returns standardized `{ success: true, data, message }` responses.
   - **Service & Model (`server/services/*.ts`, `server/models/*.ts`)**: Executes MongoDB transactions, generates monotonic codes via `generateCodeCounter()`, logs audit trails via `historyService`, and sends notifications via `notificationService`.
3. **Role-Based Access Control (RBAC)**:
   - Centralized authentication and permission checks for `METHOD:/api/path` under `/api/v1/admin/*` are enforced in `server/middleware/1.auth.ts` based on `Role.allowedRoutes` (`SystemRoute.permissions`).
   - Customer routes under `/api/v1/customer/*` pass through middleware and verify `event.context.user` (and matching `user.customerId`) at the beginning of the handler.
   - Public webhook routes reside under `/api/v1/public/*` to bypass JWT authentication middleware.
4. **Documentation Guidelines (`docs/*.md`)**:
   - Every documentation file must feature `> Last verified against code: YYYY-MM-DD` immediately below the H1 heading.
   - Only document endpoints, enums, schemas, and features that exist in the active codebase.
   - Maintain cross-reference links in `docs/INDEX.md` and `docs/API_REFERENCE.md`.
   - All documentation must be written in English.

---

## Task 1: Reconcile Discrepancies Across Existing Documentation

Reconcile inconsistencies and outdated statistics across existing documentation:
- **`docs/QUICK_REFERENCE.md` & `docs/ARCHITECTURE.md`**:
  - Update actual counts: 364 API handlers (24 under `/api/auth/*`, 340 under `/api/v1/*`), 43 Mongoose models (including `WebAuthnCredential`, `Quotation`, `ShippingCarrier`, `Shipment`), 66 composables (including `usePasskey.ts`, `useAdminQuotation.ts`, `useCustomerQuotation.ts`, `useShipping.ts`).
  - In `QUICK_REFERENCE.md` (§2, §3): Document public routes bypassing token checks in `1.auth.ts` (`/api/auth/totp/login`, `/api/auth/passkey/login/start`, `/api/auth/passkey/login/finish`, `/api/v1/public/*`).
  - In `ARCHITECTURE.md`: Synchronize enums with `shared/utils/constants.ts` (`ORDER_STATUSES`, `PURCHASE_ORDER_STATUSES`, `INVENTORY_TRANSACTION_TYPES`, `Item.type`, `Item.status`).
- **`docs/modules/SYSTEM_MODULE.md`**:
  - Reflect 24 auth endpoints under `/api/auth/*` in the overview table and detail TOTP/Passkey login routes.
- **`docs/DEPLOYMENT.md` & `docs/ARCHITECTURE.md`**:
  - Document the `CONFIG_ENCRYPTION_KEY` environment variable (used for AES-256-GCM encryption in `server/modules/totp/encryption.ts`).

---

## Task 2: Implement Quotation Module

### 2.1. Constants & Types (`shared/utils/constants.ts` & `shared/types/commerce/Quotation.d.ts`)
- Added enum `QUOTATION_STATUSES` in `shared/utils/constants.ts` and re-exported `QUOTATION_STATUSES_ENUM` in `server/models/Schemas.ts`:
  ```ts
  export const QUOTATION_STATUSES = [
    'draft',               // Draft (composed by Customer or Admin)
    'submitted',           // Customer submitted RFQ -> Awaiting Admin review
    'quoted',              // Admin sent formal quote -> Awaiting Customer feedback
    'revision_requested',  // Customer requested changes (quantities, target price) -> Awaiting Admin revision
    'confirmed',           // Agreed by both parties -> Ready for order conversion
    'converted',           // Converted to official Order
    'rejected',            // Rejected by Admin or Customer
    'expired',             // Expired past validUntil date
    'cancelled'            // Cancelled
  ] as const;
  ```

### 2.2. Mongoose Model (`server/models/Quotation.ts`)
- **Collection**: `quotations`
- **Core Fields**:
  - `code`: String (unique, auto-generated via `generateCodeCounter('QUO', 'quotations', 'YYMM', 4)`).
  - `version`: Number (default 1, increments on revision requests or re-quotes).
  - `customerId`: ObjectId (ref `customers`, indexed).
  - `userId`: ObjectId (ref `users`, creator).
  - `assignedStaffId`: ObjectId (ref `users`, staff in charge).
  - `channel`: `'admin' | 'portal'` (default `'admin'`).
  - `status`: enum `QUOTATION_STATUSES_ENUM` (default `'draft'`, indexed).
  - `validUntil`: Number (epoch ms).
  - `warehouseId`: ObjectId (ref `warehouses`).
  - `convertedOrderId`: ObjectId (ref `orders`, default null).
  - `items`: Sub-document array:
    - `itemId` (ObjectId, ref `items`, required), `variantId` (ObjectId | null), `supplierId` (ObjectId | null, ref `suppliers`).
    - Snapshot: `itemName`, `sku`, `attributes`, `thumbnail`, `uom`.
    - Pricing & Quantities:
      - `importPrice`: Number (default 0) — **ADMIN ONLY**.
      - `basePrice`: Number (catalog price).
      - `quotedPrice`: Number (price quoted to customer, default equals `basePrice`).
      - `requestedPrice`: Number | null (customer target price).
      - `quantity`: Number (min 1).
      - `note`: String.
  - Financial Aggregates:
    - `itemsPrice`: `Σ quotedPrice * quantity`.
    - `discountAmount`: Number.
    - `shippingFee`: Number.
    - `totalAmount`: `itemsPrice + shippingFee - discountAmount`.
    - `estimatedCost`: `Σ importPrice * quantity` — **ADMIN ONLY**.
    - `estimatedProfit`: `totalAmount - estimatedCost` — **ADMIN ONLY**.
  - `shippingAddress`: `ShippingAddressSchema`.
  - `customerNote`, `adminNote`, `internalNote` (**ADMIN ONLY**).
  - `isDeleted`: Boolean, `deletedAt`: Number | null, `history`: `[ChangeData]`.

### 2.3. Turn-Based Negotiation & Data Sanitization
Implemented in `server/services/quotation.service.ts`:
- **Data Sanitization**:
  - Helper `sanitizeForCustomer(quotation)` strips: `estimatedCost`, `estimatedProfit`, `internalNote`, `items[].importPrice`, `items[].supplierId`.
  - Applied to all customer endpoints under `/api/v1/customer/quotations/*`.
- **State Machine & Role Enforcement**:
  - **Customer Portal**:
    - Creation: Sets `status = 'draft'` or `'submitted'`. `quotedPrice` initialized to item `basePrice`; `importPrice` fetched behind the scenes for administrative analysis.
    - Editable only when `status === 'draft'`.
    - When `status === 'quoted'`: Customer can perform `action: 'confirm'` (locks quotation, notifies admin) or `action: 'request_revision'` (modifies requested prices, quantities, notes, increments `version`, changes status to `'revision_requested'`).
  - **Admin**:
    - Creation: Sets `status = 'draft'` or `'quoted'`.
    - Send Quote (`action: 'send_quote'`): Admin adjusts `supplierId`, `importPrice`, `quotedPrice`, `quantity`, `discountAmount`, `shippingFee`, `adminNote`, increments `version`, updates status to `'quoted'`, and notifies customer.
    - Order Conversion (`action: 'convert'`): Executable when `status === 'confirmed'`. Creates `Order` with item prices matching `quotedPrice`, reserves inventory via `inventoryService.reserveStock()`, and updates quotation to `converted`.

### 2.4. Endpoints Implemented (11 Routes)
- **Admin Endpoints (`/api/v1/admin/commerce/quotations/*`)**:
  - `GET /api/v1/admin/commerce/quotations` (`index.get.ts`)
  - `POST /api/v1/admin/commerce/quotations/list` (`list.post.ts`)
  - `POST /api/v1/admin/commerce/quotations` (`index.post.ts`)
  - `GET /api/v1/admin/commerce/quotations/[id]` (`[id]/index.get.ts`)
  - `PUT /api/v1/admin/commerce/quotations/[id]` (`[id]/index.put.ts`)
  - `POST /api/v1/admin/commerce/quotations/[id]/convert` (`[id]/convert.post.ts`)
  - `GET /api/v1/admin/commerce/quotations/[id]/history` (`[id]/history.get.ts`)
  - `POST /api/v1/admin/commerce/quotations/product-search` (`product-search.post.ts`)
- **Customer Endpoints (`/api/v1/customer/quotations/*`)**:
  - `GET /api/v1/customer/quotations` (`index.get.ts`)
  - `POST /api/v1/customer/quotations` (`index.post.ts`)
  - `GET /api/v1/customer/quotations/[id]` (`[id]/index.get.ts`)
  - `PUT /api/v1/customer/quotations/[id]` (`[id]/index.put.ts`)

---

## Task 3: Implement Shipping & Carrier Integration Module

### 3.1. Schemas & Models (`ShippingCarrier.ts` & `Shipment.ts`)
- **Constants in `shared/utils/constants.ts`**:
  ```ts
  export const SHIPPING_CARRIERS = ['viettel_post', 'vnpost', 'spx_express', 'manual'] as const;
  export const SHIPMENT_STATUSES = [
    'ready_to_pick', 'picking', 'picked', 'in_transit',
    'out_for_delivery', 'delivered', 'delivery_failed',
    'returning', 'returned', 'cancelled'
  ] as const;
  ```
- **Carrier Model `server/models/ShippingCarrier.ts` (Collection: `shipping_carriers`)**:
  - Encrypted credentials via AES-256-GCM (`server/modules/totp/encryption.ts`).
  - Warehouse mappings (`warehouseMappings`) linking local warehouses to carrier store locations.
- **Shipment Model `server/models/Shipment.ts` (Collection: `shipments`)**:
  - Tracks `orderId`, `orderCode`, `carrierCode`, `trackingNumber`, `status`, `trackingLogs`, `codAmount`, `shippingFee`, `currentLocation`.

### 3.2. Adapter Architecture (`server/modules/shipping/`)
- `types.ts`: `IShippingAdapter` interface.
- `address-mapper.ts`: Standardizes addresses to carrier division codes.
- `adapters/viettelpost.adapter.ts`: Viettel Post v2 integration.
- `adapters/vnpost.adapter.ts`: Vietnam Post integration.
- `adapters/spx.adapter.ts`: SPX Express Open API integration.
- `registry.ts`: Carrier adapter resolver.
- `server/services/shipping.service.ts`: Rate queries, shipment creation, tracking sync with 10-minute cache, and webhook management.

### 3.3. Order Fulfillment & Manual Delivery Flexibility
- **Manual / Self-Managed Delivery**: Selecting a third-party carrier is **not mandatory** during order creation or shipment fulfillment.
- In `POST /api/v1/admin/commerce/orders/[id]/ship`:
  - When fulfilling via integrated carrier (`viettel_post`, `vnpost`, `spx_express`): Dispatches shipment via carrier API, records tracking number and label URL, releases stock, updates order status to `shipped`.
  - When fulfilling manually (`carrierCode: 'manual'`): Supports custom delivery provider name (e.g., "Internal Courier", "Local Bus Service", "Direct Pickup"), creates internal `Shipment` record, releases stock, and updates order status to `shipped` without external API dependencies.

### 3.4. Endpoints Implemented (11 Routes)
- **Carrier Configuration (Admin)**: 5 routes (`/api/v1/admin/settings/shipping/*`)
- **Shipments & Rates (Admin)**: 4 routes (`/api/v1/admin/shipping/*`)
- **Customer Portal & Webhooks**: 2 routes (`/api/v1/customer/orders/[id]/tracking`, `/api/v1/public/shipping/webhook/[carrier]`)

---

## Task 4: Documentation Synchronization

- Created `docs/modules/QUOTATION_MODULE.md` (in English).
- Created `docs/modules/SHIPPING_MODULE.md` (in English).
- Updated `docs/INDEX.md`, `docs/API_REFERENCE.md`, `docs/ARCHITECTURE.md`, `docs/QUICK_REFERENCE.md`.
- Synchronized permissions in `server/data/system-routes/commerce.json` and `settings.json`.

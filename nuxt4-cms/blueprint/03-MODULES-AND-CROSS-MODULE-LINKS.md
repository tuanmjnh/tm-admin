# 03 — Domain Modules, Business Workflows & Cross-Module Links

> **Source Reference (`nuxt4-cms`)**: `server/services/*.ts` (29 services), `server/modules/{shipping,totp,webauthn}/*`, `server/api/v1/**`, `docs/modules/*.md`.
>
> **Target Goal (`tm-admin`)**: Document every business domain in `nuxt4-cms`, specify all cross-module data flows and state invariants, and define the exact `server/services/` extraction plan for `tm-admin`.

---

## 1. Domain Modules Inventory (12 Domains)

### 1.1. System, Access Control & Settings
- **`nuxt4-cms` Source**: `server/services/{auth,user,session,route,config,history}.service.ts`, `server/api/v1/admin/system/*`, `server/api/v1/admin/settings/*`, `server/api/v1/root/*`.
- **Capabilities**:
  - Account management (`root`, `admin`, `staff`, `customer`, `supplier`) + RBAC matrix (`14 modules × 5 actions`) + active device sessions (`UserSession`) + TOTP 2FA + WebAuthn Passkeys.
  - Strict separation of `Company` profile (brand name, legal tax code, multi-address, bank accounts, social links, logo/favicon) and `SystemConfig` (localization, date/time, multi-currency exchange rates, tax rules, document prefixes, default editor, `publishToWebsite` gate).
  - `ProviderConfig` (AES-256-GCM encrypted runtime for 19 AI + 9 Infra providers including Cloudinary, Cloudflare R2, S3, Google OAuth/Gmail/Drive/Sheets, SMTP, Resend, Brevo, VAPID, TM-Hub).
  - `AuditLog`/`History` (field-level diff tracking), `SystemData` reference dictionaries, `SystemMaintenance` (`dry_run_check`, `recalc_stock_status`, `ensure_base_docs`), `SeedStudio` (root/dev-gated).

### 1.2. Content, Menus, Media & SEO
- **`nuxt4-cms` Source**: `server/services/{content,attributes,keywords,cloudinary}.service.ts`, `server/api/v1/admin/{content,menu,media}/*`.
- **Capabilities**:
  - Multi-language `Post` (formats: `standard`, `gallery`, `video`, `audio`, `quote`, `link`, `dynamic`; lifecycle: `draft | scheduled | published | archived`), hierarchical `StaticPage` (parent-child, custom template), hierarchical `Category` (`ancestors[]`, `fullPath` computation), centralized `Keywords` & `Attribute` sync.
  - Hierarchical `MenuItem` builder with drag-and-drop nesting (`TreeMenu`), link target resolution (`page`, `post`, `category`, `product`, `custom`), and visibility rules (`public | auth | guest`).
  - `MediaAsset` manager supporting local/Cloudinary/R2/S3 storage, folder trees, signed upload signatures, rename, delete, and reuse via `MediaPickerModal`.
  - Automatic `Redirect` (301) creation on slug/`fullPath` changes + `TM-Site` cache-purge webhook.

### 1.3. Catalog / Products
- **`nuxt4-cms` Source**: `server/models/Item.ts`, `server/utils/supplierPricing.ts`, `server/services/import.service.ts`, `server/api/v1/admin/{products,attributes,keywords}/*`.
- **Capabilities**:
  - `simple` and `variable` products with centralized `Option` presets and `Attribute` pairs.
  - Per-variant `sku`, `barcode`, `price`, `compareAtPrice`, `costPrice`, `stock`, `reserved`, `thumbnail`.
  - Multi-supplier pricing matrix (`supplierPrices[]` with MOQ, lead time, preferred supplier flag, savings comparison, reorder-point suggestion from `server/utils/supplierPricing.ts`).
  - Price tiers (`priceTiers[]`), multi-locale SEO (`metaTitle`, `metaDescription`, `slugIndex`), Code128/EAN13/Code39 & QR label printing, bulk CSV/JSON/Google Sheets import with 3-step validation preview.

### 1.4. Commerce & POS
- **`nuxt4-cms` Source**: `server/services/commerce.service.ts`, `server/api/v1/admin/commerce/{orders,pos}/*`, `server/api/v1/public/commerce/checkout.post.ts`.
- **Capabilities**:
  - **POS Counter**: Fast product/variant/barcode/QR scan search, customer quick-pick/create, coupon/segment discount calculation, split/cash/transfer payment, instant stock deduction, receipt printing, `X-Idempotency-Key` duplicate-checkout protection.
  - **Order Lifecycle**: `pending → confirmed → shipping → completed` (or `cancelled`), partial/full returns (`returnOrder`), payment tracking (`unpaid | partial | paid | refunded`), multi-channel (`pos | website | wholesale | admin`).
  - **Promotions**: Percentage/fixed/free-shipping vouchers with validity window, min spend, max cap, usage limits, segment/category targeting.

### 1.5. Quotations & Document Templates
- **`nuxt4-cms` Source**: `server/services/quotation.service.ts`, `server/models/{Quotation,DocumentTemplate}.ts`, `server/api/v1/admin/commerce/quotations/*`.
- **Capabilities**:
  - Multi-round price negotiation (`draft → submitted → quoted ↔ revision_requested → confirmed → converted | rejected | expired | cancelled`).
  - Cost & margin preview (`estimatedCost`, `estimatedProfit`) strictly stripped by `sanitizeForCustomer()` in Customer Portal APIs.
  - One-click atomic **Convert to Order** (`POST /api/quotations/[id]/convert`) with CAS status lock + rollback protection.
  - Customizable `DocumentTemplate` print/PDF/Excel export (`exceljs` + `react-to-print`).

### 1.6. Shipping & Carrier Integration
- **`nuxt4-cms` Source**: `server/services/shipping.service.ts`, `server/modules/shipping/{types,registry,address-mapper}.ts`, `server/modules/shipping/adapters/{viettelpost,vnpost,spx}.adapter.ts`.
- **Capabilities**:
  - Pluggable carrier adapter registry (`viettel_post`, `vnpost`, `spx_express`, plus `manual` self-delivery) with AES-256-GCM encrypted credentials and per-warehouse sender mappings (`warehouseMappings[]`) + 63-province address mapper.
  - Real-time rate estimation (`POST /api/shipping/calculate`), waybill creation (`POST /api/shipping/shipments`), label printing, 10-minute throttled tracking sync, and HMAC-SHA256 + timestamp-replay-protected carrier webhooks (`POST /api/v1/webhooks/shipping/[carrierCode]`).

### 1.7. Inventory & Warehouses
- **`nuxt4-cms` Source**: `server/services/inventory.service.ts`, `server/models/{Inventory,InventoryTransaction,Warehouse,ItemSerial}.ts`, `server/api/v1/admin/inventory/*`.
- **Capabilities**:
  - Multi-warehouse materialized `Inventory` balances (`onHand`, `reserved`, `available`, `binLocation`, `lowStockThreshold`).
  - Manual import, export, damage/adjustment, and paired 2-way inter-warehouse transfer (`transfer_out` + `transfer_in`).
  - `ItemSerial` (IMEI / Serial Number) lifecycle tracking from Goods Receipt through Transfer to Order Sale / Warranty / Return.
  - Immutable `StockMovement` (`InventoryTransaction`) audit ledger.

### 1.8. Purchasing & Suppliers
- **`nuxt4-cms` Source**: `server/services/purchaseOrder.service.ts`, `server/models/{PurchaseOrder,Supplier}.ts`, `server/api/v1/admin/inventory/{purchase-orders,suppliers}/*`.
- **Capabilities**:
  - Supplier directory with supplied catalog items, ratings, and payable debt balance (`Supplier.debtBalance`).
  - Purchase Order lifecycle (`draft → ordered → receiving → partial → received | cancelled`).
  - Goods Receipt reconciliation (`POST /api/purchasing/[id]/receive`): per-line `receivedQuantity`, `rejectedQuantity`, and optional `imeiCodes[]`.

### 1.9. Customers & CRM
- **`nuxt4-cms` Source**: `server/services/customer.service.ts`, `server/models/{Customer,CustomerSegment}.ts`, `server/api/v1/admin/commerce/{customers,segments}/*`.
- **Capabilities**:
  - Customer profiles synchronized with portal `Account` (`role: 'customer'`), multiple shipping addresses, loyalty points, lifetime metrics (`totalOrders`, `totalSpent`, `lastOrderAt`), and `CustomerSegment` auto-tiering (`minSpent`, `minOrders`, default discount %).
  - Unified `Inquiry` inbox for contact, warranty, and wholesale quote requests from `/portal`, `/supplier`, and `TM-Site`.

### 1.10. Finance & Reporting
- **`nuxt4-cms` Source**: `server/services/{payment,transaction,financeReport}.service.ts`, `server/models/{Payment,PaymentTransaction}.ts`, `server/api/v1/admin/finance/*`.
- **Capabilities**:
  - Cashbook vouchers (`FinanceTransaction`: `in | out`, approval states, partner & source references).
  - Payment gateway attempts (`Payment`) + webhook reconciliation.
  - Financial & Operational Reports: P&L Statement (Revenue − COGS − OpEx), Revenue & Order Trends, Top Products, Inventory Valuation per Warehouse, Customer Receivables & Supplier Payables (`debts`), Partner Running Ledger (`partner-transactions`).

### 1.11. Human Resources
- **`nuxt4-cms` Source**: `server/services/hr.service.ts`, `server/models/{StaffProfile,SalaryConfig,Attendance,Payroll}.ts`, `server/api/v1/admin/hr/*`.
- **Capabilities**:
  - Staff directory linked to `Account` & `Warehouse`, work status (`probation | official | resigned`), salary configuration (`baseSalary`, `allowances[]`), daily `Attendance` check-in/out grid, and monthly `Payroll` calculation & disbursement.

### 1.12. Notifications, Portals & External APIs
- **`nuxt4-cms` Source**: `server/services/{notification,inbox,push,mail,dashboard}.service.ts`, `server/api/v1/{notify,customer,supplier,public}/*`.
- **Capabilities**:
  - In-app `Notification` inbox + `NotificationTask` targeting (`all`, `role`, `users`) + Web Push (VAPID) + optional Firebase FCM.
  - Dedicated `/portal` (Customer self-service: order tracking, quote review/negotiation, inquiry submission) and `/supplier` (Supplier self-service: PO tracking, supplied items, dispatch notices).
  - Versioned `/api/v1/public/*` (for `TM-Site`, gated by `publishToWebsite`), `/api/v1/service/*` (`X-Service-Key`), and `/api/v1/openapi` (OpenAPI 3.1 spec).

---

## 2. Critical Cross-Module Couplings & Data Flows

### 2.1. Order-to-Cash Flow (`Quotation` → `Order` → `Inventory` → `Shipping` → `Finance` → `Notification`)

```mermaid
sequenceDiagram
  autonumber
  participant Q as Quotation Service
  participant O as Order Service
  participant I as Inventory Service
  participant S as Shipping Service
  participant F as Finance Service
  participant C as Customer Service
  participant N as Notification Service

  Note over Q,O: Optional entry from Quotation (quotation.service.ts: convertToOrder)
  Q->>Q: CAS status claim (!converted -> converted)
  Q->>O: createOrder(source='quotation', items, warehouseId)

  Note over O,I: Step 1 - Order Creation (commerce.service.ts: createOrder / checkoutPos)
  O->>O: Check X-Idempotency-Key
  alt Channel == 'pos'
    O->>I: modifyStock(export, -qty) [Atomic available >= qty]
  else Channel == 'admin' | 'website' | 'wholesale'
    O->>I: reserveStock(+qty) [Atomic available >= qty]
  end
  O->>I: syncProductStockTotals(productId)
  alt Paid immediately (POS or prepaid)
    O->>F: createTransaction(type='in', category='sale', ref='Order')
  end
  O->>N: notifyCustomer & notifyAdmins(order_created)

  Note over O,S: Step 2 - Dispatch / Shipment (commerce.service.ts: shipOrder)
  O->>I: releaseReservation(-qty) + modifyStock(export, -qty)
  I->>I: Write StockMovement(export) + update ItemSerial -> sold
  O->>S: createShipment(carrierAdapter or manual)
  S->>O: Update Order.shippingInfo (trackingNumber, shipmentId)

  Note over S,F: Step 3 - Carrier Webhook / Delivery Completion (shipping.service.ts: handleCarrierWebhook)
  S->>S: Verify HMAC-SHA256 + timestamp replay window
  S->>O: If status=='delivered' & autoComplete -> completeOrder()
  O->>F: Auto-create final COD receipt FinanceTransaction(in) if unpaid
  O->>C: Recalculate metrics (totalOrders, totalSpent, loyaltyPoints, segment)
  O->>N: notifyCustomer(order_completed)
```

### 2.2. Procure-to-Pay Flow (`PurchaseOrder` → `Goods Receipt` → `Inventory` → `Product Pricing` → `Finance`)

```mermaid
flowchart TD
  PO["PurchaseOrder\n(draft -> ordered -> receiving)"] -->|"POST /api/purchasing/[id]/receive"| REC["Reconcile Lines\n(receivedQty, rejectedQty, imeiCodes[])"]
  REC --> INV["Inventory.findOneAndUpdate\n$inc: quantityOnHand += receivedQty"]
  INV --> LED["Write StockMovement\n(type: 'import', unitCost, ref: PO)"]
  REC --> SER["Bulk Insert ItemSerial\n(status: 'available', importPoId)"]
  REC --> PROD["Update Product / Variant\nlastImportPrice + supplierPrices[]\n+ syncProductStockTotals()"]
  REC --> FIN["Create Payable FinanceTransaction\n(type: 'out', status: 'pending', partner: Supplier)"]
  FIN --> SUP["Increment Supplier.debtBalance\n(Clamped >= 0 on settlement)"]
  PROD -->|"If available <= lowStockThreshold"| ALERT["Notify Admins\n(low_stock / restocked)"]
```

### 2.3. HR Payroll → Finance Cashbook Link (`nuxt4-cms/server/services/hr.service.ts`)
- Transitioning `Payroll.status` from `pending` → `paid` inside a MongoDB transaction atomically creates a `FinanceTransaction` (`type: 'out'`, `category: 'salary'`, `partnerType: 'Employee'`, `partnerId: staffId`, `referenceModel: 'Payroll'`, `referenceId: payrollId`, `status: 'completed'`) and links `payroll.financeTransactionId` to guarantee idempotency.

### 2.4. Order Cancellation & Return Rollback Invariants (`commerce.service.ts`)
- **Cancel before ship (`pending | confirmed`)**: Releases `Inventory.quantityReserved` (`$inc: { quantityReserved: -qty }`), sets `Order.status = 'cancelled'`, voids pending `Payment`, and restores redeemed `Promotion.usageCount`.
- **Cancel/Return after ship (`shipping | completed`)**: Writes `StockMovement(type: 'return_in')`, increments `Inventory.quantityOnHand`, reverts `ItemSerial.status = 'returned'`, creates refund `FinanceTransaction(type: 'out', category: 'refund')`, and decrements `Customer.metrics`.

### 2.5. Content / Product Slug Change → SEO Redirect & Website Cache Purge
- Pre-save / service update on `Post`, `StaticPage`, `Category`, or `Product` compares `previousFullPath` vs `nextFullPath` per enabled locale.
- If changed on a published item, upserts `{ oldPath, newPath, statusCode: 301 }` into `redirects` (removing any inverse `oldPath == nextFullPath` to prevent redirect loops).
- Triggers non-blocking `cacheBustService.purge(['content' | 'catalog', 'menus'])` via Next.js `after()`.

---

## 3. Service Layer Decomposition Plan (`tm-admin/server/services/`)

Move all inline DB/business logic out of `tm-admin/app/api/**/route.ts` into 14 modular service files matching `nuxt4-cms/server/services/`:

| Target Service File (`tm-admin`) | `nuxt4-cms` Equivalent | Replaces Inline Logic Currently Inside (`tm-admin`) |
|---|---|---|
| `server/services/order.service.ts` | `commerce.service.ts` | `app/api/orders/route.ts`, `app/api/orders/[id]/route.ts`, `app/api/v1/portal/my-orders/route.ts` |
| `server/services/quotation.service.ts` | `quotation.service.ts` | `app/api/quotations/route.ts`, `app/api/quotations/[id]/route.ts`, `app/api/quotations/[id]/convert/route.ts` |
| `server/services/inventory.service.ts` | `inventory.service.ts` | `app/api/inventory/movements/route.ts`, `app/api/inventory/balances/route.ts`, `app/api/products/[id]/stock/route.ts` |
| `server/services/purchasing.service.ts` | `purchaseOrder.service.ts` | `app/api/purchasing/route.ts`, `app/api/purchasing/[id]/route.ts`, `app/api/purchasing/[id]/receive/route.ts` |
| `server/services/shipping.service.ts` | `shipping.service.ts` | `app/api/shipping/**`, `app/api/v1/webhooks/shipping/[carrierCode]/route.ts` |
| `server/services/finance.service.ts` | `transaction.service.ts` + `payment.service.ts` | `app/api/finance/route.ts`, `app/api/finance/[id]/route.ts`, `app/api/finance/debts/route.ts`, `app/api/finance/payments/route.ts` |
| `server/services/financeReport.service.ts` | `financeReport.service.ts` | `app/api/analytics/dashboard/route.ts` + P&L / Debt / Inventory Valuation endpoints |
| `server/services/product.service.ts` | `import.service.ts` + product APIs | `app/api/products/route.ts`, `app/api/products/[id]/route.ts`, `app/api/v1/public/products/route.ts`, `app/api/v1/service/catalog/route.ts` |
| `server/services/content.service.ts` | `content.service.ts` + `attributes/keywords` | `app/api/posts/**`, `app/api/pages/**`, `app/api/categories/**`, `app/api/menus/**`, `app/api/v1/public/{pages,posts}/route.ts` |
| `server/services/customer.service.ts` | `customer.service.ts` | `app/api/customers/**`, `app/api/customer-segments/**`, `app/api/inquiries/**` |
| `server/services/hr.service.ts` | `hr.service.ts` | `app/api/staff/**`, `app/api/hr/attendances/route.ts`, `app/api/hr/payrolls/**` |
| `server/services/notification.service.ts` | `notification.service.ts` + `push/inbox` | `app/api/notifications/**` + Web Push (`web-push`) & FCM dispatch |
| `server/services/auth.service.ts` | `auth/user/session.service.ts` + `totp/webauthn` | `app/api/auth/**` + TOTP + WebAuthn + `UserSession` management |
| `server/services/cacheBust.service.ts` | `server/plugins/1.cacheBust.ts` | New `after()` webhook emitter for `TM-Site` cache invalidation |

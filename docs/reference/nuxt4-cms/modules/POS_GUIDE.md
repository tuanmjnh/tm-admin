# POS Guide (Point of Sale)

> Last verified against code: 2026-09-27

## Overview

The POS module provides a **counter-sale interface** for walk-in customers. It combines a product catalog search (with real-time stock per warehouse), a cart, and a one-step checkout that creates a completed order and deducts stock immediately — no reservation step.

**UI:** `app/pages/commerce/pos/index.vue`  
**Composable:** `app/composables/commerce/usePosSession.ts`  
**API:** `/api/v1/admin/commerce/pos/search` + `/api/v1/admin/commerce/pos/checkout`  
**Service:** `commerceService.checkoutPos()` in `server/services/commerce.service.ts`

**Related docs:** [COMMERCE_MODULE.md](COMMERCE_MODULE.md),
[ORDER_WORKFLOW.md](ORDER_WORKFLOW.md), [CATALOG_MODULE.md](CATALOG_MODULE.md),
[INVENTORY_MODULE.md](INVENTORY_MODULE.md), [../API_REFERENCE.md](../API_REFERENCE.md)

---

## 1. What POS does (end-to-end counter sale flow)

1. **Cashier opens** `/admin/commerce/pos` → loads warehouses & categories, defaults to first active warehouse
2. **Product search** — type SKU/barcode/name or scan barcode (keyboard wedge or camera) → `POST /pos/search` returns matching items with per-warehouse `stock` and `available`
3. **Add to cart** — click product (simple) or select variant (variable) → `usePosSession.addToCartFlattened()` checks `available` against cart quantity
4. **Cart panel** (right sidebar on desktop, slide-over on mobile) shows line items, subtotal, discount, note
5. **Checkout** — choose payment method, optional customer, amount given (for change calc), discount, note → `POST /pos/checkout`
6. **Server** (`checkoutPos` in single MongoDB transaction):
   - Validates items, prices
   - **Deducts stock immediately** via `modifyStock(type: 'export', reason: 'POS Sale')` — no reservation
   - Creates `Order` with `orderStatus: 'completed'`, `paymentStatus: 'paid'`, `channel: 'pos'`, `paidAmount = totalAmount`
   - Creates `PaymentTransaction` (`source: 'pos'`, `status: 'completed'`)
   - Notifies customer if linked
7. **UI** clears cart, refreshes catalog (stock updated), opens invoice modal (`CommerceOrdersInvoice` with print button)

---

## 2. API Endpoints

### 2.1 Product search

```
POST /api/v1/admin/commerce/pos/search
```

**Request body:**

```json
{
  "q": "search term or barcode",      // optional
  "warehouseId": "<warehouse-id>",    // optional but recommended
  "categories": ["<cat-id>"],
  "cursor": "<pagination-cursor>",
  "limit": 50
}
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "_id": "item-id",
      "itemId": "item-id",
      "sku": "TS-001",
      "barcode": "8931234567890",
      "title": { "vi": "Áo thun", "en": "T-shirt" },
      "price": 159000,
      "basePrice": 199000,
      "salePrice": 159000,
      "thumbnail": "https://...",
      "stock": 42,
      "available": 40,
      "type": "simple",
      "isVariable": false,
      "variants": []
    },
    {
      "_id": "item-id-variant-id",
      "itemId": "item-id",
      "variantId": "variant-id",
      "sku": "TS-001-RED-M",
      "barcode": "8931234567891",
      "title": { "vi": "Áo thun - Red / M", "en": "T-shirt - Red / M" },
      "attributes": [{ "k": "color", "v": "red" }, { "k": "size", "v": "m" }],
      "price": 159000,
      "stock": 10,
      "available": 10,
      "type": "variant",
      "isVariable": false
    }
  ],
  "nextCursor": "base64cursor",
  "autoAdd": true
}
```

**Behavior details (from handler):**
- **Browse mode** (`q` empty): returns parent items (simple + variable parents) with aggregated variant stock
- **Search/scan mode** (`q` present): flattens variants as separate rows; exact barcode/SKU match → `autoAdd: true` (UI auto-adds to cart)
- Stock comes from `Inventory` collection per `warehouseId`; if no warehouse, falls back to denormalized `Item.stock`/`reserved`
- `available = quantityOnHand - quantityReserved`

### 2.2 Checkout

```
POST /api/v1/admin/commerce/pos/checkout
```

**Request body:**

```json
{
  "items": [
    { "itemId": "<item-id>", "variantId": "<variant-id|null>", "quantity": 2, "price": 159000 }
  ],
  "customerId": "<customer-id>" | "guest",
  "warehouseId": "<warehouse-id>",
  "paymentMethod": "cash",
  "amountGiven": 500000,
  "discountAmount": 0,
  "note": "Walk-in customer"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "_id": "order-id",
    "code": "ORD-260927-000001",
    "customerId": "customer-id",
    "userId": "staff-user-id",
    "items": [
      { "itemId": "...", "variantId": "...", "itemName": "Áo thun", "sku": "TS-001-RED-M", "price": 159000, "quantity": 2, "thumbnail": "..." }
    ],
    "itemsPrice": 318000,
    "totalAmount": 318000,
    "orderStatus": "completed",
    "paymentStatus": "paid",
    "paidAmount": 318000,
    "channel": "pos",
    "paymentMethod": "cash",
    "note": "Walk-in customer",
    "warehouseId": "warehouse-id",
    "createdAt": 1727420800000
  }
}
```

**Server logic (`commerceService.checkoutPos`):**
1. Starts MongoDB transaction
2. For each item: loads `Item`, finds variant, calls `modifyStock(quantityChange: -qty, type: 'export', referenceModel: 'Order', reason: 'POS Sale')`
3. Builds order snapshots (name, sku, attributes, price, thumbnail, supplier from `Supplier.itemsSupplied`)
4. Creates `Order` with `_id` pre-generated, `orderStatus: 'completed'`, `paymentStatus: 'paid'`, `channel: 'pos'`
5. Creates `PaymentTransaction` (`code: PT-YYMM-xxxx`, `type: 'in'`, `category: 'sale'`, `source: 'pos'`, `method: paymentMethod`)
6. Commits transaction; returns order

---

## 3. Stock behavior — verified

| Operation | Stock action | Collection |
|-----------|--------------|------------|
| **POS checkout** | `modifyStock(quantityChange: -qty, type: 'export')` — **immediate deduction** | `inventories` (quantityOnHand -= qty) + `inventory_transactions` ledger |
| **Regular order create** | `reserveStock()` — `quantityReserved += qty` | `inventories` (quantityReserved) |
| **Order ship** | `releaseStock()` + `modifyStock(type: 'export')` | `inventories` (reserved ↓, onHand ↓) + ledger |
| **Order cancel** | `releaseStock()` — `quantityReserved -= qty` | `inventories` (quantityReserved) |
| **Return (restock)** | `modifyStock(type: 'return_in')` — `quantityOnHand += qty` | `inventories` + ledger |

**Key difference:** POS **never reserves** — it goes straight to `export` (sale). Regular orders reserve on create, only deduct on ship.

---

## 4. UI — Cashier screen (`app/pages/commerce/pos/index.vue`)

### Layout
- **Left (70%)**: Product catalog — search input, category filter, warehouse selector, grid/list view, infinite scroll
- **Right (30%, desktop)**: Cart panel (`LazyCommercePosCartPanel`) — line items, quantity steppers, discount input, note, checkout button
- **Mobile**: Cart via slide-over (`isCartOpen`), bottom bar shows cart badge + scanner button

### Search & filters
- Text search (`filter.q`) — debounced 300ms → `posSearch`
- Category multi-select (`filter.categories`) — from `useAdminItemCategory`
- Warehouse single-select (`filter.warehouse`) — from `useAdminWarehouse` (defaults to first active)
- Barcode scanner button → opens `LazyCodeReader` (camera) + keyboard listener (Enter = scan)

### Product cards
- Grid: thumbnail, title, SKU, price, stock badge (green >10, yellow >0, red = 0)
- List: compact row with same fields
- Click → opens item details slideover (`LazyProductsItemsItemDetails`)
- Variable products → "Add" opens variant selector modal (`showVariantModal`)

### Cart panel
- Line items: thumbnail, title, SKU, attributes, price, quantity stepper, line total
- Discount amount input (numeric)
- Note textarea (max 1000 chars)
- Subtotal / Discount / **Total** display
- **Checkout button** → opens confirmation modal

---

## 5. Payment methods offered in UI

From `app/pages/commerce/pos/index.vue` checkout confirmation modal and `usePosSession.checkout()`:

| Method | Value sent | Notes |
|--------|------------|-------|
| Cash | `"cash"` | Default; `amountGiven` used for change calculation (UI only) |
| Banking | `"banking"` | Recorded in `PaymentTransaction.method` |
| COD | `"cod"` | Cash on delivery |
| Card | `"card"` | Generic card |
| Other | `"other"` | Catch-all |

**Enum source:** `shared/utils/constants.ts` → `PAYMENT_METHODS = ['cash', 'banking', 'cod', 'card', 'other']`. No Momo, Stripe, VNPay, etc. in POS.

---

## 6. Receipt / Print behavior

- After successful checkout, `showInvoiceModal = true` → renders `CommerceOrdersInvoice` with `show-print` prop
- `CommerceOrdersInvoice` (not read but referenced) uses browser `window.print()` — no `print-js` or `jsbarcode` imports found in POS files
- Invoice shows: order code, date, cashier (userId), customer (if linked), line items, prices, discount, total, payment method, note
- No automatic thermal printer integration; relies on browser print dialog

---

## 7. Permissions

| Route | Permission string | Notes |
|-------|-------------------|-------|
| `/admin/commerce/pos` (page) | `GET:/admin/commerce/pos` (via `SystemRoute`) | Page access |
| `POST /api/v1/admin/commerce/pos/search` | `POST:/api/v1/admin/commerce/pos/search` | Product lookup |
| `POST /api/v1/admin/commerce/pos/checkout` | `POST:/api/v1/admin/commerce/pos/checkout` | Checkout |

**Middleware:** `server/middleware/1.auth.ts` gates `/api/v1/admin/*`; non-root users need matching `METHOD:/path` permission. The POS page itself is under `app/pages/commerce/pos/` which is protected by the admin layout auth.

**No separate POS-only role** — staff with the two API permissions above can use POS.

---

## 8. Differences from regular orders

| Aspect | POS (`channel: 'pos'`) | Regular order (`channel: 'admin'|'portal'`) |
|--------|------------------------|---------------------------------------------|
| **Stock** | Immediate deduction (`export`) | Reservation on create, deduction on ship |
| **Order status** | `completed` (created final) | `pending` → `processing` → `shipped` → `completed` |
| **Payment status** | `paid` (created final) | `unpaid` → `partial`/`paid` |
| **Customer** | Optional (`"guest"` allowed) | Required (linked user for portal) |
| **Payment flow** | Single step, `PaymentTransaction` created | Optional initial payment, final on complete |
| **Warehouse** | Required in payload | Optional (falls back to first active) |
| **Notifications** | "New POS Purchase" | "Order Confirmed/Shipped/Completed" |

---

## 9. Step-by-step cashier flow

1. **Open POS** → `/admin/commerce/pos`
2. **Select warehouse** (top-right dropdown) — required for stock accuracy
3. **Find product**:
   - Type name/SKU in search box, or
   - Click 📷 scan button → camera scanner, or
   - Scan barcode with handheld scanner (keyboard Enter triggers `handleScanDetect`)
4. **Add to cart**:
   - Simple product: click card → `handleAddToCart` → added
   - Variable product: click card → variant modal → select variant → `handleAddToCartVariant`
   - Exact barcode match → auto-add (`autoAdd: true` from search)
5. **Review cart** (right panel): adjust quantities, add discount, add note
6. **Select payment method** (cash/banking/cod/card/other)
7. **Optional**: link customer (search/select) — currently `currentCustomer` state but no customer picker UI visible in POS file; `customerId` sent as `"guest"` if not set
8. **Click "Checkout"** → confirmation modal opens
9. **Confirm** → `checkout('cash', warehouseId)` → `usePosSession.checkout()` → `POST /pos/checkout`
10. **Success**: toast "Checkout successful", cart cleared, catalog refreshed, invoice modal opens
11. **Print** invoice (browser print) → hand to customer
12. **Next sale** — catalog already reflects updated stock

---

## 10. Keyboard shortcuts (verified)

| Key | Action | Location |
|-----|--------|----------|
| `Enter` (in barcode buffer) | Submit scanned code → search | `useBarcodeScanner` in `usePosSession.ts` (buffer >2 chars, 100ms timeout) |
| `Escape` | Close modals (via Nuxt UI) | Framework default |
| `Tab` / `Shift+Tab` | Navigate cart / form | Standard |

**No custom hotkeys** for "add to cart", "checkout", "discount", etc. — all mouse/touch.

---

## 11. Limitations (verified absences)

| Missing feature | Evidence |
|-----------------|----------|
| Customer picker / search in POS | `currentCustomer` state exists but no UI to select/link a customer; `customerId` defaults to `"guest"` |
| Return / refund via POS | No `POST /pos/return` endpoint; returns only via `POST /admin/commerce/orders/return` (admin) |
| Shift / drawer management (open/close, cash count) | No `pos_shifts` collection or API |
| Multiple payments per sale (split tender) | Single `paymentMethod` + `amountGiven` (change calc only) |
| Receipt template customization | Hardcoded `CommerceOrdersInvoice` |
| Offline mode / local cart persistence | Cart in `useState('pos-cart')` — lost on refresh |
| Barcode label printing | No `jsbarcode` or label template |
| Loyalty points redemption | `Customer.loyaltyPoints` exists but no POS integration |
| Tip / surcharge line | Only `discountAmount` (negative not supported) |
| Multi-currency | `currency` hardcoded to `VND` in order; no POS currency selector |
| Tax breakdown | No tax fields on order or POS |

---

## 12. Payload example (built from real handler `readBody` fields)

```json
{
  "items": [
    { "itemId": "66f1a2b3c4d5e6f7a8b9c0d1", "variantId": "66f1a2b3c4d5e6f7a8b9c0d2", "quantity": 1, "price": 159000 },
    { "itemId": "66f1a2b3c4d5e6f7a8b9c0d3", "variantId": null, "quantity": 2, "price": 299000 }
  ],
  "customerId": "guest",
  "warehouseId": "66f1a2b3c4d5e6f7a8b9c0d4",
  "paymentMethod": "cash",
  "amountGiven": 1000000,
  "discountAmount": 50000,
  "note": "Walk-in, paid cash"
}
```

---

## 13. Cross-links

- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) — Full commerce endpoints, order model, payment ledger
- [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) — Order lifecycle, stock reservation vs POS deduction
- [CATALOG_MODULE.md](CATALOG_MODULE.md) — Items, variants, stock relationship
- [INVENTORY_MODULE.md](INVENTORY_MODULE.md) — `modifyStock`, `reserveStock`, `releaseStock`, warehouses
- [../API_REFERENCE.md](../API_REFERENCE.md) — Sections 2.4 (POS), 2.2 (orders), 2.8 (finance)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — Service layer, transaction boundaries
- [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md) — Permission strings protecting POS endpoints
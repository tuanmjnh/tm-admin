# Commerce Module

> Last verified against code: 2026-10-19

## Overview

The Commerce module owns customers, customer segments, orders (admin/portal/POS
channels), quotations, the customer portal (cart, checkout, order history, quotations, shipment tracking), the payment
ledger and finance reporting endpoints.

**Related docs:** [../API_REFERENCE.md](../API_REFERENCE.md),
[../ARCHITECTURE.md](../ARCHITECTURE.md), [SYSTEM_MODULE.md](SYSTEM_MODULE.md),
[CATALOG_MODULE.md](CATALOG_MODULE.md), [INVENTORY_MODULE.md](INVENTORY_MODULE.md),
[ORDER_WORKFLOW.md](ORDER_WORKFLOW.md), [QUOTATION_MODULE.md](QUOTATION_MODULE.md),
[SHIPPING_MODULE.md](SHIPPING_MODULE.md), [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md),
[POS_GUIDE.md](POS_GUIDE.md), [../ENVIRONMENT.md](../ENVIRONMENT.md)

### Verified endpoint map

| Area | Base path | Endpoints |
|------|-----------|-----------|
| Admin customers | `/api/v1/admin/commerce/customers*` | 8 |
| Admin orders | `/api/v1/admin/commerce/orders*` | 12 |
| Admin quotations | `/api/v1/admin/commerce/quotations*` | 8 |
| Admin shipping & shipments | `/api/v1/admin/shipping/*` | 4 |
| POS | `/api/v1/admin/commerce/pos*` | 2 |
| Customer segments | `/api/v1/admin/commerce/segments*` | 9 |
| Payments (gateway records) | `/api/v1/admin/finance/payments*` | 2 |
| Finance reports | `/api/v1/admin/finance/reports*` | 11 |
| Finance transactions | `/api/v1/admin/finance/transactions*` | 2 |
| Customer portal | `/api/v1/customer/{cart,checkout,orders,quotations,dashboard}*` | 15 |
| Guest checkout | `/api/v1/public/commerce/checkout` | 1 |
| Shipping Webhooks | `/api/v1/public/shipping/webhook/*` | 1 |

---

## 1. Customer entity

`server/models/Customer.ts` + payload `shared/schemas/customer.ts`:

| Field | Notes |
|-------|-------|
| `userId` | **required, unique** — one linked login `User` (`type: 'customer'`) |
| `code` | generated uppercase code (`CUS…`) |
| `addresses[]` | `{ fullName, phone, street, ward, district, city, country, isDefault… }` |
| `customerSegment` | ObjectId → segment (§2) |
| `loyaltyPoints` | number |
| `metrics` | `{ totalOrders, totalSpent, lastOrderAt }` |
| `note`, `isActive`, `isDeleted`, `history[]` | |

Profile fields submitted with the customer (`email`, `fullName`, `phone`,
`gender`, `birthday`, `avatar`, `bio`, `address`, `city`, `country`,
`bankAccounts`, `social`) are stored on the linked **User** (`profile`), not
duplicated on the Customer document.

### Endpoints

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/commerce/customers` | Paged list |
| `POST /api/v1/admin/commerce/customers` | Create customer + linked user |
| `POST /api/v1/admin/commerce/customers/list` | Filtered query |
| `PATCH /api/v1/admin/commerce/customers` | Bulk soft delete/restore (`{ ids, isDeleted }`) |
| `DELETE /api/v1/admin/commerce/customers` | Permanent bulk delete (`{ ids }`) |
| `GET /api/v1/admin/commerce/customers/[id]` | Detail |
| `PUT /api/v1/admin/commerce/customers/[id]` | Update |
| `GET /api/v1/admin/commerce/customers/[id]/history` | Change history |

`POST …/customers` validates with `createCustomerSchema` and delegates to
`customerService.createCustomer()`, which:

1. rejects duplicate emails;
2. resolves the role `CUSTOMER` (falls back to `isDefault: true`);
3. creates the login `User` (username derived from the email prefix, uniquified;
   password = body `password` or a generated `Cus@…` temp password, `type: 'customer'`);
4. generates the `code` and creates the `Customer` record.

```json
POST /api/v1/admin/commerce/customers
{
  "email": "buyer@example.com",
  "fullName": "Tran Thi Bich",
  "phone": "0912345678",
  "gender": "female",
  "customerSegment": "<segment id>",
  "addresses": [
    { "fullName": "Tran Thi Bich", "phone": "0912345678",
      "street": "1 Le Loi", "ward": "Ben Thanh", "district": "1",
      "city": "Ho Chi Minh", "country": "Vietnam" }
  ],
  "isActive": true,
  "note": ""
}
```

---

## 2. Customer segments

Payload `shared/schemas/customerSegment.ts`:
`{ title, code (uppercase), description?, defaultDiscountPercent, freeShipping,
thumbnail?, gallery[], autoJoinCriteria: { minSpent, minOrders }, sort }`.

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/commerce/segments` | Paged list |
| `POST /api/v1/admin/commerce/segments` | Create |
| `POST /api/v1/admin/commerce/segments/list` | Filtered query |
| `PATCH /api/v1/admin/commerce/segments` | Bulk soft delete/restore |
| `DELETE /api/v1/admin/commerce/segments` | Permanent bulk delete |
| `PUT /api/v1/admin/commerce/segments/sort` | Reorder |
| `PUT /api/v1/admin/commerce/segments/[id]` | Update |
| `DELETE /api/v1/admin/commerce/segments/[id]` | Soft delete |
| `GET /api/v1/admin/commerce/segments/[id]/history` | History |

> `defaultDiscountPercent` and `freeShipping` are **stored segment attributes
> only** — `commerceService.createOrder()` never reads them, and there is no
> coupon/discount-code system anywhere in the codebase. Discounts enter an order
> solely through the numeric `discountAmount` field supplied by the caller.

---

## 3. Order entity

`server/models/Order.ts`:

| Group | Fields |
|-------|--------|
| Identity | `code` (unique, `ORD-YYMMDD-xxxxxx`), `customerId?` (optional for guest/POS), `userId` (operator: staff or customer) |
| Line snapshot | `items[{ itemId, variantId, supplierId, itemName, sku, attributes, price, quantity, thumbnail, returnedQuantity? }]` |
| Money | `itemsPrice`, `shippingFee`, `discountAmount`, `totalAmount` (required), `currency` (default `VND`), `paidAmount` |
| Status | `orderStatus`, `paymentStatus`, `paymentMethod`, `channel` |
| Other | `bankingDetails{bankName,number,owner,qrCode}`, `shippingAddress{fullName,phone,street,ward,district,city,country}`, `note`, `warehouseId`, `history[]` |

**Enums** (`shared/utils/constants.ts`):

| Field | Values |
|-------|--------|
| `orderStatus` | `pending`, `processing`, `shipped`, `completed`, `cancelled` |
| `paymentStatus` | `unpaid`, `paid`, `partial`, `refunded` |
| `paymentMethod` | `cash`, `banking`, `cod`, `card`, `other` |
| `channel` | `admin`, `portal`, `pos` (same set as `TRANSACTION_SOURCES`) |
| `payment.type` (request) | `debt`, `now`, `partial` |
| `payment.method` (request) | same as `paymentMethod` |

Item snapshots freeze `price` at creation time:
`variant.salePrice || variant.basePrice || item.salePrice || item.basePrice`.

---

## 4. Creating orders (4 real entry points)

### 4.1 Admin / staff

```
POST /api/v1/admin/commerce/orders
```

```json
{
  "customerId": "<customer id>",
  "items": [ { "itemId": "<item id>", "variantId": "<optional>", "quantity": 2 } ],
  "shippingAddress": { "fullName": "…", "phone": "…", "street": "…", "ward": "…",
                       "district": "…", "city": "…", "country": "Vietnam" },
  "shippingFee": 30000,
  "discountAmount": 0,
  "currency": "VND",
  "note": "Call before delivery",
  "channel": "admin",
  "warehouseId": "<optional — else first active warehouse>",
  "payment": { "type": "now", "amount": 348000, "method": "banking",
               "bankingDetails": { "bankName": "VCB", "number": "0123", "owner": "Shop" } }
}
```

`commerceService.createOrder()` (MongoDB transaction):

1. resolves the warehouse (`warehouseId` → else first `status: 'active'` warehouse);
2. per item: loads item/variant, **reserves stock** (`reserveStock`), snapshots
   name/sku/attributes/price/thumbnail and the supplier from `Supplier.itemsSupplied`;
3. `totalAmount = itemsPrice + shippingFee - discountAmount`;
4. generates `code`, stores `orderStatus: 'pending'`, `paymentStatus: 'unpaid'`;
5. if `payment.type !== 'debt'`: creates a `PaymentTransaction` (`code PT-YYMM-xxxx`,
   `type: 'in'`, `category: 'sale'`) and sets `paidAmount`/`paymentStatus`
   (`paid` when fully covered, otherwise `partial`).

### 4.2 Logged-in customer (explicit items)

```
POST /api/v1/customer/checkout
{ "items": [ { "productId": "<item id>", "variantId": null, "quantity": 1 } ],
  "shippingAddress": { "fullName": "…", "phone": "…", "street": "…", "ward": "…",
                       "district": "…", "city": "…", "country": "Vietnam" },
  "paymentMethod": "cod", "shippingFee": 0, "discountAmount": 0, "note": "" }
```

- Requires `user.customerId`; `channel: 'portal'`, `payment.type: 'debt'`;
- returns `{ order, paymentInfo }` (`paymentInfo` carries banking transfer details
  when `paymentMethod === 'banking'`).

### 4.3 Logged-in customer (from saved cart)

```
POST /api/v1/customer/orders
{ "shippingAddress": { … }, "note": "" }
```

Reads the caller's `Cart`, maps `items` (`productId`, `variantId`, `quantity`),
creates the order with `channel: 'portal'`, then **deletes the cart**.
Returns `{ orderId }`. Login required (400 `Cart is empty` otherwise).

### 4.4 Guest checkout (public, CAPTCHA-protected)

```
POST /api/v1/public/commerce/checkout
{ "token": "<cloudflare turnstile token>", "items": [ … ],
  "shippingAddress": { … }, "paymentMethod": "cod", "note": "" }
```

- `token` is **required** — verified against Cloudflare Turnstile
  (`TURNSTILE_SECRET_KEY`; the built-in dummy key bypasses verification locally);
- `customerId: null`, `channel: 'portal'`;
- sends confirmation emails (customer + company) asynchronously ~1 s later;
- returns `{ orderCode, message }`.

---

## 5. Order operations (admin)

| Endpoint | Purpose |
|----------|---------|
| `POST /api/v1/admin/commerce/orders` | Create order (§4.1) |
| `GET /api/v1/admin/commerce/orders` | Paged list (`page`, `limit`, `status`, `paymentStatus`, `customerId`, `sort`) |
| `POST /api/v1/admin/commerce/orders/list` | Filtered cursor query (§5.1) |
| `GET /api/v1/admin/commerce/orders/[id]` | Detail |
| `GET /api/v1/admin/commerce/orders/[id]/payments` | `Payment` records for the order |
| `GET /api/v1/admin/commerce/orders/[id]/history` | Change history |
| `POST /api/v1/admin/commerce/orders/[id]/confirm` | → `processing` |
| `POST /api/v1/admin/commerce/orders/[id]/ship` | → `shipped` (**`warehouseId` required**) |
| `POST /api/v1/admin/commerce/orders/[id]/cancel` | → `cancelled`, releases reservations |
| `PATCH /api/v1/admin/commerce/orders/[id]/update-status` | `{ status, warehouseId?, imeiSelections? }` — same transitions as above (`shipped` requires `warehouseId`) |
| `PUT /api/v1/admin/commerce/orders/[id]` | Multi-purpose (§5.2) |
| `POST /api/v1/admin/commerce/orders/return` | Process a return (§5.3) |

### 5.1 Filtered list

```
POST /api/v1/admin/commerce/orders/list
{ "q": "ORD-260927", "status": "pending", "paymentStatus": "unpaid",
  "customerId": "<customer id or linked userId>", "limit": 20, "cursor": "…",
  "sort": "-createdAt", "fields": "-history" }
```

`q` matches `code` or `shippingAddress.fullName` (case-insensitive regex);
`customerId` accepts a userId and is resolved to the customer id when possible.
Populates `customerId` (+ nested user) and `userId`.

> `GET /orders` accepts a `search` query parameter but **does not apply it**
> (the handler leaves the branch empty) — use `POST /orders/list` for search.

### 5.2 `PUT /orders/[id]` behaviour

```json
{ "action": "confirm" }                                  // confirmOrder
{ "action": "ship", "warehouseId": "<id>" }              // shipOrder
{ "action": "cancel", "warehouseId": "<id>" }            // cancelOrder (releases stock)
{ "action": "complete", "payment": { … } }               // completeOrder
{ "items": [ { "itemId": "…", "variantId": "…", "quantity": 3 } ],
  "warehouseId": "<id>" }                                // updateOrderDiff — item edits
{ "orderStatus": "processing" }                          // any other body → generic $set
```

- `updateOrderDiff` adjusts reservations for added/removed/changed quantities and
  recalculates totals; **blocked** when status is `shipped`/`completed`/`cancelled`.
- Cancellation is blocked for `shipped`/`completed` orders; stock reservations are
  released for every line.

### 5.3 Returns

```
POST /api/v1/admin/commerce/orders/return
{ "orderId": "…", "items": [ { "itemId": "…", "quantity": 1 } ],
  "action": "restock", "warehouseId": "<id>" }
```

- Validates `quantity ≤ sold − already returned` per line;
- `action: 'restock'` → `modifyStock(type: 'return_in')` (stock back on shelf);
  `action: 'discard'` → no restock;
- computes refund total from line prices, logs history with `customChanges`,
  returns the updated order.

### 5.4 Lifecycle & side effects

```
pending ──confirm──► processing ──ship(warehouseId)──► shipped ──complete──► completed
   │                                                                          
   └──cancel (releases reserved stock)──► cancelled                            
```

Every transition notifies the customer
(`notificationService.sendToCustomer`) and is written to `order.history`.
Completed/returned flows also write `PaymentTransaction` ledger entries.

---

## 6. Customer portal

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/customer/cart` | Cart for user, or guest via `x-session-id` header / `sessionId` query |
| `POST /api/v1/customer/cart` | Add `{ itemId, variantId?, quantity }` (guests must send a session id) |
| `PUT /api/v1/customer/cart` | Set quantity (`quantity: 0` removes the line) |
| `DELETE /api/v1/customer/cart` | Clear cart |
| `POST /api/v1/customer/checkout` | Checkout with explicit items (§4.2) |
| `POST /api/v1/customer/orders` | Checkout from saved cart (§4.3) |
| `GET /api/v1/customer/orders` | Own order list |
| `GET /api/v1/customer/orders/[id]` | Own order detail |
| `POST /api/v1/customer/orders/cancel` | Cancel own **pending** order: `{ orderId, reason? }` (ownership + status enforced) |
| `GET /api/v1/customer/dashboard?period=30d` | `DashboardService.getCustomerData()` — requires a linked customer profile |

---

## 7. POS checkout

```
POST /api/v1/admin/commerce/pos/checkout
{
  "items": [ { "itemId": "…", "variantId": "…", "price": 159000, "quantity": 2 } ],
  "customerId": "<id or 'guest'>",
  "warehouseId": "<id>",
  "paymentMethod": "cash",
  "amountGiven": 400000,
  "discountAmount": 0,
  "note": ""
}
```

`commerceService.checkoutPos()` (transaction):

- **deducts stock immediately** (`modifyStock`, type `export`, reason `POS Sale`)
  — no reservation step;
- creates the order `orderStatus: 'completed'`, `paymentStatus: 'paid'`,
  `paidAmount = totalAmount`, `channel: 'pos'`;
- creates a `PaymentTransaction` (`code PT-YYMM-xxxx`, `source: 'pos'`,
  `method: paymentMethod`, `status: 'completed'`);
- notifies the customer when one is linked;
- returns the created order.

Search: `POST /api/v1/admin/commerce/pos/search` (product lookup for the POS screen).

---

## 8. Payments & the finance ledger

Two different collections:

| Collection | Purpose | Written by |
|------------|---------|------------|
| `payments` (`Payment`) | Gateway payment intent: `code` (`PMT-YYMM-xxxx`), `orderId`, `method`, `amount`, `currency`, `status`, `gatewayTransactionId`, `paymentUrl`, `expiredAt`, `gatewayResponse` | `paymentService.createPaymentUrl()` (**mock, currently uncalled by any API route**) and `processWebhook()` |
| `payment_transactions` (`PaymentTransaction`) | Cash-flow ledger: `code` (`PT-YYMM-xxxx`), `type in/out`, `category`, `source pos\|portal\|admin\|import`, `referenceId/referenceModel/Code`, `partnerId/Type`, `method`, `status` | order creation, POS checkout, webhook success, finance manual entries |

| Endpoint | Purpose |
|----------|---------|
| `GET /api/v1/admin/finance/payments` | Payment list (`q`, `page`, `limit`, `method`, `status`, `startDate`, `endDate`) |
| `POST /api/v1/admin/finance/payments/webhook` | Gateway callback: `{ gatewayTransactionId, status \| resultCode }` (+ optional `x-signature` header) → flips `Payment.status`, writes a ledger transaction on success, notifies the customer on failure |

**Gateway reality check:** `PAYMENT_GATEWAY_METHODS = cod, banking, momo, stripe,
paypal` exists as a constant, and `paymentService.createPaymentUrl()` would mint a
mock `https://payment-gateway-mock.com/pay/…` URL with a 15-minute expiry — but
**no API route calls it**, there are no `/api/payment/*` endpoints, and no
Momo/Stripe SDK, credentials or redirect flows exist. Orders are settled through
the ledger (`paidAmount` / `paymentStatus`) and the webhook above.

### Finance reporting endpoints

`GET /api/v1/admin/finance/reports/*`: `index`, `stats`, `revenue-chart`,
`top-products`, `categories`, `pnl`, `inventory`, `inventory-value`,
`debt-details`, `top-debtors`, `partner-transactions`.
Manual ledger entries: `GET|POST /api/v1/admin/finance/transactions`.

---

## 9. Data flows

### Portal order (logged-in)

```
GET /customer/cart ──► POST /customer/checkout (or POST /customer/orders)
        │
        ▼
createOrder: reserve stock ──► Order(pending, unpaid) ──► [optional PT ledger row]
        │
        ▼
admin: confirm ──► ship(warehouseId) ──► complete   (each step notifies customer)
        │
        └─ cancel at any pre-ship stage releases reservations
```

### Guest order

```
POST /public/commerce/checkout { token, items, shippingAddress, paymentMethod }
   → Turnstile verify → createOrder(customerId: null) → emails sent async
```

### POS sale

```
POST /admin/commerce/pos/checkout → modifyStock(-qty) → Order(completed, paid)
                                      → PT(source: pos) → notify customer
```

---

## 10. Common tasks

**Create an order for a walk-in/phone customer**
`POST /api/v1/admin/commerce/customers` first (if new), then
`POST /api/v1/admin/commerce/orders` with `payment.type: 'now'` for immediate payment.

**Ship an order**
`POST …/orders/[id]/ship` with `{ "warehouseId": "…" }` (or
`PATCH …/update-status` with `status: 'shipped'`).

**Correct the items of an open order**
`PUT …/orders/[id]` with `{ "items": [...], "warehouseId": "…" }` — reservations
are adjusted automatically; blocked once shipped/completed/cancelled.

**Process a customer return**
`POST …/orders/return` with `action: 'restock'` (or `discard`).

**Revenue questions** → `GET /api/v1/admin/finance/reports/revenue-chart` and
`…/reports/top-products` (do not hand-roll aggregations against `orders`).

---

## 11. Best practices & gotchas

- **No coupons / discount codes.** The only discount inputs are the numeric
  `discountAmount` on order create and (stored, non-applied) segment fields.
- **Statuses are a fixed 5-value set** — `pending`, `processing`, `shipped`,
  `completed`, `cancelled`. There is no `PAID`, `DELIVERED`, `REFUNDED` order status
  (refunds live in `paymentStatus`/ledger).
- `paymentMethod` values are `cash | banking | cod | card | other` — not
  `momo`/`stripe`/`bank`.
- Always pass `warehouseId` for ship/return/item-diff operations; the service falls
  back to the order's warehouse, then to the first active warehouse.
- Guest checkout must send a valid Turnstile `token`; authenticated portal checkout
  forces `customerId` from the session (client-supplied ids are ignored).
- `GET /orders` search is a no-op — use `POST /orders/list`.
- Cancelling releases reserved stock; POS sales deduct immediately — never
  double-adjust stock manually.
- Segment pricing fields do not affect totals; if you need a discount, pass
  `discountAmount`.

---

## 12. Verified absences (previously documented, not in code)

| Removed claim | Reality |
|---------------|---------|
| `/api/commerce/*` namespace | real paths are `/api/v1/admin/commerce/*`, `/api/v1/customer/*`, `/api/v1/public/commerce/*` |
| `POST /api/commerce/customer/register`, `/customer/[id]/address`, `/customer/[id]/orders` | portal equivalents are `/api/auth/register` + `/api/v1/customer/orders*` |
| Coupon / discount-coupon endpoints & models | none — only `discountAmount` |
| `POST /api/commerce/order/quick`, `/order/search` | none — use `POST /admin/commerce/orders/list` |
| `/api/analytics/commerce/*` | no analytics endpoints under `server/api` |
| `/api/payment/momo/create`, `/api/payment/stripe/create` | no `server/api/payment/*` at all; gateway creation is a mock and uncalled |
| Gateway matrix "Momo/Stripe Active" | `PAYMENT_GATEWAY_METHODS` constant only |
| `paymentMethod: 'momo'\|'stripe'\|'bank'` | enum is `cash\|banking\|cod\|card\|other` |
| `discount: number // Coupon` on Order | field is `discountAmount` (flat number) |

---

## 13. Related documentation

- [../API_REFERENCE.md](../API_REFERENCE.md) — full endpoint list (regenerated 2026-09-27)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — layering and service boundaries
- [../AUTH_SESSIONS.md](../AUTH_SESSIONS.md) — how portal customers authenticate
- [../QUICK_REFERENCE.md](../QUICK_REFERENCE.md) — endpoint cheat sheet
- [../ENVIRONMENT.md](../ENVIRONMENT.md) — `TURNSTILE_SECRET_KEY` and payment-related env
- [SYSTEM_MODULE.md](SYSTEM_MODULE.md), [CATALOG_MODULE.md](CATALOG_MODULE.md),
  [INVENTORY_MODULE.md](INVENTORY_MODULE.md), [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md),
  [POS_GUIDE.md](POS_GUIDE.md), [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md)

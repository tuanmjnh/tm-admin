# Order Processing Workflow

> Last verified against code: 2026-10-19

## Overview

The Order Workflow covers the full lifecycle of a customer order: creation (admin, customer portal, guest storefront, POS, and converted from Quotation), stock reservation, confirmation, shipping (the point where stock is actually deducted), completion, cancellation, and returns/refunds.

- Service: `server/services/commerce.service.ts` (`createOrder`, `confirmOrder`, `shipOrder`, `completeOrder`, `cancelOrder`, `returnOrder`, `updateOrderDiff`, `checkoutPos`).
- Admin API: `/api/v1/admin/commerce/orders/*`, `/api/v1/admin/commerce/quotations/[id]/convert`. Customer API: `/api/v1/customer/orders*`. Guest: `/api/v1/public/commerce/checkout`.
- UI: `app/pages/commerce/orders/*`, `app/pages/customer/orders/*`, `app/composables/commerce/useAdminOrder.ts`, `app/composables/customer/useCustomerOrder.ts`.

---

## 📊 Order Lifecycle

```
Create order (admin / portal / guest / POS / convert from Quotation)
  -> reserveStock(): quantityReserved += qty, ledger untouched
  -> status: pending, paymentStatus: unpaid | partial | paid
        ↓ confirm                          (admin action)
  status: processing   (reservation kept, no stock change)
        ↓ ship  (manual or carrier)        (admin action)
  releaseStock() + modifyStock(type 'export')
  -> quantityOnHand -= qty, ledger row referencing the Order
  -> creates Shipment (manual or 3rd-party carrier API)
  status: shipped
        ↓ complete                         (admin action)
  final payment settled (auto remainder if unpaid)
  status: completed  /  paymentStatus: paid | partial
        (returns may still set paymentStatus: refunded)

cancel (from pending/processing, never from shipped/completed)
  -> releaseStock(): quantityReserved -= qty
  status: cancelled

POS checkout: order created directly as completed + paid,
  stock deducted immediately (type 'export'), no reservation
```

### Status enums (`shared/utils/constants.ts`)

```typescript
ORDER_STATUSES     = ['pending', 'processing', 'shipped', 'completed', 'cancelled']
PAYMENT_STATUSES   = ['unpaid', 'paid', 'partial', 'refunded']
PAYMENT_METHODS    = ['cash', 'banking', 'cod', 'card', 'other']
TRANSACTION_SOURCES= ['pos', 'portal', 'admin', 'import']   // order.channel
```

There are **no** `confirmed`, `packed`, `delivered`, `return_initiated`, `returned` or `return` order statuses, and no warehouse picking/packing state.

---

## 📦 Order Model - `server/models/Order.ts`

```typescript
interface Order {
  code: string                     // required, unique, e.g. ORD-260927-000001
  customerId?: ObjectId            // ref customers - receiver/payer (optional for guest/POS)
  userId?: ObjectId                // operator: staff in admin, customer in portal

  orderStatus: 'pending' | 'processing' | 'shipped' | 'completed' | 'cancelled'
  channel: 'pos' | 'portal' | 'admin' | 'import'     // default 'admin'

  shippingAddress?: {
    fullName?: string; phone?: string; street?: string
    ward?: string; district?: string; city?: string; country?: string
  }

  items: {                         // immutable snapshot at purchase time
    itemId: ObjectId
    variantId?: ObjectId | null
    supplierId?: ObjectId          // resolved from Supplier.itemsSupplied
    itemName?: string
    sku?: string
    attributes?: object            // { color, size }
    price?: number
    quantity?: number
    thumbnail?: string
  }[]

  itemsPrice: number
  shippingFee: number
  discountAmount: number
  totalAmount: number              // required = itemsPrice + shippingFee - discountAmount
  currency: string                 // default 'VND'

  paymentStatus: 'unpaid' | 'paid' | 'partial' | 'refunded'
  paidAmount: number
  paymentMethod: 'cash' | 'banking' | 'cod' | 'card' | 'other'
  bankingDetails?: { bankName?, number?, owner?, qrCode? }

  note?: string
  warehouseId?: ObjectId           // warehouse used for reservations (set at creation)
  history: ChangeData[]
  createdAt: number
  updatedAt: number
}
```

---

## 1️⃣ Order creation

All creation paths go through `commerceService.createOrder()`, which (in one transaction):

1. Resolves the warehouse - explicit `warehouseId`, otherwise the first `status: 'active'` warehouse.
2. For each item: validates the item/variant, calls `reserveStock()` (`quantityReserved += qty`), snapshots name/sku/price/attributes/thumbnail and the supplier.
3. Computes `itemsPrice`, `totalAmount = itemsPrice + shippingFee - discountAmount`, generates `code`.
4. Optionally records an initial payment (`payment.type !== 'debt'`): creates a `PaymentTransaction` (`type: 'in'`, `category: 'sale'`, `status: 'completed'`) and sets `paymentStatus` to `paid` (amount >= total) or `partial`.
5. Saves the order as `orderStatus: 'pending'`, `paymentStatus: 'unpaid'`, `channel` from the payload, and writes a history entry.

**Known gap:** availability is never checked - `reserveStock()` only increments `quantityReserved`, so `available` can go negative and orders can oversell. (The customer checkout handler has a defensive `400 Insufficient stock...` branch that no service currently triggers.)

### Creation endpoints

| Who | Endpoint | Notes |
|---|---|---|
| Admin/staff | `POST /api/v1/admin/commerce/orders` | body: `customerId`, `items[]`, `shippingAddress`, `shippingFee`, `discountAmount`, `currency`, `note`, `payment { type, amount, method, bankingDetails }`, `channel`, `warehouseId` |
| POS | `POST /api/v1/admin/commerce/pos/checkout` | `items`, `customerId` (`"guest"` allowed), `paymentMethod`, `warehouseId`, `discountAmount`, `note` - creates the order as `completed`/`paid` and deducts stock immediately |
| Customer (payload) | `POST /api/v1/customer/checkout` | `customerId` forced from the auth token; `payment: { type: 'debt', method }`, `channel: 'portal'`; returns `paymentInfo` (bank transfer instructions) when `method = 'banking'` |
| Customer (cart) | `POST /api/v1/customer/orders` | Orders the server-side cart (`Cart` collection), then deletes the cart; `shippingAddress`/`note` from body |
| Guest storefront | `POST /api/v1/public/commerce/checkout` | Requires a Cloudflare Turnstile `token`; `channel: 'portal'`; sends confirmation emails asynchronously; open (no auth) |

Example (admin):

```http
POST /api/v1/admin/commerce/orders
Content-Type: application/json

{
  "customerId": "<customerId>",
  "warehouseId": "<warehouseId>",
  "items": [{ "itemId": "<itemId>", "variantId": "<variantId>", "quantity": 2 }],
  "shippingAddress": { "fullName": "Nguyen Van A", "phone": "+84123456789", "street": "12 Nguyen Hue", "ward": "Ward 1", "district": "District 1", "city": "HCMC", "country": "Vietnam" },
  "shippingFee": 30000,
  "discountAmount": 0,
  "note": "Call before delivery",
  "payment": { "type": "now", "amount": 230000, "method": "cash" }
}
```

---

## 2️⃣ Reservation semantics

- Reservation = `Inventory.quantityReserved += qty` on the order's warehouse (`reserveStock()`); `quantityOnHand` and the ledger are untouched.
- `available = quantityOnHand - quantityReserved` is what the catalog and stock screens show.
- **Reservations never expire.** There is no TTL job; reserved quantity is only released by cancel, ship, or an item-diff update.
- Editing items: `PUT /api/v1/admin/commerce/orders/[id]` with an `items` array runs `updateOrderDiff()` - it reserves/releases the delta per item and recalculates totals. Blocked for `shipped`, `completed`, `cancelled` orders.

---

## 3️⃣ Payments

Payments are ledger entries (`PaymentTransaction`) plus an optional `Payment` document for gateway-style flows.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/admin/commerce/orders/[id]/payments` | `Payment` documents for one order |
| GET | `/api/v1/admin/commerce/orders/[id]` | Order + all `PaymentTransaction` rows referencing it |
| GET | `/api/v1/admin/finance/payments` | Payment list (`q`, `page`, `limit`, `method`, `status`, `startDate`, `endDate`) |
| POST | `/api/v1/admin/finance/payments/webhook` | Gateway callback: updates `Payment.status` to `success`/`failed` and, on success, creates the `sale` ledger transaction |
| GET/POST | `/api/v1/admin/finance/transactions` | Manual ledger entries (`in`/`out`, categories `sale`, `purchase`, `refund`, `debt_payment`, ...) |

Payment documents are created by `paymentService.createPaymentUrl()` - a **mock** gateway (`paymentUrl: https://payment-gateway-mock.com/...`, 15-minute expiry). There is no real MoMo/Stripe integration, no `/api/payment/initiate`, and no per-gateway webhook route.

`paymentStatus` transitions:

- `unpaid` -> `partial`/`paid` when amounts are recorded (creation payment, completion payment, webhook).
- A `POST /api/v1/admin/finance/transactions` with `category: 'sale'` that references the order calls `updateDebtStatus('Order')`: it sums the order's `type: 'in'` ledger rows and rewrites `paymentStatus` (`unpaid`/`partial`/`paid`) and `paidAmount`. Other categories (`refund`, `purchase`, ...) are not recalculated - a refund posted manually does not change `paymentStatus` by itself.
- `refunded` is set only by the return flow.

---

## 4️⃣ Confirm (`pending` -> `processing`)

```http
POST /api/v1/admin/commerce/orders/[id]/confirm
```

or equivalently `PATCH /api/v1/admin/commerce/orders/[id]/update-status` with `{ "status": "processing" }`, or `PUT /api/v1/admin/commerce/orders/[id]` with `{ "action": "confirm" }`.

- Requires `orderStatus: 'pending'`.
- No stock change; the customer receives an in-app notification (`notificationService.sendToCustomer`).
- Confirmation email/SMS is not sent by this action.

---

## 5️⃣ Ship (`processing` -> `shipped`) - stock is deducted here

```http
POST /api/v1/admin/commerce/orders/[id]/ship
Content-Type: application/json

{
  "warehouseId": "<warehouseId>",
  "carrierCode": "manual" | "viettel_post" | "vnpost" | "spx_express",
  "carrierName": "Shipper nội bộ / Tự giao",
  "serviceCode": "VCN",
  "serviceName": "Chuyển phát nhanh",
  "trackingNumber": "BILL-12345",
  "codAmount": 0,
  "shippingFeePaidToCarrier": 25000,
  "weight": 500,
  "dimensions": { "length": 20, "width": 15, "height": 10 },
  "note": "Cho xem hàng"
}
```

- **Linh hoạt phương thức giao hàng**:
  - **Tự do quản lý giao hàng / Thủ công (`carrierCode = 'manual'`)**: Người dùng/Admin không cần chọn hãng kết nối, có thể tự nhập tên shipper nội bộ / nhà xe và mã vận đơn ngoài (hoặc để trống). Hệ thống không gọi bất kỳ API bên thứ 3 nào.
  - **Hãng kết nối (`carrierCode: 'viettel_post' | 'vnpost' | 'spx_express'`)**: Hệ thống tự động gọi API hãng để tạo vận đơn, lấy `trackingNumber` và nhãn in `labelUrl`.
- For every item: `releaseStock()` (reservation removed) then `modifyStock(type: 'export', referenceModel: 'Order')` - real stock deduction with a ledger row.
- Cập nhật thông tin vận chuyển vào `order.shippingInfo` và lưu bản ghi `Shipment` (`server/models/Shipment.ts`).
- Customer notification "Order Shipped" kèm tên đơn vị vận chuyển và mã vận đơn.
- Tra cứu hành trình: Khách hàng tra cứu qua `GET /api/v1/customer/orders/[id]/tracking`; Admin tra cứu & đồng bộ qua `GET /api/v1/admin/shipping/shipments/[id]/track`.
- Cập nhật tự động qua Webhook: `POST /api/v1/public/shipping/webhook/[carrier]`. Khi vận đơn đạt trạng thái `delivered`, hệ thống có thể tự động hoàn thành đơn hàng nếu được cấu hình.

---

## 6️⃣ Complete (`shipped` -> `completed`)

```http
PATCH /api/v1/admin/commerce/orders/[id]/update-status
{ "status": "completed" }
```

or `PUT /api/v1/admin/commerce/orders/[id]` with `{ "action": "complete", "payment": { "type": "now", "amount": 50000, "method": "banking" } }`.

- Only allowed from `shipped`.
- Payment settlement: with a `payment` payload whose `type` is `now`/`partial` the given amount is recorded (`type: 'now'` defaults to the remaining balance); a payload with `type: 'debt'` records nothing; with no payload the remaining balance is auto-recorded as a `cash` transaction. `paymentStatus` is then recomputed (`paid` / `partial`).
- Customer notification "Order Completed".

---

## 7️⃣ Cancel

```http
POST /api/v1/admin/commerce/orders/[id]/cancel
Content-Type: application/json

{ "warehouseId": "<warehouseId>" }
```

- Allowed unless the order is `shipped`, `completed`, or already `cancelled`.
- Releases the reservation for every item (`releaseStock()`), sets `cancelled`, notifies the customer.
- Does **not** create a refund transaction; record refunds manually via `POST /api/v1/admin/finance/transactions` (`type: 'out'`, `category: 'refund'`).
- Customer self-service: `POST /api/v1/customer/orders/cancel` with `{ orderId, reason }` - ownership is checked and only `pending` orders may be cancelled; the reason is appended to `order.note`.

---

## 8️⃣ Returns & refunds

```http
POST /api/v1/admin/commerce/orders/return
Content-Type: application/json

{
  "orderId": "<orderId>",
  "warehouseId": "<warehouseId>",
  "action": "restock",
  "items": [{ "itemId": "<itemId>", "quantity": 1 }]
}
```

- Per item: the requested quantity may not exceed `quantity - returnedQuantity`; `returnedQuantity` is accumulated on the order item.
- `action: 'restock'` -> `modifyStock(type: 'return_in')` (stock goes back). `action: 'discard'` -> no stock change.
- If anything is returned, a refund `PaymentTransaction` (`type: 'out'`, `category: 'refund'`, `status: 'completed'`) is created and `paymentStatus` becomes `refunded`.
- History entry `return`; no RMA document, no return-label generation, no approval workflow.

---

## 9️⃣ Status control surface

| Endpoint | Accepted values / actions |
|---|---|
| `POST /api/v1/admin/commerce/orders/[id]/confirm` | `pending -> processing` |
| `POST /api/v1/admin/commerce/orders/[id]/ship` | `processing -> shipped` (body `warehouseId` required) |
| `POST /api/v1/admin/commerce/orders/[id]/cancel` | any status except `shipped` / `completed` |
| `PATCH /api/v1/admin/commerce/orders/[id]/update-status` | `processing`, `shipped` (needs `warehouseId`), `completed`, `cancelled` |
| `PUT /api/v1/admin/commerce/orders/[id]` | `action: confirm | ship | cancel | complete`; or `items` array (diff update); otherwise a direct field update with history logging |

```
pending ──confirm──▶ processing ──ship──▶ shipped ──complete──▶ completed
   │                     │
   └─── cancel ──────────┘        cancel is rejected from shipped / completed /
                                   cancelled
```

---

## 📋 Listing & reading orders

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/admin/commerce/orders?page=&limit=&status=&paymentStatus=&customerId=&sort=` | Page pagination (`pagination.total`, `pages`), sorted `createdAt` desc by default |
| POST | `/api/v1/admin/commerce/orders/list` | Filtered, paginated list |
| GET | `/api/v1/admin/commerce/orders/[id]` | Order with populated customer/user/suppliers + `transactions` |
| GET | `/api/v1/admin/commerce/orders/[id]/history` | Change history |
| GET | `/api/v1/customer/orders?page=&...` | The logged-in customer's orders |
| GET | `/api/v1/customer/orders/[id]` | Order detail - this is the customer's tracking view |
| GET | `/api/v1/customer/dashboard` | Customer summary |

---

## 📊 Metrics

- Admin dashboard: `GET /api/v1/admin/dashboard` (order/post/customer counts and trends).
- Finance reports: `GET /api/v1/admin/finance/reports/top-products`, `revenue-chart`, `pnl`, `categories`, `stats`, `top-debtors` (see ../API_REFERENCE.md).
- There is no `/api/analytics/*` route family and no per-order public tracking endpoint.

---

## 🚫 Not implemented (removed from the previous revision)

- Statuses `confirmed`, `packed`, `delivered`, `return_initiated`, `returned` and the warehouse states `picking` / `packed`
- Warehouse picking, quality-check, packing endpoints (`/api/warehouse/order/*`), bulk warehouse actions
- Payment endpoints `/api/payment/initiate`, `/api/payment/webhook/[gateway]`, `/api/payment/[id]`, and real gateway SDKs (the only gateway surface is the mock `Payment` + admin webhook)
- SMS notifications, scheduled review invitations, reservation timeouts
- The legacy `/api/commerce/*`, `/api/warehouse/*`, `/api/analytics/*` prefixes (real prefix: `/api/v1/admin/commerce/*`)

---

## 🔗 Related Documentation

- [INVENTORY_MODULE.md](INVENTORY_MODULE.md) - Reservations and stock ledger
- [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md) - Purchase orders and stock-in
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) - Customers, segments, POS
- [QUOTATION_MODULE.md](QUOTATION_MODULE.md) - Quotations and quote-to-order flow
- [SHIPPING_MODULE.md](SHIPPING_MODULE.md) - Shipping carriers, rates, shipments & tracking
- [CATALOG_MODULE.md](CATALOG_MODULE.md) - Items and variants
- [../API_REFERENCE.md](../API_REFERENCE.md) - Full endpoint reference
- [../ARCHITECTURE.md](../ARCHITECTURE.md) - Project structure

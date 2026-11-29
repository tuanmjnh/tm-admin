# Inbound Goods Workflow

> Last verified against code: 2026-09-27

## Overview

The Inbound Workflow covers purchase orders (PO): creating a draft, placing it with the supplier, receiving goods, reconciling received vs ordered quantities, completing the PO (which increments inventory), and paying the supplier.

- API: `/api/v1/admin/inventory/purchase-orders/*` (6 handlers) + supplier/warehouse CRUD.
- Service: `server/services/purchaseOrder.service.ts` (all status transitions, reconciliation, atomic completion).
- UI: `app/pages/inventory/purchase-orders/*`, composables in `app/composables/inventory/useAdminInventory.ts`.
- Supplier portal (`/api/v1/supplier/*`) only exposes `GET /api/v1/supplier/dashboard` and `GET /api/v1/supplier/items` - suppliers do **not** acknowledge, ship, or track POs through this API.

---

## 📊 Workflow Diagram

```
Manual reorder trigger (low stock notification, see INVENTORY_MODULE.md)
        ↓
┌───────────────────────────────────────────────┐
│ 1. CREATE DRAFT          POST .../purchase-orders        status: draft   │
│    (edit while draft     PUT  .../purchase-orders/[id]                    │
│     - no action field)                                    │
└────────────────────────────┬──────────────────────────────┘
                             ↓ action: "place_order"
┌───────────────────────────────────────────────┐
│ 2. ORDERED - communicated to the supplier                  status: ordered  │
└────────────────────────────┬──────────────────────────────┘
                             ↓ action: "start_receive"
┌───────────────────────────────────────────────┐
│ 3. RECEIVING - goods arrive, staff counts them              status: receiving│
└────────────────────────────┬──────────────────────────────┘
                             ↓ action: "reconcile" (per item: received / rejected / note)
┌───────────────────────────────────────────────┐
│ 4. RECONCILED - quantities recorded, totalAmount recalculated                │
└────────────────────────────┬──────────────────────────────┘
                             ↓ action: "complete" (payment: debt | now | partial)
┌───────────────────────────────────────────────┐
│ 5. COMPLETED (all ordered qty received)                     status: completed│
│    or PARTIAL  (some short)                                status: pending   │
│                                                            - inventory += received delta
│                                                            - ledger row type "import"
│                                                            - item lastImportPrice updated
│                                                            - optional PaymentTransaction (out)
└───────────────────────────────────────────────┘

Cancel: action "cancel" (only from draft or ordered)          status: cancelled
Delete: DELETE .../purchase-orders/[id] (only draft or cancelled, soft delete)
```

Status enum (`PURCHASE_ORDER_STATUSES` in `shared/utils/constants.ts`):

```
draft  ordered  receiving  pending  completed  cancelled
```

`pending` means **partially received / not yet finalized** - it is set when a PO is completed but not all ordered quantities were received (unless `forceComplete: true`, which completes it anyway).

---

## 🏢 Supplier Management

### Supplier model - `server/models/Supplier.ts`

```typescript
interface Supplier {
  title: string                    // required (company name)
  code?: string
  phone?: string
  email?: string
  address?: string                 // single string, not a nested object
  description?: string
  avatar?: any
  rating: number                   // 0-5, default 0
  status: 'active' | 'inactive'    // default 'active'
  itemsSupplied: ObjectId[]        // ref items - the item <-> supplier link
  sort: number
  isDeleted: boolean
  history: ChangeData[]
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
```

There is no `paymentTerms`, `leadTime`, `taxId`, `riskLevel`, or performance-statistics field; performance endpoints do not exist.

### Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/admin/inventory/suppliers` | List |
| POST | `/api/v1/admin/inventory/suppliers` | Create |
| POST | `/api/v1/admin/inventory/suppliers/list` | Filtered, paginated list |
| PATCH/DELETE | `/api/v1/admin/inventory/suppliers` | Partial update / delete by ids |
| PUT | `/api/v1/admin/inventory/suppliers/sort` | Reorder |
| POST | `/api/v1/admin/inventory/suppliers/check` | Uniqueness check |
| GET/PUT/DELETE | `/api/v1/admin/inventory/suppliers/[id]` | Detail / update / soft delete |
| GET/PATCH | `/api/v1/admin/inventory/suppliers/[id]/items` | Read / replace `itemsSupplied` |
| GET | `/api/v1/admin/inventory/suppliers/[id]/history` | Change history |

Example create:

```http
POST /api/v1/admin/inventory/suppliers
Content-Type: application/json

{
  "title": "ABC Manufacturing Co.",
  "code": "SUP-001",
  "email": "procurement@abc-mfg.com",
  "phone": "+84912345678",
  "address": "456 Factory Road, Binh Thanh, HCMC",
  "rating": 4,
  "status": "active"
}
```

### Warehouse model - `server/models/Warehouse.ts`

`title` (required), `code` (unique, uppercase), `address` (string), `avatar`, `phone`, `status: 'active' | 'inactive'`, `description`, `sort`, `isDeleted`, `history`, timestamps. Endpoints mirror suppliers under `/api/v1/admin/inventory/warehouses` plus `GET/PUT .../warehouses/[id]/staff` (assign/list staff) and `.../[id]/history`.

---

## 📋 Purchase Order Model - `server/models/PurchaseOrder.ts`

```typescript
interface PurchaseOrder {
  code: string                     // required, unique, e.g. PO-2609-0001 (generateCodeCounter 'PO')
  supplierId?: ObjectId            // ref suppliers
  warehouseId?: ObjectId           // destination warehouse

  items: {
    itemId: ObjectId
    variantId?: ObjectId | null
    sku?: string
    title?: LocalizedString
    quantity?: number              // legacy / ordered quantity
    orderedQuantity?: number
    processedQuantity: number      // how much has been stock-in'd already (delta tracking)
    receivedQuantity: number       // from reconciliation
    rejectedQuantity: number       // from reconciliation
    purchasePrice?: number
    price?: number                 // alias
    note?: string                  // discrepancy note
    imeiCodes?: string[]
  }[]

  totalAmount?: number             // ACTUAL payable = sum(receivedQuantity * price)
  orderedTotalAmount?: number      // estimate = sum(orderedQuantity * price)
  status: 'draft' | 'ordered' | 'receiving' | 'pending' | 'completed' | 'cancelled'
  paymentStatus: 'unpaid' | 'paid' | 'partial' | 'refunded'   // default 'unpaid'
  paidAmount: number
  paymentMethod: 'cash' | 'banking' | 'cod' | 'card' | 'other'
  bankingDetails?: { bankName?, number?, owner?, qrCode? }

  expectedDeliveryDate?: number    // epoch ms
  reconcileNote?: string
  createdBy?: ObjectId             // ref users
  isDeleted: boolean
  history: ChangeData[]
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
```

There are no `poNumber`, `trackingNumber`, `carrier`, invoice fields, `qualityCheck*` flags, `autoCreated` / `sourceAlert` fields, or `estimatedShipDate`/`actualArriveDate` dates.

---

## 1️⃣ Create draft

```http
POST /api/v1/admin/inventory/purchase-orders
Content-Type: application/json

{
  "supplierId": "<supplierId>",
  "warehouseId": "<warehouseId>",
  "expectedDeliveryDate": 1772246400000,
  "items": [
    {
      "itemId": "<itemId>",
      "variantId": "<variantId>",
      "sku": "SKU-001",
      "title": { "en": "Product A" },
      "quantity": 100,
      "price": 50000
    }
  ]
}
```

- `supplierId`, `warehouseId` and a non-empty `items` array are required (400 otherwise).
- Each item is stored with `orderedQuantity = quantity`, `receivedQuantity = 0`, `rejectedQuantity = 0`, `processedQuantity = 0`.
- `code` is generated as `PO-YYMM-NNNN` (`generateCodeCounter('PO', 'purchase_orders', 'YYMM')`); `status` starts as `draft`; `totalAmount` / `orderedTotalAmount` are computed from prices.
- Response: `{ "success": true, "data": <po> }`. History entry `action: 'create'`.

### Edit draft

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
Content-Type: application/json

{ "supplierId": "...", "warehouseId": "...", "expectedDeliveryDate": 1772246400000, "items": [ ... ] }
```

Only drafts can be edited (`400 Cannot edit non-draft order`). Items are re-mapped (`orderedQuantity` reset to the new quantity, `receivedQuantity`/`rejectedQuantity` reset to 0) and totals recalculated.

---

## 2️⃣ Place order (`draft` -> `ordered`)

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
Content-Type: application/json

{ "action": "place_order" }
```

- Effect: `status = 'ordered'`, history `place_order`, admin notification "Purchase Order Placed" (actionUrl `/inventory/purchase-orders/[id]`).
- The UI uses `placeOrder()` in `app/composables/inventory/useAdminInventory.ts`.
- Delivery to the supplier (email, portal, phone) happens outside this API; there is no `send` action.

---

## 3️⃣ Start receiving (`ordered` -> `receiving`)

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
Content-Type: application/json

{ "action": "start_receive" }
```

Only valid from `ordered` (otherwise 400). History `start_receiving`.

---

## 4️⃣ Reconcile (record what actually arrived)

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
Content-Type: application/json

{
  "action": "reconcile",
  "items": [
    { "itemId": "<itemId>", "variantId": "<variantId>", "orderedQuantity": 100, "receivedQuantity": 98, "rejectedQuantity": 2, "note": "2 units damaged on arrival" },
    { "itemId": "<itemId2>", "receivedQuantity": 50, "rejectedQuantity": 0, "note": "" }
  ],
  "note": "Delivery 2026-09-27, partial short on SKU-001"
}
```

- Allowed while `status` is `receiving` or `pending`.
- Matching is done on `itemId` + `variantId`; each matched PO item gets `receivedQuantity`, `rejectedQuantity`, `note`.
- `totalAmount` is recalculated as `sum(receivedQuantity * price)`; `reconcileNote` stored.
- Validation: `items` required, each needs `itemId`, non-negative `receivedQuantity` / `rejectedQuantity`.
- `transactionService.updateDebtStatus(poId, 'PurchaseOrder')` runs afterwards so finance debt views stay in sync.
- History `reconcile`.

There is **no** goods-receipt document, no damage-report entity, and no quality-check step; the `note`/`rejectedQuantity` fields carry that information.

---

## 5️⃣ Complete (stock-in)

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
Content-Type: application/json

{
  "action": "complete",
  "note": "Stock in for delivery 1",
  "payment": { "type": "now", "amount": 4900000, "method": "banking" },
  "forceComplete": false
}
```

- Allowed only from `receiving` or `pending`, and reconciliation data must exist (`Cannot complete order. Reconciliation data not found...`).
- Runs in a Mongo transaction (falls back to non-transactional mode on standalone MongoDB).
- For every item, the **delta** `receivedQuantity - processedQuantity` is applied:
  1. `Inventory.quantityOnHand += delta` (upsert per item + variant + warehouse)
  2. `Item.lastImportPrice` / `variants.$.lastImportPrice = price`, and the supplier price (`supplierPrices`) is updated or pushed
  3. optional `imeiCodes` pushed to `item.imeiItems` / `variants.$.imeiItems`
  4. one `InventoryTransaction` row: `type: 'import'`, `referenceModel: 'PurchaseOrder'`, `unitCost = price`
- Payment (optional): `type: 'now'` pays the delta total (or `amount`), `type: 'partial'` pays `amount`, `type: 'debt'` pays nothing. A `PaymentTransaction` (`type: 'out'`, `category: 'purchase'`, `partnerType: 'Supplier'`, `status: 'completed'`) is created and `paymentStatus` becomes `paid` or `partial`, `paidAmount` accumulated.
- Status: `completed` if every item's `received >= ordered` (or `forceComplete: true`), otherwise `pending` (partial).
- After commit: `syncTotalStock()` for each touched item (updates `Item.stock`, may fire the low-stock notification) and an admin notification ("Goods Received (Completed/Partial)").
- History `complete`.

Repeat completes are supported: `processedQuantity` prevents double-counting the same received units.

---

## 6️⃣ Paying the supplier outside the completion step

- Manual ledger entry:

```http
POST /api/v1/admin/finance/transactions
Content-Type: application/json

{
  "amount": 9625000,
  "type": "out",
  "category": "purchase",
  "source": "admin",
  "method": "banking",
  "referenceId": "<poId>",
  "referenceModel": "PurchaseOrder",
  "referenceCode": "PO-2609-0001",
  "partnerId": "<supplierId>",
  "partnerType": "Supplier",
  "note": "Payment for PO-2609-0001"
}
```

(`category` in `sale | debt_collection | purchase | debt_payment` additionally requires `referenceId` or `referenceCode`.)

- Creating the transaction triggers `transactionService.updateDebtStatus(poId, 'PurchaseOrder')` when `category: 'purchase'`: it sums the PO's `type: 'out'` ledger rows and rewrites `paymentStatus` (`unpaid` / `partial` / `paid`) and `paidAmount`. (`updatePurchaseOrderPaymentStatus()` in `purchaseOrder.service.ts` does the same but is exported and never called.)
- Read side: `GET /api/v1/admin/inventory/purchase-orders/[id]` returns `{ data: { ...po, transactions: PaymentTransaction[] } }`.

There is **no** accounts-payable module, invoice endpoint, or three-way matching in the codebase.

---

## 7️⃣ Cancel and delete

```http
PUT /api/v1/admin/inventory/purchase-orders/[id]
{ "action": "cancel", "reason": "Demand forecast adjusted" }
```

- Allowed only from `draft` or `ordered`; sets `status = 'cancelled'`, history `cancel` with the reason.
- No supplier notification is sent by the system.

```http
DELETE /api/v1/admin/inventory/purchase-orders/[id]
```

- Only `draft` or `cancelled`; soft delete (`isDeleted = true`, `deletedAt`), history entry `delete`.
- List and detail queries exclude deleted POs.

---

## 📚 Listing & filtering

```http
GET /api/v1/admin/inventory/purchase-orders?status=ordered&paymentStatus=unpaid&supplierId=...&warehouseId=...&search=PO26&dateFrom=...&dateTo=...&cursor=...&limit=20
```

- Cursor pagination on `_id` descending (`nextCursor`), default `limit` 20.
- `search` matches the `code` by regex (case-insensitive).
- Populated: `supplierId` (title/code/email), `warehouseId` (title/code), `createdBy`.

---

## 🚫 Not implemented (removed from the previous revision)

- Supplier acknowledgment, shipment, tracking endpoints (`/acknowledge`, `/ship`, `/tracking`), `trackingNumber` / `carrier` fields and shipment timelines
- Goods receipt endpoint (`/api/warehouse/goods-receipt`), goods-arriving notifications, quality check, damage claims
- Supplier invoice upload, three-way match, accounts payable, `paymentStatus` on invoice
- PO analytics / supplier performance / metrics / report endpoints
- Bulk PO creation (`/purchase-order/bulk`), "send PO by email" action
- PO statuses `acknowledged`, `in_transit`, `received`, `partial`, `closed` (the real enum is `draft ordered receiving pending completed cancelled`)
- Automatic PO creation from low stock alerts (low stock only raises a notification - see INVENTORY_MODULE.md)

---

## 📝 Best practice notes for this codebase

1. Always reconcile before completing - completion without reconciliation data is rejected.
2. Use `forceComplete: true` for intentional short receipts; otherwise the PO stays `pending` and can be completed later.
3. Record supplier payments either as the `payment` object on complete or as a finance transaction with `referenceModel: 'PurchaseOrder'` so debt reports stay accurate.
4. Keep `itemsSupplied` up to date - it drives supplier suggestions on the stock detail screen.
5. Stock only increases through PO completion or explicit `POST /api/v1/admin/inventory/stock` movements; never edit `inventories` directly.

---

## 🔗 Related Documentation

- [INVENTORY_MODULE.md](INVENTORY_MODULE.md) - Stock records, transactions, low stock
- [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) - Outbound order fulfillment
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) - Customers, orders, POS
- [CATALOG_MODULE.md](CATALOG_MODULE.md) - Items and variants
- [../API_REFERENCE.md](../API_REFERENCE.md) - Full endpoint reference
- [../ARCHITECTURE.md](../ARCHITECTURE.md) - Project structure

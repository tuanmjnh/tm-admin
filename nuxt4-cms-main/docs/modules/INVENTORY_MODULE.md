# Inventory Management

> Last verified against code: 2026-09-27

## Overview

The Inventory module tracks stock for every item (or variant) in every warehouse, holds reservations for open orders, and records an immutable ledger of every stock change. Stock enters the system when a purchase order is completed, is reserved when an order is created, and is deducted when the order ships (POS sales deduct immediately).

- API surface: `/api/v1/admin/inventory/*` (37 handlers) plus two finance reports (`/api/v1/admin/finance/reports/inventory*`).
- UI: `app/pages/inventory/*` (stock, purchase-orders, suppliers, warehouses) and `app/composables/inventory/useAdminInventory.ts`.
- Service logic: `server/services/inventory.service.ts` (`syncTotalStock`, `modifyStock`, `reserveStock`, `releaseStock`).

---

## 📊 Stock Lifecycle

```
STOCK IN: complete a Purchase Order
  (action: complete -> Inventory.quantityOnHand += received delta, type 'import')
        ↓
AVAILABLE INVENTORY  (per itemId + variantId + warehouseId)
  available = quantityOnHand - quantityReserved
        ↓
Order created (admin / portal / public checkout)
  -> reserveStock(): quantityReserved += qty   (no onHand change, no ledger row)
        ↓
  Order cancelled -> releaseStock(): quantityReserved -= qty
  Order shipped   -> releaseStock() + modifyStock(type 'export'): quantityOnHand -= qty
  POS checkout    -> modifyStock(type 'export') directly (no reservation)
        ↓
Customer return (action 'restock')
  -> modifyStock(type 'return_in'): quantityOnHand += qty
        ↓
Item.stock / Item.reserved re-synced after every change (syncTotalStock)
Low stock: Item.stock < Item.minStock (default 5) -> admin notification
```

Ledger types (`INVENTORY_TRANSACTION_TYPES` in `shared/utils/constants.ts`):

```
import  export  return_in  return_out  transfer_in  transfer_out  adjustment_inc  adjustment_dec
```

There is no `StockMovement` model and no `in_transit` quantity state in the codebase.

---

## 🏭 Data Models

### Inventory - `server/models/Inventory.ts`

```typescript
interface Inventory {
  itemId: ObjectId                 // ref items, required
  variantId: ObjectId | null       // null for simple items
  warehouseId: ObjectId            // ref warehouses, required

  sku?: string                     // denormalized
  quantityOnHand: number           // default 0
  quantityReserved: number         // default 0
  binLocation?: string

  lowStockThreshold: number        // default 0 (schema field; see "Low stock" below)

  history: ChangeData[]
  createdAt: number                // epoch ms
  updatedAt: number
}

// Unique compound index: { itemId, variantId, warehouseId }
// available (computed) = quantityOnHand - quantityReserved
```

### InventoryTransaction (ledger) - `server/models/InventoryTransaction.ts`

```typescript
interface InventoryTransaction {
  code: string                     // unique, e.g. INV-2609-0001
  inventoryId: ObjectId            // ref inventories
  itemId: ObjectId
  variantId: ObjectId | null
  warehouseId: ObjectId

  type: 'import' | 'export' | 'return_in' | 'return_out'
      | 'transfer_in' | 'transfer_out' | 'adjustment_inc' | 'adjustment_dec'

  quantityChange: number           // signed
  previousQuantity: number
  newQuantity: number
  unitCost: number                 // default 0
  totalValue: number               // quantityChange * unitCost
  imeiCodes: string[]

  referenceId: ObjectId            // e.g. Order / PurchaseOrder / adjustment doc
  referenceCode?: string
  referenceModel: 'Order' | 'PurchaseOrder' | 'InventoryAdjustment' | 'InventoryTransfer' | ...

  reason?: string
  performerId?: ObjectId           // ref users
  createdAt: number
  updatedAt: number
}
```

### Warehouse - `server/models/Warehouse.ts`

```typescript
interface Warehouse {
  title: string                    // required
  code: string                     // unique, uppercase
  address?: string
  avatar?: object | null
  phone?: string
  status: 'active' | 'inactive'    // default 'active'
  description?: string
  sort: number
  isDeleted: boolean
  history: ChangeData[]
  createdAt: number
  updatedAt: number
  deletedAt: number | null
}
```

There is no `capacity` / `currentUtilization` / `manager` field on Warehouse.

### Denormalized item stock

`Item.stock` and `Item.reserved` (and the same fields on each variant) are read models maintained by `syncTotalStock(itemId)` after every inventory change. They power the catalog and the low-stock check; the source of truth for per-warehouse numbers is the `inventories` collection.

---

## 🔌 Inventory API

All endpoints require an admin session (`Authorization: Bearer <accessToken>`; permission checked via `hasPermission()`).

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/admin/inventory/sku?code=...&warehouseId=...` | Lookup item/variant by SKU or barcode, returns price + stock |
| GET | `/api/v1/admin/inventory/stock` | Stock list (aggregated per item/variant) |
| POST | `/api/v1/admin/inventory/stock` | Manual stock movement (import/export/transfer/adjustment) |
| POST | `/api/v1/admin/inventory/stock/list` | Raw inventory records (filtered, cursor paginated) |
| GET | `/api/v1/admin/inventory/stock/[id]?variantId=...` | Stock detail for one item across warehouses |
| GET | `/api/v1/admin/inventory/transactions` | Ledger list |
| GET/POST | `/api/v1/admin/inventory/purchase-orders` | PO list / create draft |
| GET/PUT/DELETE | `/api/v1/admin/inventory/purchase-orders/[id]` | PO read / update+actions / delete |
| GET/POST/PATCH/DELETE | `/api/v1/admin/inventory/suppliers` (+ `/list`, `/check`, `/sort`) | Supplier CRUD |
| GET/PUT/DELETE | `/api/v1/admin/inventory/suppliers/[id]` (+ `/items`, `/history`) | Supplier detail |
| GET/POST/PATCH/DELETE | `/api/v1/admin/inventory/warehouses` (+ `/list`, `/check`, `/sort`) | Warehouse CRUD |
| GET/PUT/DELETE | `/api/v1/admin/inventory/warehouses/[id]` (+ `/staff`, `/history`) | Warehouse detail, staff assignment |

### GET /api/v1/admin/inventory/stock

Query: `q` (sku/title/searchString regex), `warehouseId`, `lowStock=true`, `cursor`, `limit` (default 20).

- One row per item variant (unwinds `variants` for variable items, otherwise a single base row).
- Row fields: `itemId`, `variantId`, `sku`, `title`, `thumbnail`, `variantAttributes`, `quantityOnHand`, `quantityReserved`, `available`, `incoming`, `costPrice` (`lastImportPrice`), `retailPrice`, `isLowStock`, `paginationId`.
- `incoming` = quantity still outstanding on POs with `status: 'ordered'`.
- `isLowStock` = `available <= minStock` where `minStock` is the variant's or item's value, falling back to `5`.
- Cursor pagination on `paginationId` (descending).

### GET /api/v1/admin/inventory/stock/[id]

Path param is the **itemId**; optional `?variantId=`. Returns:

- `data`: per-warehouse rows (`warehouseName`, `quantityOnHand`, `quantityReserved`, `quantityIncoming` from POs in `ordered|receiving|pending`)
- `variantsStock`: per-variant `onHand` / `reserved` / `incoming` / `available`
- `lastSupplier` (from the most recent completed PO), `potentialSuppliers` (`itemsSupplied` contains the item), `product` summary

### POST /api/v1/admin/inventory/stock (manual movement)

```json
{
  "type": "import",
  "warehouse": "<warehouseId>",
  "toWarehouse": "<warehouseId>",
  "items": [{ "item": "<itemId>", "variant": "<variantId|null>", "quantity": 10 }],
  "note": "stock take correction",
  "reference": "REF-001"
}
```

Type mapping (all runs inside one Mongo transaction; each line writes an `InventoryTransaction` row and re-syncs item stock):

| `type` body value | Ledger `type` | Direction |
|---|---|---|
| `import`, `purchase_order` | `import` | + |
| `export`, `sell_order` | `export` | - |
| `return_order` | `return_in` | + |
| `damaged` | `adjustment_dec` | - |
| `transfer` | `transfer_out` (source) + `transfer_in` (to `toWarehouse`) | - / + |
| anything else | `adjustment_inc` | + |

- Transfer is **atomic**: both sides are written in the same transaction - there is no in-transit state, no receiving step, and no separate transfer document (`referenceModel: 'InventoryTransfer'` is written as a placeholder id).
- `warehouse` is validated to exist; `toWarehouse` is required for `transfer`.
- Response: `{ "success": true }`.

### GET /api/v1/admin/inventory/transactions

Query: `type`, `warehouseId`, `itemId`, `variantId`, `cursor` (epoch ms), `limit` (default 20), `fields`. Sorted `createdAt` desc, populated with warehouse/item/performer.

---

## 📉 Low Stock

- Threshold: `Item.minStock` (variant-level `minStock` preferred), fallback `5`.
- Detection happens inside `syncTotalStock()`: when total stock crosses from `>= threshold` to `< threshold`, admins receive a notification (`type: 'inventory'`, `actionUrl: /inventory/stock`).
- Surfacing: `GET /api/v1/admin/inventory/stock?lowStock=true` and the `isLowStock` flag on each row.
- **No automatic purchase order is created.** Reordering is manual: create a PO from the stock screen (`/inventory/purchase-orders/create`), see INBOUND_WORKFLOW.md.

---

## 🔗 Integration Points

### From purchase orders (stock in)

`completePurchaseOrder()` (`server/services/purchaseOrder.service.ts`) increments `quantityOnHand` by the received delta, writes `import` transactions referencing the PO, updates `lastImportPrice` / `supplierPrices`, then calls `syncTotalStock()`. Details: INBOUND_WORKFLOW.md.

### From customer orders (reserve / deduct)

| Event | Inventory effect |
|---|---|
| `commerceService.createOrder` | `reserveStock()` -> `quantityReserved += qty` on the target warehouse (first `status: 'active'` warehouse if none passed) |
| `commerceService.cancelOrder` | `releaseStock()` -> `quantityReserved -= qty` |
| `commerceService.shipOrder` | `releaseStock()` + `modifyStock(type: 'export')` -> real deduction and ledger row referencing the Order |
| `commerceService.checkoutPos` | `modifyStock(type: 'export')` immediately, order is created as `completed` |
| `commerceService.returnOrder(action: 'restock')` | `modifyStock(type: 'return_in')` |

**Known gap:** `reserveStock()` does not check availability - it only increments `quantityReserved`, so `available` can be driven negative (overselling is possible). `POST /api/v1/customer/checkout` contains a defensive `400 Insufficient stock...` branch for a message that no service currently throws.

### Notifications

`modifyStock()` notifies admins for `import`, `return_in`, `return_out`, `transfer_in`, `transfer_out`, `adjustment_inc`, `adjustment_dec` movements (actionUrl `/inventory/transactions`).

---

## 📊 Reports

There is **no** `/api/inventory/dashboard` or inventory-specific KPI endpoint. The general admin dashboard (`GET /api/v1/admin/dashboard`) contains only post/item/customer/order counts. Inventory reporting is done through:

| Method | Path | Returns |
|---|---|---|
| GET | `/api/v1/admin/finance/reports/inventory` | Transactions grouped by type for the current month + daily `import`/`export` counts for the last 30 days |
| GET | `/api/v1/admin/finance/reports/inventory-value?warehouseId=` | Per-warehouse `totalItems` and `totalValue` (`quantityOnHand * lastImportPrice`) + global summary |
| GET | `/api/v1/admin/inventory/transactions?type=...` | Movement history (use as a stock card) |
| GET | `/api/v1/admin/inventory/stock?lowStock=true` | Low stock list |
| GET | `/api/v1/admin/inventory/stock/[id]` | Per-warehouse levels, incoming, suppliers for one item |

---

## 🚫 Not implemented (removed from the previous revision)

The previous revision of this document described features that do not exist in the codebase; they were removed rather than corrected:

- `StockMovement` model, physical-count sessions, reconciliation reports, damage/loss reports
- `LowStockAlert` collection and auto-created purchase orders (`sourceAlert`, `autoCreated`)
- Endpoints `/api/inventory/*`, `/api/warehouse/*`, `/api/inbound/*` (legacy prefix - the real prefix is `/api/v1/admin/inventory/*`)
- Inventory dashboard, aging report, warehouse utilization/capacity metrics
- `quantity.damaged` / `quantity.lost` / `IN_TRANSIT` quantity states, `reorderPoint` / `reorderQuantity` / `safetyStock` fields
- Transfers with a receiving step (`in-transit` -> `completed`); the real transfer is a single atomic two-sided write

---

## 🔗 Related Documentation

- [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md) - Purchase orders and stock-in
- [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) - Order fulfillment and reservations
- [CATALOG_MODULE.md](CATALOG_MODULE.md) - Items, variants, `minStock`
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) - Orders and customers
- [../API_REFERENCE.md](../API_REFERENCE.md) - Full endpoint reference
- [../ARCHITECTURE.md](../ARCHITECTURE.md) - Project structure

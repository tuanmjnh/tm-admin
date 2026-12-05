# Quotation Module

> Last verified against code: 2026-10-19

## Overview

The Quotation Module provides a comprehensive B2B turn-based quotation and pricing negotiation system for wholesale, project, and large-order business operations. It enables administrators and customers to negotiate prices, quantities, and terms through an auditable versioned workflow, calculate real-time profitability margins, and seamlessly convert confirmed quotes into official commerce orders with stock reservation.

**Related documentation:** [COMMERCE_MODULE.md](COMMERCE_MODULE.md) · [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) · [CATALOG_MODULE.md](CATALOG_MODULE.md) · [../API_REFERENCE.md](../API_REFERENCE.md)

---

## 1. Quotation Lifecycle & Turn-based Negotiation

The negotiation workflow guarantees strict turn-based editing and prevents race conditions between administrators and customers:

```text
[Customer / Admin]
       │
       ├─► draft ───────────────► submitted (Customer requests quote)
       │                              │
       │                              ▼
       └─► quoted ◄─────────────► revision_requested (Customer asks changes)
              │ (Admin sends quote)           ▲
              ▼                              │
          confirmed ──────────────────────────┘
              │ (Customer or Admin locks price)
              ▼
          converted ──► Generates Order & Reserves Stock
```

### 1.1 Status State Machine

| Status | Code | Allowed Editors | Description |
|---|---|---|---|
| **Draft** | `draft` | Creator (Admin or Customer) | Draft stage; not visible to the other party until submitted or sent. |
| **Submitted** | `submitted` | Admin | Customer has submitted a formal RFQ (Request for Quotation); pending admin review. |
| **Quoted** | `quoted` | Customer (Actions: Confirm / Request Revision / Cancel) | Admin has sent formal quotation with quoted prices and discounts; awaiting customer response. |
| **Revision Requested** | `revision_requested` | Admin | Customer has proposed alternative quantities, requested prices (`requestedPrice`), or notes; awaiting admin revised quote. |
| **Confirmed** | `confirmed` | System / Admin | Agreement reached by both parties; price and quantities locked; ready for order conversion. |
| **Converted** | `converted` | None (Read-only) | Official `Order` document generated (`convertedOrderId`); inventory reserved. |
| **Rejected** | `rejected` | None | Rejected by admin or customer. |
| **Expired** | `expired` | None | Passed `validUntil` date without confirmation. |
| **Cancelled** | `cancelled` | None | Cancelled by either party. |

---

## 2. Security & Data Sanitization

A core architectural guardrail is the **strict confidentiality of product import prices, costs, and profit margins**:
- In `server/services/quotation.service.ts`, the helper `sanitizeForCustomer(quotation)` is applied to all `/api/v1/customer/quotations/*` responses.
- The following fields are completely stripped before reaching the client:
  - `estimatedCost`: Total estimated cost based on supplier/inventory import prices.
  - `estimatedProfit`: Total gross margin amount.
  - `internalNote`: Private notes between administrators.
  - `items[].importPrice`: Specific product import price.
  - `items[].supplierId`: Vendor/supplier identity.
- Customer views only receive: `itemName`, `sku`, `attributes`, `thumbnail`, `uom`, `basePrice`, `quotedPrice`, `requestedPrice`, `quantity`, `itemsPrice`, `discountAmount`, `shippingFee`, `totalAmount`, `adminNote`, `customerNote`.

---

## 3. Database Schema (`quotations`)

Mongoose model: `server/models/Quotation.ts`

```json
{
  "code": "QUO-2610-0001",
  "version": 1,
  "customerId": "ObjectId (ref: customers, indexed)",
  "userId": "ObjectId (ref: users, creator)",
  "assignedStaffId": "ObjectId (ref: users, staff in charge)",
  "channel": "admin | portal",
  "status": "draft | submitted | quoted | revision_requested | confirmed | converted | rejected | expired | cancelled",
  "validUntil": 1792454400000,
  "warehouseId": "ObjectId (ref: warehouses)",
  "convertedOrderId": "ObjectId (ref: orders, default null)",
  "items": [
    {
      "itemId": "ObjectId (ref: items, required)",
      "variantId": "ObjectId | null",
      "supplierId": "ObjectId | null (Admin only)",
      "itemName": "iPhone 16 Pro Max 256GB Desert Titanium",
      "sku": "IP16PM-256-DES",
      "attributes": { "color": "Desert Titanium", "storage": "256GB" },
      "thumbnail": "https://res.cloudinary.com/.../img.png",
      "uom": "cái",
      "importPrice": 29000000,
      "basePrice": 34990000,
      "quotedPrice": 32500000,
      "requestedPrice": 32000000,
      "quantity": 10,
      "note": "Ưu đãi khách hàng thân thiết"
    }
  ],
  "itemsPrice": 325000000,
  "discountAmount": 5000000,
  "shippingFee": 500000,
  "totalAmount": 320500000,
  "estimatedCost": 290000000,
  "estimatedProfit": 30500000,
  "shippingAddress": {
    "fullName": "Nguyễn Văn A",
    "phone": "0987654321",
    "street": "123 Lê Lợi",
    "ward": "Bến Nghé",
    "district": "Quận 1",
    "city": "Hồ Chí Minh",
    "country": "Vietnam"
  },
  "customerNote": "Giao hàng giờ hành chính trước ngày 25",
  "adminNote": "Báo giá có hiệu lực trong vòng 7 ngày làm việc",
  "internalNote": "Giá nhập đàm phán riêng từ Nhà phân phối Synnex FPT",
  "isDeleted": false,
  "history": [],
  "createdAt": 1792400000000,
  "updatedAt": 1792401000000
}
```

---

## 4. Endpoints Reference (11 Routes)

### 4.1 Admin Endpoints (`/api/v1/admin/commerce/quotations/*`)

| Method | Path | Handler | Description |
|---|---|---|---|
| `GET` | `/api/v1/admin/commerce/quotations` | `index.get.ts` | Basic cursor-paginated list |
| `POST` | `/api/v1/admin/commerce/quotations/list` | `list.post.ts` | Filtered list (`q`, `status`, `customerId`, `assignedStaffId`, `startDate`, `endDate`, `cursor`, `limit`) |
| `POST` | `/api/v1/admin/commerce/quotations` | `index.post.ts` | Create new quotation (`action`: `'draft'` \| `'send_quote'`) |
| `GET` | `/api/v1/admin/commerce/quotations/[id]` | `[id]/index.get.ts` | Quotation detail (includes cost and profit breakdown) |
| `PUT` | `/api/v1/admin/commerce/quotations/[id]` | `[id]/index.put.ts` | Update quotation content & status transition (`action`: `'send_quote'` \| `'confirm'` \| `'reject'` \| `'cancel'`) |
| `POST` | `/api/v1/admin/commerce/quotations/[id]/convert` | `[id]/convert.post.ts` | Convert confirmed quotation to commerce `Order` |
| `GET` | `/api/v1/admin/commerce/quotations/[id]/history` | `[id]/history.get.ts` | Audit change log trail |
| `POST` | `/api/v1/admin/commerce/quotations/product-search` | `product-search.post.ts` | Advanced product search with available stock and supplier prices |

### 4.2 Customer Portal Endpoints (`/api/v1/customer/quotations/*`)

| Method | Path | Handler | Description |
|---|---|---|---|
| `GET` | `/api/v1/customer/quotations` | `index.get.ts` | List quotations owned by the authenticated customer (sanitized) |
| `POST` | `/api/v1/customer/quotations` | `index.post.ts` | Submit RFQ or save customer draft |
| `GET` | `/api/v1/customer/quotations/[id]` | `[id]/index.get.ts` | Customer quotation detail (enforces `customerId` ownership + sanitizes costs) |
| `PUT` | `/api/v1/customer/quotations/[id]` | `[id]/index.put.ts` | Customer action (`'request_revision'`, `'confirm'`, `'cancel'`, `'draft'`, `'submit'`) |

---

## 5. Order Conversion Process

When an administrator executes `POST /api/v1/admin/commerce/quotations/[id]/convert`:
1. Validates `status === 'confirmed'` and `convertedOrderId === null`.
2. Converts quotation items to order items where `price = quotation.items[].quotedPrice`.
3. Calls `commerceService.createOrder()` with buyer information and shipping snapshot.
4. `inventoryService.reserveStock()` reserves inventory for the newly created order.
5. Updates `quotation.status = 'converted'` and sets `quotation.convertedOrderId = order._id`.
6. Sends immediate notifications to customer and administration with direct links to the new order.

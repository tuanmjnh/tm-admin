# Shipping & Carrier Integration Module (Shipping Module)
> Last verified against code: 2026-10-19  
> Target version: Nuxt4 CMS v1.3.0

---

## 1. Overview & Architectural Principles

The Shipping & Carrier Integration Module (`Shipping Module`) manages third-party carrier configurations (Viettel Post, Vietnam Post, SPX Express) combined with **Manual / Self-managed Delivery** workflows.

### Core Principles:
1. **Absolute Flexibility (Self-Managed Delivery)**:
   - During order creation (`Create Order / Checkout / Convert Quote`), selecting a carrier is **optional**.
   - The default shipping method can be `carrierCode: 'manual'`, enabling custom negotiation or free shipping (`shippingFee: 0`).
   - When fulfilling orders (`Ship Order`), administrators can choose **"Manual / In-house Delivery"** (assign internal couriers, local delivery, store pick-up, etc.) without requiring external third-party API calls.
2. **Extensible Adapter Architecture (`IShippingAdapter`)**:
   - All integrated carriers implement the unified interface `IShippingAdapter` (`server/modules/shipping/types.ts`).
   - Supports authentication token management, rate calculation (`calculateRates`), shipment creation (`createShipment`), shipment cancellation (`cancelShipment`), real-time tracking history (`getTrackingDetail`), and incoming webhook parsing (`parseWebhook`).
3. **Credential Security**:
   - All passwords, API keys, App Secrets, and Webhook Secrets are encrypted using AES-256-GCM (`server/modules/totp/encryption.ts`) and masked in `toJSON()` within the `ShippingCarrier` model.
4. **Hybrid Synchronization Mechanism**:
   - Shipments automatically update tracking logs and current locations in real-time via Webhook (`POST /api/v1/public/shipping/webhook/[carrier]`).
   - Features active pull synchronization with a 10-minute cache window when viewing order details to prevent excessive carrier API calls.

---

## 2. Schemas & Database Models

### 2.1. Shipping Carrier (`server/models/ShippingCarrier.ts` - Collection: `shipping_carriers`)
```ts
interface IShippingCarrierDocument {
  code: 'viettel_post' | 'vnpost' | 'spx_express' | 'manual'
  title: string
  description?: string
  logo?: string
  environment: 'sandbox' | 'production'
  isConnected: boolean
  isActive: boolean
  isDefault: boolean
  credentials: {
    username?: string
    password?: string // Encrypted AES-256-GCM
    appId?: string
    appSecret?: string // Encrypted AES-256-GCM
    customerCode?: string
    accessToken?: string // Encrypted AES-256-GCM
    tokenExpiresAt?: number
    webhookSecret?: string // Encrypted AES-256-GCM
  }
  warehouseMappings: Array<{
    warehouseId: ObjectId
    carrierStoreId?: string
    senderName?: string
    senderPhone?: string
    provinceCode?: string
    districtCode?: string
    wardCode?: string
    address?: string
  }>
  settings: {
    defaultServiceCode?: string
    payer: 'shop' | 'customer'
    autoCompleteOrderOnDelivered: boolean
    defaultNote?: string
  }
}
```

### 2.2. Shipment (`server/models/Shipment.ts` - Collection: `shipments`)
```ts
interface IShipmentDocument {
  code: string // Internal shipment code: SHPYYMMxxxx
  orderId: ObjectId // Ref 'orders'
  orderCode: string
  warehouseId?: ObjectId // Ref 'warehouses'
  carrierCode: 'viettel_post' | 'vnpost' | 'spx_express' | 'manual'
  carrierName: string
  serviceCode?: string
  serviceName?: string
  trackingNumber: string // Tracking number from carrier or manual code
  status: 'ready_to_pick' | 'picking' | 'picked' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'delivery_failed' | 'returning' | 'returned' | 'cancelled'
  rawStatus?: string
  codAmount: number
  shippingFee: number
  weight: number
  dimensions: { length: number, width: number, height: number }
  currentLocation?: string
  labelUrl?: string
  deliveredAt?: number
  estimatedDeliveryAt?: number
  trackingLogs: Array<{
    timestamp: number
    status: string
    rawStatus?: string
    location?: string
    description: string
  }>
}
```

---

## 3. API Endpoints Reference (11 Routes)

### 3.1. Carrier Configuration (Admin)
| Method | Endpoint | Handler | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/settings/shipping` | `index.get.ts` | List all shipping carrier configurations |
| `POST` | `/api/v1/admin/settings/shipping` | `index.post.ts` | Save credentials and test connection (`verifyAndConnect`) |
| `PUT` | `/api/v1/admin/settings/shipping/status` | `status.put.ts` | Toggle carrier activation (`isActive`) or set as default (`isDefault`) |
| `POST` | `/api/v1/admin/settings/shipping/disconnect` | `disconnect.post.ts` | Disconnect carrier and wipe encrypted credentials |
| `PUT` | `/api/v1/admin/settings/shipping/[code]` | `[code]/index.put.ts` | Update warehouse mappings (`warehouseMappings`) and general settings |

### 3.2. Shipments & Rate Calculation (Admin)
| Method | Endpoint | Handler | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/admin/shipping/rates` | `rates.post.ts` | Fetch real-time rate quotes across enabled carriers |
| `GET` | `/api/v1/admin/shipping/shipments` | `shipments/index.get.ts` | Cursor-paginated shipment list with filters |
| `GET` | `/api/v1/admin/shipping/shipments/[id]/track` | `[id]/track.get.ts` | Get tracking logs and trigger force sync (`?refresh=true`) |
| `POST` | `/api/v1/admin/shipping/shipments/[id]/cancel` | `[id]/cancel.post.ts` | Cancel shipment on carrier system and update internal record |

### 3.3. Customer Portal & Public Webhooks
| Method | Endpoint | Handler | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/customer/orders/[id]/tracking` | `tracking.get.ts` | Customer portal tracking timeline for customer orders |
| `POST` | `/api/v1/public/shipping/webhook/[carrier]` | `[carrier].post.ts` | Public webhook receiver for carrier status push notifications |

---

## 4. Fulfillment Workflow (Ship Order Workflow)

```mermaid
graph TD
    A[Order: processing] --> B{Select Delivery Method}
    B -->|Manual / In-house| C[Create Internal Shipment: manual]
    B -->|Integrated Carrier| D[Call Carrier API: Viettel / VNPost / SPX]
    D --> E[Obtain trackingNumber & shipping labelUrl]
    C --> F[Physical stock release: releaseStock + modifyStock export]
    E --> F
    F --> G[Update order.shippingInfo & orderStatus: shipped]
    G --> H[Dispatch fulfillment notification to Customer]
```

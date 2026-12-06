# 03 — Data Model Inventory (MongoDB Atlas + Mongoose)

> **Historical / out of sync (`MASTER.md` §4).** This file lists 23 models, whereas `tm-admin` now has **32** models in `server/models/*.ts`. For the verified schema, index and risk inventory, read [`../audit/DATABASE_AUDIT.md`](../audit/DATABASE_AUDIT.md).

All 23 Mongoose models reside strictly in `server/models/*.ts` with `import 'server-only'` and hot-reload-safe model registration (`conn.models.<Name> || conn.model(...)`) to prevent `OverwriteModelError`.

| # | Model File | Collection | Key Indexes & Invariants |
| --- | --- | --- | --- |
| 1 | `Account.ts` | `accounts` | Unique lowercase `email`; `role` (`admin`\|`staff`\|`customer`\|`supplier`); `passwordHash` (`scrypt`) never serialized to clients. |
| 2 | `AuditLog.ts` | `audit_logs` | Indexed by `createdAt: -1` and `(module, createdAt: -1)`. |
| 3 | `Category.ts` | `categories` | Unique `code` / localized `slug` per locale. |
| 4 | `Company.ts` | `companies` | Singleton `key: 'primary'` storing brand, legal, tax, and localized company info. |
| 5 | `Customer.ts` | `customers` | Indexed contact phone/email and customer segment. |
| 6 | `FinanceTransaction.ts` | `finance_transactions` | Integer minor units (VND); receipt/expense vouchers with approval state. |
| 7 | `Inquiry.ts` | `inquiries` | Customer & supplier portal submissions (`type`, `status`, `priority`, `ticketCode`). |
| 8 | `Language.ts` | `languages` | Unique `code`; `isDefault` & `enabled` flags for multi-locale CMS resolution. |
| 9 | `MediaAsset.ts` | `media_assets` | Asset metadata, folder organization, and URL references. |
| 10 | `MenuItem.ts` | `menu_items` | Hierarchical navigation links by location (`header`, `footer`) and sort order. |
| 11 | `Notification.ts` | `notifications` | In-app operational alerts with read/unread tracking. |
| 12 | `Order.ts` | `orders` | Unique `orderCode`; integer totals; `channel` (`pos`\|`website`\|`wholesale`); atomic stock decrement. |
| 13 | `Post.ts` | `posts` | Localized `Map<string, string>` fields + sparse unique `(slugIndex.locale, slugIndex.value)`; sanitized HTML body. |
| 14 | `Product.ts` | `products` | Unique uppercase `sku`; localized name/slug/description; integer `price` & non-negative `stock >= 0`. |
| 15 | `Promotion.ts` | `promotions` | Discount codes, validity window, and redemption counters. |
| 16 | `PurchaseOrder.ts` | `purchase_orders` | Unique `poCode`; auto-increments inventory + writes `StockMovement` on `received`. |
| 17 | `Role.ts` | `roles` | Unique `code`; granular 11-module × 5-action RBAC permission matrix. |
| 18 | `Staff.ts` | `staff` | HR directory, role linkage, attendance, and payroll salary records. |
| 19 | `StaticPage.ts` | `static_pages` | Localized static pages & SEO metadata for TM-Site consumption. |
| 20 | `StockMovement.ts` | `stock_movements` | Immutable inventory ledger (`in`\|`out`\|`transfer`\|`adjust`) linked to SKU and warehouse. |
| 21 | `Supplier.ts` | `suppliers` | Unique `supplierCode`; contact phone verified on Supplier Portal PO lookups. |
| 22 | `SystemConfig.ts` | `system_configs` | Singleton `key: 'primary'` storing localization, date/time, multi-currency, and `publishToWebsite` gate. |
| 23 | `Warehouse.ts` | `warehouses` | Multi-warehouse locations and active status flags. |

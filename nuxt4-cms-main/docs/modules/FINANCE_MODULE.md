# Finance Module

> Last verified against code: 2026-09-27

## Overview

The Finance module provides a complete ledger, payments gateway, debt management, and reporting suite.

- **Pages**: `app/pages/finance/*` — center (dashboard), transactions, payments, debts, reports
- **Composables**: `app/composables/finance/useTransaction.ts`, `useFinanceReport.ts`, `usePayment.ts`
- **API**: `/api/v1/admin/finance/*` — transactions (2), payments (2), reports (11)
- **Models**: `PaymentTransaction`, `Payment` (gateway), `Order`/`PurchaseOrder` for debt context
- **Service logic**: `server/services/transaction.service.ts`, `payment.service.ts`, `financeReport.service.ts`

---

## 1. Pages & UI

### 1.1 `/finance` → `/finance/center`
Redirects to the Financial Center (dashboard). See `app/pages/finance/index.vue:4`.

### 1.2 Financial Center — `/finance/center` (`center.vue`)
- **KPI cards**: Revenue, Expense, Gross Profit, Net Cash Flow (from `useFinanceReport().dashboardStats`)
- **Income vs Expense chart**: stacked bar chart over the selected date range (`/api/v1/admin/finance/reports/revenue-chart`)
- **Top Debtors widget**: infinite-scroll list of customers with unpaid balances (`/api/v1/admin/finance/reports/top-debtors`)
- **Cash Summary**: Receivables (orange) and Payables (rose) from dashboard stats
- **Shortcuts slide-over**: quick links to Transactions (in/out), Debts, Reports
- Date range picker drives all fetches (`watch` on `dateRange`)

### 1.3 Transaction Ledger — `/finance/transactions` (`transactions.vue`)
- **Summary row**: Income (green), Expense (red), Balance (primary/amber)
- **Filters**: keyword (debounced), type (`in`/`out`), category (from `transaction_category` system data), source (`pos`/`portal`/`admin`/`import`), date range
- **Table columns**: Code, Created By, Date, Reference (code + category), Category, Type (badge), Amount (±)
- **Actions**: View details (slide-over), Copy code/ref code, Create new (modal → `FinanceTransactionForm`)
- **Pagination**: cursor-based load-more, footer shows record count
- Uses `useTransaction()` composable → `GET/POST /api/v1/admin/finance/transactions`

### 1.4 Payment Gateway — `/finance/payments` (`payments.vue`)
- **Table**: Code, Date/Time, Gateway Transaction ID, Method, Amount, Status
- **Filters**: search (code/order/customer), method (`cod`/`online`), status (`pending`/`success`/`failed`)
- **View gateway response**: tooltip button (debug)
- Uses `usePayment()` → `GET /api/v1/admin/finance/payments`

### 1.5 Debts — `/finance/debts` (`debts.vue`)
- **Toggle**: Receivables (Customers) / Payables (Suppliers)
- **KPIs**: Total Receivables/Payables, Net Debt Balance
- **Table per partner**: Name, Total Bought, Total Paid, Debt (red/green badge), Last Activity
- **Row actions**: Ledger (slide-over → `LazyFinancePartnerLedger`), Settlement (modal → `FinanceTransactionForm` with pre-filled `debt_collection`/`debt_payment` category)
- **Search**: keyword on partner name/phone (debounced)
- **Load more**: cursor pagination on debt amount desc
- Uses `useFinanceReport().fetchDebtDetails()` → `GET /api/v1/admin/finance/reports/debt-details`

### 1.6 Reports — `/finance/reports` (`reports.vue`)
Three tabs:
1. **Profit & Loss (P&L)**: waterfall KPIs (Revenue, COGS, Gross Profit, OpEx, Net Profit + margin), revenue over time line chart, receivables summary
2. **Products**: Category performance (Revenue, COGS, Profit, Margin %), Top selling products (with thumbnail/SKU)
3. **Debts & Assets**: Partner debt details (same as `/finance/debts` but with Settlement button inline), Inventory Value per warehouse (total items + valuation), Receivables/Payables cards
- All tabs respect date range; Debts tab has Customer/Supplier toggle
- Uses `useFinanceReport()` for all fetches

---

## 2. Data Models

### 2.1 PaymentTransaction (Ledger) — `server/models/PaymentTransaction.ts`

```typescript
interface IPaymentTransaction extends mongoose.Document {
  code: string;                    // unique, e.g. PT-2609-0001 (YYMM + counter)
  amount: number;                  // required
  type: 'in' | 'out';              // TRANSACTION_TYPES_ENUM
  category: string;                // free string; seeded categories below
  source: 'pos' | 'portal' | 'admin' | 'import'; // TRANSACTION_SOURCES_ENUM, default 'admin'
  referenceId?: ObjectId;          // Order / PurchaseOrder / Other
  referenceModel: 'Order' | 'PurchaseOrder' | 'Other' | 'None'; // REF_MODELS_ENUM
  referenceCode?: string;          // human-readable, e.g. ORD-123456
  partnerId?: ObjectId;            // Customer / Supplier / Employee / Other
  partnerType: 'Customer' | 'Supplier' | 'Employee' | 'Other'; // PARTNER_TYPES_ENUM
  method: 'cash' | 'banking' | 'cod' | 'card' | 'other'; // PAYMENT_METHODS_ENUM, default 'cash'
  status: 'pending' | 'completed' | 'failed'; // TRANSACTION_STATUSES_ENUM, default 'completed'
  note?: string;
  bankingDetails?: BankAccountSchema;
  createdBy: ObjectId;             // ref users
  createdAt: number;               // epoch ms
  updatedAt: number;
}
```

**Indexes**: `code` (unique), implicit `_id`.

### 2.2 Payment (Gateway) — `server/models/Payment.ts`

```typescript
interface IPaymentDocument extends mongoose.Document {
  code: string;                    // unique, e.g. PMT-2609-0001
  orderId: ObjectId;               // ref orders, required
  customerId: ObjectId;            // ref customers
  method: 'cod' | 'banking' | 'momo' | 'stripe' | 'paypal'; // PAYMENT_GATEWAY_METHODS_ENUM
  amount: number;
  currency: string;                // default 'VND'
  content?: string;
  status: 'pending' | 'processing' | 'success' | 'failed' | 'refunded' | 'expired'; // PAYMENT_GATEWAY_STATUSES_ENUM
  gatewayTransactionId: string;    // gateway-side TID
  gatewayResponse: object;         // full webhook payload log
  paymentUrl: string;              // mock redirect URL
  ipAddress?: string;
  paidAt?: number;                 // epoch ms on success
  expiredAt: number;               // default +15 min from creation
}
```

**Indexes**: `orderId`, `customerId`, `gatewayTransactionId` (for webhook lookup).

### 2.3 Transaction Categories (seeded) — `server/data/seed-data/system-data.ts:713-816`

| Code | Label (EN) | Type | Icon | Notes |
|------|------------|------|------|-------|
| `sale` | Sales | `in` | shopping-cart | Auto-created on successful payment |
| `purchase` | Inventory Purchase | `out` | package-plus | Manual or PO completion |
| `rent` | Rent | `out` | home | |
| `marketing` | Marketing | `out` | megaphone | |
| `utilities` | Utilities | `out` | zap | |
| `refund` | Refund | `out` | undo-2 | |
| `service_fee` | Service Fee | `out` | settings | |
| `debt_collection` | Debt Collection | `in` | wallet | **Used in debt settlement flow** |
| `debt_payment` | Debt Repayment | `out` | arrow-right-circle | **Used in debt settlement flow** |
| `salary` | Salary | `out` | users | |
| `salary_bonus` | Bonus | `out` | award | |
| `salary_advance` | Salary Advance | `out` | hand-coins | |
| `other` | Other | `any` | more-horizontal | |
| `system` | System | — | monitor | User type category |

**Note**: `category` is a free string in the schema; the above are seeded `SystemData` entries of `type: 'transaction_category'`. The `meta.type` field (`in`/`out`/`any`) is used by the UI for defaults.

---

## 3. API Endpoints

### 3.1 Transactions

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/admin/finance/transactions` | List with filters (page/cursor, type, source, date range, keyword); returns `summary: { income, expense, balance }` |
| POST | `/api/v1/admin/finance/transactions` | Create ledger entry (transaction + auto debt update); runs in Mongo transaction |

**GET query params**: `page`, `limit` (default 20), `cursor`, `type` (`in`/`out`), `source` (`pos`/`portal`/`admin`/`import`), `startDate`/`endDate` (epoch ms), `keyword` (matches `referenceCode`, `note`, `code`).

**POST body** (validated by `createTransactionSchema`):
```json
{
  "amount": 1000000,
  "type": "in",
  "category": "sale",
  "source": "admin",
  "method": "cash",
  "referenceId": "ObjectId",
  "referenceModel": "Order",
  "referenceCode": "ORD-123456",
  "partnerId": "ObjectId",
  "partnerType": "Customer",
  "status": "completed",
  "note": "Manual entry",
  "bankingDetails": { "bankName": "...", "number": "...", "owner": "..." }
}
```

**Behavior** (`transactionService.create`):
1. Resolves `referenceId` from `referenceCode` if provided (looks up Order or PurchaseOrder by code).
2. Generates `code` via `generateCodeCounter('PT', 'payment_transactions', 'YYMM', 4)`.
3. Creates `PaymentTransaction` document.
4. **Updates debt status** on the referenced Order/PurchaseOrder if:
   - Category is `sale` or `debt_collection` (for Orders, type `in`)
   - Category is `purchase` or `debt_payment` (for PurchaseOrders, type `out`)
   - Recalculates `paidAmount` and `paymentStatus` (`unpaid`/`partial`/`paid`) by summing completed transactions.
5. Sends notifications to admins and customer (if partnerType = Customer).

### 3.2 Payments (Gateway)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/v1/admin/finance/payments` | List gateway payments (filters: q, method, status, date range) |
| POST | `/api/v1/admin/finance/payments/webhook` | Receive gateway callback |

**Webhook** (`paymentService.processWebhook`):
- Reads body + `x-signature` header (signature verification is **mocked** — commented out).
- Finds `Payment` by `gatewayTransactionId`.
- Updates status to `success`/`failed` based on `data.status === 'success'` or `resultCode === 0`.
- On success: **auto-creates a ledger transaction** (`sale`, `in`, `source: 'portal'`, linked to Order & Customer).
- Returns `{ success: true, data: payment }`.

**Mock payment URL**: `paymentService.createPaymentUrl()` generates `https://payment-gateway-mock.com/pay/TRANS_<timestamp>_<random>` — **this is a mock, not a real gateway integration**. Production would replace this with Momo/Stripe/etc.

### 3.3 Reports

All under `/api/v1/admin/finance/reports/*`:

| Method | Path | Purpose | Key Service Call |
|--------|------|---------|------------------|
| GET | `/` | Overview: dashboard stats + 30-day chart | `reportService.getDashboardStats()`, `getRevenueChart()` |
| GET | `/stats` | KPIs for date range | `getDashboardStats({ startDate, endDate })` |
| GET | `/revenue-chart` | Daily income/outcome + order revenue/count | `getRevenueChart({ startDate, endDate })` |
| GET | `/pnl` | Profit & Loss statement | `getPnLStatement(startDate, endDate)` |
| GET | `/categories` | Sales by category (revenue, COGS, profit, margin) | `getCategoryPerformance()` |
| GET | `/top-products` | Top products by revenue (cursor pagination) | `getTopProducts({ limit, cursor, startDate, endDate })` |
| GET | `/top-debtors` | Top customers by unpaid amount (cursor) | `getTopDebtors({ limit, cursor, startDate, endDate })` |
| GET | `/debt-details` | Per-partner debt ledger (Customer/Supplier) | `getDebtDetails({ partnerType, keyword, cursor, limit, startDate, endDate })` |
| GET | `/partner-transactions` | Combined ledger for one partner (transactions + orders) | `getPartnerTransactions({ partnerId, partnerType, cursor, limit })` |
| GET | `/inventory-value` | Per-warehouse stock valuation | `getInventoryValue(warehouseId?)` |
| GET | `/inventory` | Monthly transaction type counts + daily import/export | (separate handler, not shown in service) |

---

## 4. Core Flows

### 4.1 How Ledger Entries Are Created

| Trigger | Source | Category | Type | PartnerType | Reference |
|---------|--------|----------|------|-------------|-----------|
| Online payment success (webhook) | `portal` | `sale` | `in` | `Customer` | Order |
| POS checkout | `pos` | `sale` | `in` | `Customer` | Order |
| Manual entry (admin) | `admin` | any | any | any | Order/PO/Other |
| Purchase Order completion | `import` | `purchase` | `out` | `Supplier` | PurchaseOrder |
| Debt collection (customer pays) | `admin` | `debt_collection` | `in` | `Customer` | Order |
| Debt repayment (pay supplier) | `admin` | `debt_payment` | `out` | `Supplier` | PurchaseOrder |
| Salary payment | `admin` | `salary` | `out` | `Employee` | — |
| Refund | `admin` | `refund` | `out` | `Customer` | Order |

**Debt update logic** (`transactionService.updateDebtStatus`):
- Only runs for categories `sale`/`debt_collection` (Orders) or `purchase`/`debt_payment` (PurchaseOrders) with `status: 'completed'`.
- Aggregates `amount` from `PaymentTransaction` where `referenceId` + `referenceModel` match and `type` is `in` (Order) or `out` (PO).
- Sets `Order.paidAmount` and `paymentStatus`:
  - `paid` if `totalPaid >= totalAmount`
  - `partial` if `totalPaid > 0`
  - `unpaid` otherwise.

### 4.2 Debt Calculation (Reports)

**Receivables (Customers)**: `Order.totalAmount` (completed/shipped/partial/processing) − sum of completed `in` transactions (`sale`/`debt_collection`) for that customer.

**Payables (Suppliers)**: `PurchaseOrder.totalAmount` (completed/receiving/pending/ordered) − sum of completed `out` transactions (`purchase`/`debt_payment`) for that supplier.

Implemented in `reportService.getDebtOverview()` and `getDebtDetails()` via aggregation pipelines with `$lookup` into `payment_transactions`.

### 4.3 Partner Ledger (`/finance/reports/partner-transactions`)

Merges two streams sorted by `createdAt` desc:
1. `PaymentTransaction` for the partner (filter by `partnerId` + `partnerType`, `completed`)
2. `Order` (Customer) or `PurchaseOrder` (Supplier) for the partner

Each row gets a `change` value:
- Customer: `in` → `-amount` (reduces debt), `out` → `+amount`
- Supplier: `out` → `-amount`, `in` → `+amount` (refund)

Cumulative `balance` is computed backwards from the newest item in the page, using a pre-aggregated sum up to `referenceTime` (first item's timestamp).

---

## 5. Permissions

Finance endpoints live under `/api/v1/admin/finance/*` and are protected by the global auth middleware (`server/middleware/1.auth.ts`). Required permission strings (from seeded `SystemRoute` permissions):

| Area | Permission Strings |
|------|---------------------|
| Transactions | `GET:/api/v1/admin/finance/transactions`, `POST:/api/v1/admin/finance/transactions` |
| Payments | `GET:/api/v1/admin/finance/payments`, `POST:/api/v1/admin/finance/payments/webhook` |
| Reports (all) | `GET:/api/v1/admin/finance/reports/*` (each report has its own route node) |

Roles with default access (seeded): `ROOT`, `ADMIN`, `ACCOUNTANT`. `HR_MANAGER` has payroll/salary routes but not finance.

---

## 6. Verified Absences (Expected but Missing)

| Feature | Status | Notes |
|---------|--------|-------|
| Multi-currency support | ❌ | All amounts in VND; `Payment.currency` field exists but unused (default 'VND') |
| P&L export (PDF/Excel) | ❌ | Only on-screen display; no export endpoint |
| Budgeting / forecasting | ❌ | No budget model or endpoints |
| Recurring transactions | ❌ | No scheduler or template model |
| Bank reconciliation | ❌ | `bankingDetails` stored but no match/import logic |
| Tax/VAT tracking | ❌ | No tax fields on transactions |
| Inter-company transfers | ❌ | `partnerType: 'Other'` exists but no workflow |
| Audit trail (immutable log) | ⚠️ | `history` array on `StaffProfile`/`SalaryConfig` but not on `PaymentTransaction` |
| Multi-warehouse cash tracking | ❌ | Cash is global, not per warehouse |

---

## 7. Related Documentation

- [../API_REFERENCE.md](../API_REFERENCE.md) — full endpoint list (sections 2.10–2.12)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — project layering
- [ORDER_WORKFLOW.md](ORDER_WORKFLOW.md) — order payment → ledger flow
- [INBOUND_WORKFLOW.md](INBOUND_WORKFLOW.md) — PO completion → purchase transaction
- [COMMERCE_MODULE.md](COMMERCE_MODULE.md) — orders and POS
- [INVENTORY_MODULE.md](INVENTORY_MODULE.md) — inventory value report
- [HR_MODULE.md](HR_MODULE.md) — salary/bonus/advance categories
- [CATALOG_MODULE.md](CATALOG_MODULE.md) — items, pricing
- [POS_GUIDE.md](POS_GUIDE.md) — POS checkout flow
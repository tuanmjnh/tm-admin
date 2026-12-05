# HR Module

> Last verified against code: 2026-09-27

## Overview

The HR module manages staff profiles, daily attendance, and monthly payroll. Staff are **not a separate model** — they are System users with a linked `StaffProfile` document.

- **Pages**: `app/pages/hr/*` — staff, attendance, payroll
- **Composables**: `app/composables/hr/useAdminStaff.ts`, `useAdminAttendance.ts`, `useAdminPayroll.ts`, `useAdminSalary.ts`
- **API**: `/api/v1/admin/hr/*` — staff (6), attendance (1), payroll (1), salary (3)
- **Models**: `StaffProfile`, `Attendance`, `Payroll`, `SalaryConfig` (all in `server/models/`)
- **Service logic**: Handlers directly use models; no dedicated HR service file

---

## 1. Data Models

### 1.1 StaffProfile — `server/models/StaffProfile.ts`

```typescript
interface IStaffProfileDocument extends mongoose.Document {
  userId: ObjectId;                // ref users, unique, required
  positionCode: string;            // required, indexed — from SystemData type 'office'
  jobDescription?: string;
  workStatus: 'probation' | 'official' | 'resigned'; // default 'probation', indexed
  isDeleted: boolean;              // soft delete
  deletedAt: number | null;
  history: ChangeData[];           // audit trail
  createdAt: number;
  updatedAt: number;
}
```

**Indexes**: `userId` (unique), `positionCode`, `workStatus`.

**Position codes** are seeded `SystemData` entries of `type: 'office'` (e.g. `director`, `manager`, `staff`, `accountant`, `hr`, `warehouse_keeper`, `sales`).

**Relationship to User**: One `User` → zero or one `StaffProfile`. The user's `type` field is free-text (default `system`); `customer`/`supplier` types link to their own entities. Staff users typically have `type: 'system'` or `type: 'staff'`.

**Create flow**: `POST /api/v1/admin/hr/staff` creates `StaffProfile` only. The linked `User` must exist first (created via `/api/v1/admin/system/users`).

### 1.2 Attendance — `server/models/Attendance.ts`

```typescript
interface IAttendanceDocument extends mongoose.Document {
  userId: ObjectId;                // ref users, required
  date: string;                    // 'YYYY-MM-DD', required, indexed
  checkIn?: number;                // epoch ms
  checkOut?: number;               // epoch ms
  status: 'present' | 'late' | 'leave'; // default 'present', indexed
  warehouseId?: ObjectId;          // ref warehouses, indexed
}
```

**Unique index**: `{ userId: 1, date: 1 }` — one record per user per day.

### 1.3 Payroll — `server/models/Payroll.ts`

```typescript
interface IPayrollDocument extends mongoose.Document {
  userId: ObjectId;                // ref users, required
  month: number;                   // 1–12
  year: number;                    // e.g. 2026
  totalWorkDays: number;           // default 0
  calculatedSalary: number;        // required
  status: 'pending' | 'paid';      // default 'pending', indexed
}
```

**Unique index**: `{ userId: 1, month: 1, year: 1 }` — one payroll per user per month.

### 1.4 SalaryConfig — `server/models/SalaryConfig.ts`

```typescript
interface ISalaryConfigDocument extends mongoose.Document {
  userId: ObjectId;                // ref users, unique, required
  baseSalary: number;              // default 0
  allowances: Array<{ title: string; amount: number }>;
  effectiveDate: number;           // epoch ms, required
  history: ChangeData[];
}
```

---

## 2. Pages & UI

### 2.1 `/hr` → `/hr/staff`
Redirects to Staff Management. See `app/pages/hr/index.vue:4`.

### 2.2 Staff Management — `/hr/staff` (`staff/index.vue`)

- **List/Grid view** with columns: Staff (avatar + name + phone), Position (from `office` SystemData), Work Status (badge), Created At
- **Filters**: search (name/phone), position (select from `office` options), status (active/inactive = soft delete flag)
- **Bulk actions**: Trash/Restore/Delete (uses `toggleTrashStaff`, `deleteStaff`)
- **Row actions**: Edit (slide-over → `HrStaffForm`), History (modal → `LazySharedHistoryModal`), Salary Config (slide-over → `HrSalaryForm`)
- **Create/Edit form** (`HrStaffForm`): positionCode, jobDescription, workStatus
- Uses `useAdminStaff()` → `GET/POST/PUT/PATCH/DELETE /api/v1/admin/hr/staff`

### 2.3 Attendance — `/hr/attendance` (`attendance/index.vue`)

- **Date picker** filter (defaults to today)
- **Search** by name (keyword)
- **Table columns**: Staff, Check In, Check Out, Status (badge: present=success, late=warning, leave=error), Warehouse
- **No create/edit UI** — attendance records are created externally (see §4.1)
- Uses `useAdminAttendance()` → `GET /api/v1/admin/hr/attendance`

### 2.4 Payroll — `/hr/payroll` (`payroll/index.vue`)

- **Month/Year selectors** (month 1–12, year 2024–2026)
- **Filters**: search (name), status (`pending`/`paid`)
- **Table columns**: Staff, Month/Year, Work Days, Calculated Salary (currency), Status
- **Row action**: Mark Paid (button → `PUT /api/v1/admin/hr/payroll/[id]` with `{ status: 'paid' }` — endpoint not found, see §3.3)
- **No create UI** — payroll records are created manually or via external process
- Uses `useAdminPayroll()` → `GET /api/v1/admin/hr/payroll`, `PUT /api/v1/admin/hr/payroll/[id]`

---

## 3. API Endpoints

### 3.1 Staff (`/api/v1/admin/hr/staff`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | Paged list (cursor) with filters: `status` (workStatus), `position` (positionCode), `isDeleted`, `sort`, `limit`, `cursor`. Populates `userId` (username, profile). |
| POST | `/` | Create StaffProfile. Body validated by `createStaffProfileSchema`. Logs history. |
| PUT | `/[id]` | Update one. Validated by `createStaffProfileSchema.partial()`. Logs history. |
| PATCH | `/` | Bulk soft delete/restore. Body: `{ ids: string[], isDeleted: boolean }`. Pushes history entry (`action: 'trash'|'restore'`). |
| DELETE | `/` | Permanent bulk delete. Body: `{ ids: string[] }`. |
| GET | `/[id]/history` | Change history via `historyService.createHistoryHandler(StaffProfile)`. |

**Request/response shape** matches `StaffProfile` model. No password or user creation here — only the profile link.

### 3.2 Attendance (`/api/v1/admin/hr/attendance`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | Paged list. Query: `date` (YYYY-MM-DD), `userId`, `warehouseId`, `sort`, `limit` (default 10), `cursor`. Populates `userId` + `warehouseId.title`. |

**No POST/PUT/DELETE endpoints exist** — attendance records must be created via direct DB write or a missing endpoint.

### 3.3 Payroll (`/api/v1/admin/hr/payroll`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | Paged list. Query: `month`, `year`, `status`, `sort`, `limit` (default 20), `cursor`. Populates `userId`. |

**No POST/PUT/DELETE endpoints exist** for payroll records. The frontend calls `PUT /api/v1/admin/hr/payroll/[id]` to mark paid, but **this handler does not exist** in the codebase (only GET is present). This is a gap.

### 3.4 Salary Config (`/api/v1/admin/hr/salary`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/` | Get one by `userId` (query param). Populates `userId`. |
| POST | `/` | Upsert salary config for a user. Body validated by `createSalaryConfigSchema`. Logs history (`action: 'update_salary'`). |
| GET | `/[id]/history` | Change history via `historyService`. |

**Salary config is per-user**, not per-position. `effectiveDate` allows historical rates.

---

## 4. Core Flows

### 4.1 Attendance Recording

**No automated check-in/out mechanism exists in the codebase.** The `Attendance` model and GET endpoint are present, but there is no:
- Kiosk/QR check-in page
- Mobile app endpoint
- Scheduled job to auto-create `present` records
- Integration with door access systems

Attendance records must be created manually (via MongoDB shell, a script, or a missing admin UI). The unique index on `{ userId, date }` prevents duplicates.

### 4.2 Payroll Computation

**No automatic payroll calculation exists.** The `Payroll` model stores `totalWorkDays` and `calculatedSalary` as manual inputs. There is no service that:
- Reads `Attendance` for a month
- Applies `SalaryConfig` (base + allowances)
- Computes overtime, deductions, taxes
- Generates `Payroll` documents

The frontend "Mark Paid" action targets a non-existent `PUT /api/v1/admin/hr/payroll/[id]` endpoint.

### 4.3 Salary Payment → Finance Ledger

When salary is paid, the admin manually creates a Finance transaction:
- Category: `salary` / `salary_bonus` / `salary_advance` (from seeded `transaction_category`)
- Type: `out`
- PartnerType: `Employee`
- Source: `admin`
- Reference: none (or custom)

This is done via `/finance/transactions` create modal. No automatic link from Payroll to Finance.

### 4.4 Staff Lifecycle

1. Create `User` via `/api/v1/admin/system/users` (role: e.g. `STAFF`, `WAREHOUSE_MANAGER`)
2. Create `StaffProfile` via `POST /api/v1/admin/hr/staff` linking `userId`
3. Set `SalaryConfig` via `POST /api/v1/admin/hr/salary`
4. Record daily `Attendance` (manual)
5. At month-end, create `Payroll` record (manual) with `totalWorkDays` and `calculatedSalary`
6. When paid, mark `Payroll.status = 'paid'` (endpoint missing) and create Finance transaction

---

## 5. Permissions

All endpoints under `/api/v1/admin/hr/*` require admin auth. Seeded roles with access:

| Role | Staff | Attendance | Payroll | Salary |
|------|-------|------------|---------|--------|
| ROOT | ✅ | ✅ | ✅ | ✅ |
| ADMIN | ✅ | ✅ | ✅ | ✅ |
| HR_MANAGER | ✅ | ✅ | ✅ | ✅ |
| MANAGER | ✅ | (via route config) | | |
| ACCOUNTANT | | | | ✅ (salary payment via finance) |

Permission strings (from `server/data/system-routes/hr.json`):
- `GET:/api/v1/admin/hr/staff`, `POST:/api/v1/admin/hr/staff`, `PUT:/api/v1/admin/hr/staff/[id]`, `PATCH:/api/v1/admin/hr/staff`, `DELETE:/api/v1/admin/hr/staff`
- `GET:/api/v1/admin/hr/attendance`
- `GET:/api/v1/admin/hr/payroll`
- `GET:/api/v1/admin/hr/salary`, `POST:/api/v1/admin/hr/salary`

---

## 6. Verified Absences (Expected but Missing)

| Feature | Status | Notes |
|---------|--------|-------|
| Leave requests (annual/sick/unpaid) | ❌ | No `LeaveRequest` model, no workflow |
| Recruitment / applicant tracking | ❌ | No candidate model or pipeline |
| Shift scheduling / rosters | ❌ | No shift model |
| Time-off balances (accrual) | ❌ | No balance tracking |
| Overtime tracking | ❌ | Attendance has only checkIn/checkOut |
| Automated payroll run | ❌ | No cron job or service; `Payroll` is manual entry |
| Payroll slip generation (PDF) | ❌ | No template or export |
| Tax / social insurance calc | ❌ | No statutory fields |
| Employee self-service portal | ❌ | Customer API has no HR endpoints |
| Performance reviews | ❌ | No review model |
| Document management (contracts, ID) | ❌ | Only `jobDescription` text field |
| Org chart / reporting lines | ❌ | No `managerId` on StaffProfile |
| Training / certification tracking | ❌ | No model |
| Expense claims | ❌ | Handled via Finance `category: 'other'` manually |

---

## 7. Cross-Module Links

- **Finance**: Salary payments → Finance transactions (`salary`, `salary_bonus`, `salary_advance` categories). See [FINANCE_MODULE.md](FINANCE_MODULE.md).
- **System**: Staff users created via `/api/v1/admin/system/users` with role linking. See [SYSTEM_MODULE.md](SYSTEM_MODULE.md).
- **Inventory**: Warehouse staff assignment (`warehouseId` on Attendance, `warehouseId` on User, warehouse `/staff` endpoints). See [INVENTORY_MODULE.md](INVENTORY_MODULE.md).
- **Notifications**: Payroll status changes could trigger notifications (not implemented).

---

## 8. Related Documentation

- [../API_REFERENCE.md](../API_REFERENCE.md) — full endpoint list (sections 2.13–2.16)
- [../ARCHITECTURE.md](../ARCHITECTURE.md) — project layering
- [SYSTEM_MODULE.md](SYSTEM_MODULE.md) — user/role management
- [INVENTORY_MODULE.md](INVENTORY_MODULE.md) — warehouse staff
- [FINANCE_MODULE.md](FINANCE_MODULE.md) — salary ledger entries
- [../QUICK_REFERENCE.md](../QUICK_REFERENCE.md) — endpoint cheat sheet
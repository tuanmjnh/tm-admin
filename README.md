# TM-Admin

Hệ thống quản trị doanh nghiệp, thương mại đa kênh, nội dung đa ngôn ngữ (CMS), cấu hình nhà cung cấp AI/Hạ tầng và nhận diện thương hiệu tập trung — xây dựng độc lập 100% trên **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4 + shadcn/ui** và **MongoDB (Mongoose + `@tuanmjnh/tm-*`)**.

---

## Mục lục

- [Tổng quan kiến trúc](#tổng-quan-kiến-trúc)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Các phân hệ & Tính năng chính](#các-phân-hệ--tính-năng-chính)
- [Cài đặt, Khởi tạo dữ liệu (Seed) & Chạy dự án](#cài-đặt-khởi-tạo-dữ-liệu-seed--chạy-dự-án)
- [Biến môi trường](#biến-môi-trường)
- [Kiểm thử & Kiểm tra chất lượng](#kiểm-thử--kiểm-tra-chất-lượng)
- [Hệ thống API](#hệ-thống-api)
- [Bảo mật & Phân quyền (Root vs Admin)](#bảo-mật--phân-quyền-root-vs-admin)
- [Tài liệu kỹ thuật & Kiến trúc](#tài-liệu-kỹ-thuật--kiến-trúc)
- [Giấy phép (License)](#giấy-phép-license)

---

## Tổng quan kiến trúc

- **Độc lập hoàn toàn (Standalone MongoDB)**: Toàn bộ tài khoản, phiên đăng nhập, phân quyền RBAC, cấu hình AI/Storage/Email Providers (mã hóa AES-256-GCM) và dữ liệu nghiệp vụ được quản lý trực tiếp trong MongoDB — không phụ thuộc hệ thống xác thực bên ngoài và không mở trang tự đăng ký công khai.
- **Đa môi trường (Local & Cloud)**: Chạy mượt mà với `pnpm` trên máy local, `bun` / `npm` trên AI Studio, và triển khai ổn định trên **Vercel**, **Netlify** và **Cloudflare Workers (OpenNext)**.
- **Đa ngôn ngữ & Multi-tenant**: Hỗ trợ dữ liệu đa ngôn ngữ (`Record<string, string>`), đa tiền tệ, và nhận diện thương hiệu theo tenant (`TM_TENANT_CODE`, tài nguyên tĩnh tại `public/tenants/<code/>`).
- **API hệ sinh thái**:
  - **Public API v1** (`/api/v1/public/*`): Phục vụ storefront/website, bật/tắt tức thời qua cờ `SystemConfig.publishToWebsite`.
  - **Portal API v1** (`/api/v1/portal/*`): Dành cho khách hàng (`/portal`) và nhà cung cấp (`/supplier`).
  - **Service API v1** (`/api/v1/service/*`): Đồng bộ ERP/SSR qua `X-Service-Key` hoặc Admin/Root Bearer token.

---

## Công nghệ sử dụng

| Nhóm | Công nghệ |
| --- | --- |
| **Framework** | Next.js `15.4.9` (App Router, Node.js Runtime), React `19.2.1`, TypeScript `5.9` |
| **Styling & UI** | Tailwind CSS v4, shadcn/ui (Radix UI Portals), `lucide-react`, `motion`, `sonner` |
| **Database & Platform SDK** | MongoDB, Mongoose `^9.13.1`, `@tuanmjnh/tm-core`, `@tuanmjnh/tm-auth`, `@tuanmjnh/tm-mongo`, `@tuanmjnh/tm-ai-client`, `@tuanmjnh/tm-storage`, `@tuanmjnh/tm-validators`, `@tuanmjnh/tm-utils`, `@tuanmjnh/tm-types` |
| **Validation & Security** | Zod `^4.6.7`, `scrypt` + `timingSafeEqual`, AES-256-GCM encrypted provider secrets |
| **Kiểm thử** | ESLint `9`, TypeScript strict check, Client/Server boundary check, Node Test Runner (`node --test`) |

---

## Các phân hệ & Tính năng chính

### Giao diện & Đường dẫn chính

| Route | Mô tả |
| --- | --- |
| `/` | **Admin Workspace** — Không gian quản trị tập trung (Dashboard Analytics, Command Palette, i18n `vi`/`en`, Dark/Light mode, PWA, hộp thoại xác nhận chuẩn hóa có biểu tượng theo từng loại hành động). |
| `/login` | **Đăng nhập nội bộ** — Đăng nhập bằng Email hoặc Username (không có trang tự đăng ký công khai). |
| `/portal` | **Customer Portal** — Cổng tự phục vụ cho khách hàng theo dõi đơn hàng & báo giá. |
| `/supplier` | **Supplier Portal** — Cổng nhà cung cấp theo dõi đơn nhập hàng và công nợ. |
| `/privacy` | **Chính sách bảo mật** — Trang pháp lý công khai song ngữ (`vi`/`en`), không yêu cầu đăng nhập. |
| `/terms` | **Điều khoản sử dụng** — Trang pháp lý công khai song ngữ (`vi`/`en`), không yêu cầu đăng nhập. |

### Các module quản trị (`components/admin/views/`)

- **Bán hàng & CSKH**: Đơn hàng (`OrdersView`), Báo giá (`QuotationsView`), Điểm bán hàng POS (`PosView`), Khách hàng & Phân nhóm (`CustomersView`), Khuyến mãi (`PromotionsView`), Vận chuyển (`ShippingView`).
- **Sản phẩm & Kho vận**: Sản phẩm (`ProductsView`), Danh mục (`CategoriesView`), Kho & Nhật ký xuất nhập (`InventoryView`), Mua hàng & Nhà cung cấp (`PurchasingView`).
- **Tài chính & Báo cáo**: Sổ quỹ / Thu chi (`FinanceView`), Báo cáo tổng hợp (`ReportsView`).
- **Nội dung & Website (CMS)**: Bài viết, Trang tĩnh & SEO (`PagesView`), Menu điều hướng (`MenusView`), Thư viện Media (`MediaView`), Hộp thư yêu cầu (`InquiriesView`).
- **Nhân sự, Provider & Hệ thống**: Nhân sự & Bảng lương (`StaffView`), Vai trò & Phân quyền (`RolesView`), Tài khoản hệ thống (`AccountsPanel`), Nhà cung cấp AI & Hạ tầng (`ProvidersView`), Thông báo (`NotificationsView`), Nhật ký kiểm toán (`AuditLogView`), Cài đặt hệ thống (`SettingsView`), Bảo trì dữ liệu (`SystemMaintenancePanel`), **Seed Studio** (`SeedStudioPanel` — chỉ dành cho `root`).

---

## Cài đặt, Khởi tạo dữ liệu (Seed) & Chạy dự án

### 1. Yêu cầu môi trường

- **Node.js** `>= 20.9` (khuyến nghị Node.js `22 LTS`)
- **pnpm** (local dev), **bun** hoặc **npm**
- **MongoDB** (local `mongodb://127.0.0.1:27017` hoặc MongoDB Atlas `mongodb+srv://...`)

### 2. Cài đặt & Cấu hình biến môi trường

```bash
pnpm install
cp .env.example .env.local
```

Điền `MONGODB_URI`, `MONGODB_DB_NAME`, và thông tin hai bộ tài khoản khởi tạo trong `.env.local`:
- `SEED_ROOT_EMAIL`, `SEED_ROOT_USERNAME`, `SEED_ROOT_PASSWORD` -> tạo tài khoản **Root** (`role: 'root'`, toàn quyền Seed Studio & xóa vĩnh viễn dữ liệu).
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD` -> tạo tài khoản **Admin** (`role: 'admin'`, chỉ có quyền quản trị vận hành, không xóa vĩnh viễn và không vào Seed Studio).

### 3. Khởi tạo dữ liệu (CLI Seed & Seed Studio)

```bash
# Khởi tạo lõi hệ thống + tài khoản Root & Admin + dữ liệu mẫu mặc định
pnpm seed

# Chỉ khởi tạo phần lõi hệ thống (ngôn ngữ, công ty, cấu hình, phân quyền, tài khoản Root & Admin)
pnpm seed:core

# Chạy thử không ghi vào database
pnpm seed:dry

# Tùy biến sâu theo ngành hàng, quy mô, phân hệ hoặc file seed.config.json xuất từ Seed Studio
node scripts/seed.mjs --industry=fashion_retail --scale=large --brand="Sora Fashion"
node scripts/seed.mjs --modules=core,catalog,sales,finance --days=30 --seed=2026
node scripts/seed.mjs --config=seed.config.json

# Dọn sạch an toàn CHỈ các bản ghi mẫu có gắn thẻ seed (luôn giữ nguyên dữ liệu thật & bảng lõi)
pnpm seed:purge

# Xem đầy đủ danh sách tham số CLI
node scripts/seed.mjs --help
```

### 4. Chạy phát triển & Triển khai

```bash
pnpm dev             # http://localhost:3000
pnpm run dev:local   # http://localhost:5003
```

- **Vercel**: Kết nối Git repository với `vercel.json` mặc định.
- **Netlify**: Sử dụng `netlify.toml` (Node 22 + `@netlify/plugin-nextjs`).
- **Cloudflare Workers (OpenNext)**:
  ```bash
  pnpm run cf-build
  pnpm run preview
  pnpm run deploy
  ```
- **Self-hosted Node.js**:
  ```bash
  pnpm run build
  pnpm run start
  ```

---

## Biến môi trường

Toàn bộ khóa bí mật chỉ được đọc ở phía server; **không** dùng tiền tố `NEXT_PUBLIC_` cho bất kỳ secret nào.

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `APP_URL` | Khuyến nghị | URL gốc của ứng dụng. |
| `TM_TENANT_CODE` | Tùy chọn | Mã tenant hiện tại (mặc định: `default`). |
| `TM_SITE_ALLOWED_ORIGINS` | Tùy chọn | Danh sách origin được phép gọi CORS (phân cách bằng dấu phẩy). |
| `MONGODB_URI` | Có | Connection string MongoDB / MongoDB Atlas. |
| `MONGODB_DB_NAME` | Tùy chọn | Tên database MongoDB (nếu bỏ trống sẽ lấy từ `MONGODB_URI`). |
| `MONGODB_AUTH_SOURCE` | Tùy chọn | Database xác thực MongoDB (mặc định: `admin`). |
| `AUTH_SESSION_SECRET` | **Bắt buộc trên production** | Khóa ký phiên đăng nhập (>= 32 ký tự trên production; fail-closed nếu thiếu). |
| `TM_PROVIDER_SECRET_KEY` | Khuyến nghị | Khóa mã hóa AES-256-GCM cho API Key nhà cung cấp lưu trong MongoDB. |
| `TM_ADMIN_SERVICE_KEY` | Tùy chọn | Khóa xác thực header `X-Service-Key` cho `/api/v1/service/*`. |
| `SEED_ROOT_EMAIL`, `SEED_ROOT_USERNAME`, `SEED_ROOT_NAME`, `SEED_ROOT_PASSWORD` | Khi chạy Seed | Thông tin tài khoản `root` khởi tạo qua CLI (để trống mật khẩu sẽ tự sinh mật khẩu mạnh). |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | Khi chạy Seed | Thông tin tài khoản `admin` (chỉ có vai trò `admin`) khởi tạo qua CLI. |
| `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | Tùy chọn | Dự phòng AI Provider (ưu tiên cấu hình mã hóa trong MongoDB). |
| `CLOUDINARY_*`, `SMTP_*`, `VAPID_*` | Tùy chọn | Dự phòng lưu trữ media, gửi email SMTP và Web Push. |

---

## Kiểm thử & Kiểm tra chất lượng

| Lệnh | Mục đích |
| --- | --- |
| `pnpm run check:all` | Chạy đồng thời `tsc --noEmit`, `eslint .` và kiểm tra ranh giới Client/Server (`check-client-boundary.mjs`). |
| `pnpm test` | Chạy bộ kiểm thử tích hợp `scripts/verify-core.mjs` kiểm tra bảo mật, RBAC, fail-closed API, OpenAPI 3.1 và SSR routes (cần server chạy tại `TEST_BASE_URL`, mặc định `http://localhost:3000`). |
| `pnpm run clean` | Dọn thư mục build `.next`. |

---

## Hệ thống API

- **Health & OpenAPI**: `GET /api/health`, `GET /api/ready`, `GET /api/v1/openapi`.
- **Public API v1 (`/api/v1/public/*`)**: `bootstrap`, `branding`, `posts`, `products`, `pages`, `inquiries`, `orders/lookup`, `supplier/orders`, `push-config`.
- **Portal API v1 (`/api/v1/portal/*`)**: `my-orders`, `my-quotations`, `my-purchase-orders`.
- **Service API v1 (`/api/v1/service/*`)**: `summary`, `catalog`, `orders`.
- **Admin & System APIs (`/api/*`)**: `auth/*`, `accounts`, `roles`, `settings`, `languages`, `providers`, `categories`, `products`, `warehouses`, `inventory/movements`, `orders`, `quotations`, `customers`, `customer-segments`, `suppliers`, `purchasing`, `shipping/*`, `finance`, `promotions`, `staff`, `hr/*`, `posts`, `pages`, `menus`, `media`, `inquiries`, `notifications`, `audit`, `analytics/dashboard`, `system/maintenance`, `system/seed` (chỉ `root`).

---

## Bảo mật & Phân quyền (Root vs Admin)

- **Phân quyền 5 cấp (`server/policies/permissions.ts`)**:
  - `root`: Quyền tối cao duy nhất được **xóa vĩnh viễn dữ liệu** (`DELETE`), vận hành **Seed Studio** (`/api/system/seed`) và quản trị tài khoản/vai trò `root`.
  - `admin`: Điều hành toàn bộ phân hệ, phân quyền nhân sự, cấu hình nhà cung cấp và bảo trì dữ liệu — **không** có quyền xóa vĩnh viễn dữ liệu và **không** truy cập được Seed Studio.
  - `staff`: Hoạt động theo ma trận quyền tùy biến theo từng nhóm vai trò RBAC (`manager`, `staff`, `warehouse`, `accountant`, ...).
  - `customer`: Truy cập `/portal`.
  - `supplier`: Truy cập `/supplier`.
- **Chống leo thang & rò rỉ dữ liệu**:
  - `server-only` bảo vệ toàn bộ tầng DB/Auth/Secrets.
  - Mật khẩu băm bằng `crypto.scryptSync` và đối chiếu thời gian hằng số (`crypto.timingSafeEqual`).
  - Nội dung Rich Text được lọc sạch qua `lib/sanitizeHtml.ts`.
  - Tài khoản `root` hoạt động cuối cùng luôn được bảo vệ khỏi việc vô hiệu hóa hoặc xóa.

---

## Tài liệu kỹ thuật & Kiến trúc

Điểm vào duy nhất cho toàn bộ tài liệu dự án là [`docs/README.md`](docs/README.md) (bộ tài liệu tự khép kín, không cần checkout ngoài):

- **Quy chuẩn & điểm vào AI/Dev**: [`AGENTS.md`](AGENTS.md), [`docs/audit/MASTER.md`](docs/audit/MASTER.md), [`docs/audit/AI_IMPLEMENTATION_RULES.md`](docs/audit/AI_IMPLEMENTATION_RULES.md).
- **Quyết định & Lộ trình**: [`docs/audit/OWNER_DECISIONS.md`](docs/audit/OWNER_DECISIONS.md) (`D0 = B` Next-first, `D1 = A`, `D2 = B`, `D6 = A`, `D7 = A`), [`docs/audit/ARCHITECTURE_DECISIONS.md`](docs/audit/ARCHITECTURE_DECISIONS.md) (9 ADRs), [`docs/audit/UPGRADE_ROADMAP.md`](docs/audit/UPGRADE_ROADMAP.md).
- **Kiểm toán & Hợp đồng kiến trúc**: [`docs/audit/DATABASE_AUDIT.md`](docs/audit/DATABASE_AUDIT.md), [`docs/audit/API_SECURITY_AUDIT.md`](docs/audit/API_SECURITY_AUDIT.md), [`docs/audit/API_INVENTORY.md`](docs/audit/API_INVENTORY.md), [`docs/architecture/AUTH_AND_RBAC.md`](docs/architecture/AUTH_AND_RBAC.md), [`docs/architecture/MODULE_SPECS.md`](docs/architecture/MODULE_SPECS.md), [`docs/architecture/UI_ARCHITECTURE_GUIDE.md`](docs/architecture/UI_ARCHITECTURE_GUIDE.md).
- **Môi trường, Kiểm thử & Vận hành**: [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md), [`docs/TESTING.md`](docs/TESTING.md), [`docs/deployment/RUNBOOK.md`](docs/deployment/RUNBOOK.md).
- **Tài liệu tham chiếu `nuxt4-cms` (chỉ đọc)**: [`docs/reference/README.md`](docs/reference/README.md) và `docs/reference/nuxt4-cms/`.

---

## Giấy phép (License)

Dự án này được phát hành theo giấy phép **Apache License 2.0**. Xem chi tiết tại tệp [`LICENSE`](./LICENSE) và thông báo bản quyền/thương hiệu tại [`NOTICE`](./NOTICE).


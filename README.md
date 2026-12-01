# TM-Admin

Hệ thống quản trị doanh nghiệp, thương mại đa kênh, nội dung đa ngôn ngữ (CMS) và cấu hình thương hiệu tập trung — xây dựng trên **Next.js 15 (App Router)**, **React 19**, **TypeScript** và **MongoDB (Mongoose)**.

---

## Mục lục

- [Tổng quan kiến trúc](#tổng-quan-kiến-trúc)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Các phân hệ & Tính năng chính](#các-phân-hệ--tính-năng-chính)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Cài đặt & Chạy dự án](#cài-đặt--chạy-dự-án)
- [Biến môi trường](#biến-môi-trường)
- [Kiểm thử & Kiểm tra chất lượng](#kiểm-thử--kiểm-tra-chất-lượng)
- [Hệ thống API](#hệ-thống-api)
- [Bảo mật & Phân quyền](#bảo-mật--phân-quyền)
- [Tài liệu tham khảo](#tài-liệu-tham-khảo)

---

## Tổng quan kiến trúc

- **Độc lập hoàn toàn**: `TM-Admin` chạy trên Next.js 15 App Router (Node.js Runtime), tương thích chạy local với `pnpm`, mặc định trên Google AI Studio (`bun`), và triển khai ổn định trên **Vercel**, **Netlify** và **Cloudflare Workers (OpenNext)**.
- **Kết nối dữ liệu**: Sử dụng MongoDB thông qua Mongoose singleton ở phía server (`server/db/mongodb.ts`). Khi chưa cấu hình `MONGODB_URI`, các API `GET` nội bộ trả về trạng thái fallback an toàn (`{ connected: false, items: [] }`) và các API ghi trả về `503` để giao diện vẫn khởi chạy được mà không bị crash.
- **Đa ngôn ngữ & Multi-tenant**: Hỗ trợ cấu hình ngôn ngữ động (`Record<string, string>`), đa tiền tệ, và nhận diện thương hiệu theo tenant (`TM_TENANT_CODE`, tài nguyên tĩnh tại `public/tenants/<code/>`).
- **Tích hợp hệ sinh thái**:
  - Cung cấp **Public API v1** (`/api/v1/public/*`) cho storefront/website (như `TM-Site`), bật/tắt tức thời qua cờ `SystemConfig.publishToWebsite`.
  - Cung cấp **Service API v1** (`/api/v1/service/*`) cho đồng bộ ERP/SSR qua `X-Service-Key` hoặc Admin Bearer token.
  - Hỗ trợ xác thực tập trung qua **TM-Hub IAM/SSO** (`/api/auth/hub-callback`) song song với xác thực tài khoản nội bộ.

---

## Công nghệ sử dụng

| Nhóm | Công nghệ |
| --- | --- |
| **Framework** | Next.js `15.4.9` (App Router, Node.js Runtime), React `19.2.1`, TypeScript `5.9` |
| **Styling & UI** | Tailwind CSS v4 (`@tailwindcss/postcss`, `@tailwindcss/typography`), `lucide-react`, `motion`, `class-variance-authority`, `clsx`, `tailwind-merge` |
| **Database & ODM** | MongoDB, Mongoose `^9.13.1` |
| **Validation** | Zod `^4.6.7`, `@hookform/resolvers` |
| **AI SDK** | `@google/genai` (server-side Gemini API) |
| **Tiện ích & Công cụ** | ESLint `9`, `server-only`, Node Test Runner (`node --test`), `bun.lock` / `npm` |

---

## Các phân hệ & Tính năng chính

### Giao diện & Đường dẫn chính

| Route | Mô tả |
| --- | --- |
| `/` | **Admin Workspace** — Không gian làm việc quản trị tập trung, hỗ trợ Command Palette, Quick Settings, i18n, Dark/Light mode và PWA. |
| `/login` | **Đăng nhập & Khởi tạo** — Đăng nhập quản trị, cổng khách hàng/nhà cung cấp, hỗ trợ TM-Hub SSO và thiết lập tài khoản admin lần đầu (`/api/auth/setup`). |
| `/portal` | **Customer Portal** — Cổng tự phục vụ cho khách hàng tra cứu và theo dõi đơn hàng. |
| `/supplier` | **Supplier Portal** — Cổng nhà cung cấp theo dõi đơn nhập hàng và công nợ. |

### Các module quản trị (`components/admin/views/`)

- **Bán hàng & CSKH**: Đơn hàng (`OrdersView`), Điểm bán hàng POS (`PosView`), Khách hàng (`CustomersView`), Khuyến mãi (`PromotionsView`).
- **Sản phẩm & Kho vận**: Sản phẩm (`ProductsView`), Danh mục (`CategoriesView`), Kho & Nhật ký xuất nhập (`InventoryView`), Mua hàng & Nhà cung cấp (`PurchasingView`).
- **Tài chính & Báo cáo**: Sổ quỹ / Thu chi (`FinanceView`), Báo cáo tổng hợp (`ReportsView`).
- **Nội dung & Website (CMS)**: Trang tĩnh & SEO (`PagesView`), Menu điều hướng (`MenusView`), Thư viện Media (`MediaView`), Hộp thư yêu cầu / Liên hệ (`InquiriesView`).
- **Nhân sự & Hệ thống**: Nhân sự (`StaffView`), Vai trò & Phân quyền (`RolesView`), Tài khoản hệ thống (`AccountsPanel`), Thông báo (`NotificationsView`), Nhật ký kiểm toán (`AuditLogView`), Cài đặt hệ thống & Thương hiệu (`SettingsView`), Bảo trì hệ thống (`SystemMaintenancePanel`).

---

## Cấu trúc thư mục

```text
tm-admin/
├── app/
│   ├── api/                 # Toàn bộ REST API (auth, admin CRUD, health, ready, v1/*)
│   ├── login/               # Trang đăng nhập & thiết lập ban đầu
│   ├── portal/              # Cổng khách hàng
│   ├── supplier/            # Cổng nhà cung cấp
│   ├── layout.tsx           # Root layout
│   ├── manifest.ts          # PWA Web App Manifest động
│   └── page.tsx             # Trang chủ Admin Workspace
├── components/
│   ├── admin/               # AdminWorkspace, CommandPalette, QuickSettingsSlideover, views/*
│   ├── auth/                # LoginView
│   ├── portal/              # CustomerPortal, SupplierPortal
│   └── tm-ui/               # UI primitives (AuthProvider, I18nProvider, ThemeProvider, RichTextEditor, ...)
├── server/
│   ├── auth/                # guard.ts, session.ts, tmHub.ts
│   ├── db/                  # mongodb.ts (connection singleton)
│   ├── models/              # 23 Mongoose schemas (Order, Product, Post, User/Account, ...)
│   ├── observability/       # logger.ts
│   ├── policies/            # permissions.ts (RBAC matrix)
│   ├── security/            # cors.ts, rateLimit.ts
│   ├── tenant/              # branding.ts
│   └── validation/          # schemas.ts (Zod schemas)
├── lib/
│   ├── i18n/                # messages.ts
│   ├── barcode.ts           # Tạo/xử lý mã vạch
│   ├── csvExport.ts         # Xuất CSV
│   ├── csvImport.ts         # Nhập CSV
│   ├── sanitizeHtml.ts      # Làm sạch HTML chống XSS
│   ├── systemConfig.ts      # Cấu hình hệ thống dùng chung
│   └── utils.ts             # Tiện ích dùng chung
├── hooks/                   # use-mobile.ts
├── scripts/
│   ├── check-client-boundary.mjs   # Kiểm tra ranh giới client/server
│   ├── generate-brand-icons.mjs    # Sinh bộ icon PWA theo thương hiệu
│   └── verify-core.mjs             # Bộ test tích hợp API & bảo mật
├── docs/                    # Tài liệu kiến trúc, API contract, data contract, deployment
├── public/                  # Static assets & PWA icons (tenants/default/*)
├── .env.example             # Mẫu biến môi trường
├── next.config.ts           # Cấu hình Next.js & security headers
└── package.json             # Scripts & dependencies
```

---

## Cài đặt & Chạy dự án

### 1. Yêu cầu môi trường

- **Node.js** `>= 20.9` (khuyến nghị Node.js `22 LTS`)
- **pnpm** (khi phát triển local), **bun** (mặc định trên AI Studio) hoặc **npm**
- **MongoDB** (local `mongodb://127.0.0.1:27017` hoặc MongoDB Atlas `mongodb+srv://...`)

### 2. Cài đặt dependencies

```bash
pnpm install
# hoặc trên AI Studio: bun install (mặc định) / npm install
```

### 3. Cấu hình biến môi trường

Sao chép file mẫu `.env.example` thành `.env.local` và điền các giá trị phù hợp:

```bash
cp .env.example .env.local
```

### 4. Chạy môi trường phát triển (Development)

```bash
pnpm dev
# hoặc cổng 5003: pnpm run dev:local
```

Mở trình duyệt tại `http://localhost:3000` (hoặc `http://localhost:5003`).

### 5. Build & Triển khai (Vercel / Netlify / Cloudflare)

- **Vercel**: Kết nối repository Git và giữ cấu hình mặc định (`vercel.json` tự nhận diện `pnpm`/`npm`).
- **Netlify**: Sử dụng `netlify.toml` (Node 22 + `@netlify/plugin-nextjs`, lệnh build `npm run build`).
- **Cloudflare Workers (OpenNext)**:
  ```bash
  pnpm run cf-build
  pnpm run preview   # kiểm thử cục bộ trên Wrangler
  pnpm run deploy    # triển khai lên Cloudflare Workers
  ```
- **Self-hosted Node.js**:
  ```bash
  pnpm run build
  pnpm run start
  ```

---

## Biến môi trường

Toàn bộ biến bí mật chỉ được đọc ở phía server; **không** thêm tiền tố `NEXT_PUBLIC_` cho bất kỳ secret nào.

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `APP_URL` | Khuyến nghị | URL gốc của ứng dụng (dùng cho callback/links). |
| `TM_TENANT_CODE` | Tùy chọn | Mã tenant hiện tại (mặc định: `default`). |
| `TM_SITE_ALLOWED_ORIGINS` | Tùy chọn | Danh sách origin được phép gọi CORS (cách nhau bởi dấu phẩy). |
| `GEMINI_API_KEY` | Tùy chọn | API key cho `@google/genai` phía server. |
| `MONGODB_URI` | Có (Production) | Connection string MongoDB Atlas / MongoDB. |
| `MONGODB_DB_NAME` | Có (Production) | Tên database MongoDB (ví dụ: `tm_admin`). |
| `TM_HUB_BASE_URL` | Tùy chọn | URL máy chủ TM-Hub IAM/SSO. |
| `TM_HUB_APP_ID` | Tùy chọn | App ID đăng ký trên TM-Hub. |
| `TM_HUB_APP_SECRET` | Tùy chọn | App Secret từ TM-Hub (server-only). |
| `ADMIN_PASSCODE` | Tùy chọn | Passcode quản trị bổ sung phía server. |
| `TM_ADMIN_SERVICE_KEY` | Tùy chọn | Key xác thực server-to-server cho `/api/v1/service/*` (`X-Service-Key`). |
| `CLOUDINARY_URL` | Tùy chọn | Kết nối Cloudinary lưu trữ media. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Tùy chọn | Cấu hình SMTP gửi email thông báo. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Tùy chọn | Cặp khóa Web Push Notification (private key chỉ giữ ở server). |

---

## Kiểm thử & Kiểm tra chất lượng

| Lệnh | Mục đích |
| --- | --- |
| `npm run lint` | Chạy ESLint kiểm tra code style & lỗi tĩnh. |
| `npm run check:boundary` | Chạy `scripts/check-client-boundary.mjs` đảm bảo `components/`, `lib/`, và các trang `app/` không import `mongoose`, `@/server/*`, `node:crypto` hay biến secret. |
| `npm test` | Chạy `node --test scripts/verify-core.mjs` kiểm tra security primitives, health/ready probes, auth guards, public/service APIs và SSR routes. *(Lưu ý: cần có server đang chạy tại `TEST_BASE_URL`, mặc định `http://localhost:3000`).* |
| `npm run clean` | Dọn dẹp thư mục build `.next`. |

---

## Hệ thống API

### Health, Readiness & OpenAPI

- `GET /api/health` — Kiểm tra trạng thái sống của service và kết nối database (không lộ URI/credentials).
- `GET /api/ready` — Readiness probe kèm `X-Request-Id`.
- `GET /api/v1/openapi` — Mô tả OpenAPI schema.

### Public API v1 (`/api/v1/public/*`)

Phục vụ website (`TM-Site`) và tra cứu công khai (kiểm soát bởi `SystemConfig.publishToWebsite` và rate-limit theo IP):

- `GET /api/v1/public/bootstrap?locale=vi` — Thông tin công ty, SEO, localization, tiền tệ, menu, ngôn ngữ và danh mục.
- `GET /api/v1/public/branding` — Thông tin nhận diện thương hiệu.
- `GET /api/v1/public/posts` — Danh sách bài viết `published` phân trang.
- `GET /api/v1/public/products` — Danh sách sản phẩm `active` phân trang.
- `GET /api/v1/public/pages` — Trang tĩnh đa ngôn ngữ `published`.
- `POST /api/v1/public/inquiries` — Gửi form liên hệ / báo giá / bảo hành / hỗ trợ.
- `GET /api/v1/public/orders/lookup?code=...&phone=...` — Tra cứu đơn hàng (che tên khách hàng, chống dò quét).
- `GET /api/v1/public/supplier/orders?code=...&phone=...` — Tra cứu đơn nhập hàng cho nhà cung cấp.
- `GET /api/v1/public/push-config` — Trả về `vapidPublicKey` công khai cho Web Push.

### Portal & Service API v1

- **Portal API (`/api/v1/portal/*`)**: `my-orders`, `my-purchase-orders` (dành cho tài khoản `customer` / `supplier`).
- **Service API (`/api/v1/service/*`)**: `summary`, `catalog`, `orders` (yêu cầu `X-Service-Key` hoặc Admin Bearer token).

### Internal Admin APIs (`/api/*`)

Bao gồm đầy đủ CRUD & nghiệp vụ cho: `auth/*`, `accounts`, `roles`, `settings`, `languages`, `categories`, `products`, `warehouses`, `inventory/movements`, `orders`, `customers`, `suppliers`, `purchasing`, `finance`, `promotions`, `staff`, `posts`, `pages`, `menus`, `media`, `inquiries`, `notifications`, `audit`, `system/maintenance`.

---

## Bảo mật & Phân quyền

- **RBAC (`server/policies/permissions.ts`)**: Hỗ trợ 4 vai trò:
  - `admin`: Toàn quyền trên tất cả module.
  - `staff`: Quyền theo ma trận module (xem/tạo/sửa đơn hàng, POS, sản phẩm, kho, khách hàng, mua hàng, nội dung; bị giới hạn ở cài đặt hệ thống và quản lý nhân sự/tài khoản).
  - `customer`: Truy cập `/portal`.
  - `supplier`: Truy cập `/supplier`.
- **Chống rò rỉ dữ liệu & XSS**:
  - `server-only` cho toàn bộ module kết nối DB/Auth/Secrets.
  - Mật khẩu hash bằng `crypto.scryptSync` và so sánh bằng `crypto.timingSafeEqual`.
  - Nội dung Rich Text (`Post.body`, `StaticPage.body`, `Product.description`) được làm sạch qua `lib/sanitizeHtml.ts`.
  - Security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) được cấu hình trong `next.config.ts`.
- **Toàn vẹn tồn kho & Công nợ**: Cập nhật tồn kho khi tạo/hủy đơn bán và nhận đơn nhập hàng sử dụng cập nhật nguyên tử (atomic conditional update), hỗ trợ `X-Idempotency-Key` khi tạo đơn hàng và tự động ghi nhận sổ quỹ (`FinanceTransaction`), thẻ kho (`StockMovement`) và nhật ký (`AuditLog`).

---

## Tài liệu tham khảo

Xem thêm tài liệu chi tiết trong thư mục `docs/`:

- [Public API v1 Contract](docs/api/public-api-contract.md)
- [Internal & Service API Contract](docs/api/service-api-contract.md)
- [Company & Brand Data Contract](docs/data/company-brand-contract.md)
- [Content Data Contract](docs/data/content-contract.md)
- [Tenant Deployment Guide](docs/deployment/tenant-deployment.md)
- [TM-Platform Packages Integration](docs/integration/tm-platform-packages.md)
- [Implementation Overview](docs/start/00-IMPLEMENTATION-OVERVIEW.md)

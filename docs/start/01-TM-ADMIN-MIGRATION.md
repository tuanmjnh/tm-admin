# TM-Admin --- Nuxt 4 to Next.js Migration & Product Build Specification

> **Tài liệu lịch sử (Historical, `MASTER.md` §8).** Không dùng file này làm checklist triển khai trực tiếp: lộ trình hiện hành là [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) (`A1`–`A5`), còn đặc tả màn hình/module hiện tại là [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) và [`../audit/MASTER.md`](../audit/MASTER.md).
>
> **Tài liệu triển khai ưu tiên số 1 --- hoàn thiện TM-Admin trước TM-Site**
>
> Phiên bản: 1.0\
> Ngày: 2026-11-24\
> Source repository: https://github.com/tuanmjnh/nuxt4-cms\
> Shared packages: https://github.com/tuanmjnh/tm-platform\
> IAM/infrastructure reference: https://github.com/tuanmjnh/tm-hub

------------------------------------------------------------------------

## 1. Mục tiêu sản phẩm

TM-Admin là ứng dụng quản trị tổng hợp độc lập, chuyển đổi từ
`nuxt4-cms` sang Next.js/React.

TM-Admin phải: - Có Admin UI client-heavy, trải nghiệm điều hướng kiểu
SPA. - Có server runtime và API/backend riêng; không phải static SPA. -
Dùng MongoDB Atlas + Mongoose ở server-side. - Tích hợp đăng nhập quản
trị qua TM-Hub. - Quản lý nghiệp vụ CMS/commerce/operations hiện có. -
Quản lý Company và Config. - Có thể chạy và triển khai mà không cần
TM-Site. - Cung cấp API contracts ổn định để TM-Site hoặc ứng dụng khác
có thể sử dụng. - Không biến TM-Admin thành IAM hoặc provider management
thứ hai của TM-Hub.

## 2. Source of truth và yêu cầu audit

### 2.1 Repository bắt buộc đọc

`https://github.com/tuanmjnh/nuxt4-cms`

Đọc tối thiểu: - `README.md` - `package.json`, lockfile,
`nuxt.config.ts`, `tsconfig`, ESLint config - `.env.example` và
`docs/ENVIRONMENT.md` - `docs/ARCHITECTURE.md` -
`docs/API_REFERENCE.md` - `docs/AUTH_SESSIONS.md` -
`docs/DEPLOYMENT.md` - `docs/QUICK_REFERENCE.md` - `docs/PWA.md` -
`docs/CONNECT_PROVIDERS.md` - `docs/modules/*` - Toàn bộ `app/`,
`server/`, `shared/`, `i18n/`, `scripts/`, `public/`, `images/` - Tests,
seed data, CI workflows, Dockerfile và deploy config.

### 2.2 Snapshot tham khảo đã xác nhận

README của source mô tả: - Nuxt 4 + Vue 3 + Nuxt UI 4 + Tailwind CSS
4. - Nitro API, Mongoose 9, MongoDB. - JWT/bcrypt auth hiện tại,
middleware kiểm tra session/RBAC. - Content, products, commerce, POS,
inventory, purchasing, finance, HR. - Customer portal và supplier
portal. - Notifications: in-app, Web Push, optional FCM. - System:
users, roles, routes, configs, dynamic menu, seed/recalc. - Settings:
company profile, Google/Cloudinary Connect, mail, media library. - PWA,
i18n en/vi, TipTap/TinyMCE. - README từng ghi nhận 87 pages, 189
components, 62 composables, 22 Pinia stores, \~40 Mongoose models, 27
services. Phải xác minh lại số liệu thực tế.

`package.json` hiện khai báo thêm các dependencies như WebAuthn, OTP,
Cloudinary, Vercel Blob, Firebase, ExcelJS, Mongoose, Zod,
TipTap/TinyMCE. Không được xóa dependency trước khi chứng minh không còn
consumer.

### 2.3 Deliverables của Phase Audit

Tạo tài liệu trong repo đích: - `docs/migration/00-source-audit.md` -
`docs/migration/01-feature-parity-matrix.md` -
`docs/migration/02-api-inventory.md` -
`docs/migration/03-data-model-inventory.md` -
`docs/migration/04-auth-permission-mapping.md` -
`docs/migration/05-env-deployment-inventory.md` -
`docs/migration/06-migration-decisions.md`

Mỗi tính năng phải có trạng thái: `existing`, `partial`, `missing`,
`deprecated`, `needs-confirmation`. Ghi đường dẫn source file cụ thể.
Không kết luận module không tồn tại nếu chưa tìm toàn repo.

## 3. Kiến trúc ứng dụng đích

### 3.1 Stack baseline

-   Next.js App Router.
-   React + TypeScript strict.
-   Node.js runtime cho server routes, API, Mongoose và auth.
-   Tailwind CSS; lựa chọn component system React tương thích.
-   TanStack Query hoặc SWR cho client-side server state khi thực sự
    cần.
-   Zod, ưu tiên schema dùng chung từ TM-Platform nếu tương thích.
-   Mongoose chỉ trong server-only modules.
-   pnpm.
-   Production Node server; có thể dùng `output: "standalone"` nếu phù
    hợp deploy target.
-   Không cấu hình `output: "export"`.

Không mang `@nuxt/ui`, Vue components, Pinia hoặc Vue composables sang
React. Thay bằng React-native equivalents và chuyển behavior, không sao
chép framework implementation.

### 3.2 Phân lớp

``` text
src/
  app/
    (auth)/
    (admin)/
    api/
  components/
  features/
    content/
    catalog/
    commerce/
    inventory/
    purchasing/
    finance/
    hr/
    customers/
    suppliers/
    notifications/
    system/
    company/
    config/
  lib/
    client/
    server/
  server/
    auth/
    db/
    models/
    repositories/
    services/
    policies/
    api/
  shared/
    contracts/
    constants/
```

Đây là gợi ý; sau audit có thể điều chỉnh. Giữ domain boundaries rõ
ràng. Không tạo một thư mục `utils` khổng lồ hoặc import chéo tùy tiện.

### 3.3 Server/API separation

-   Admin UI và backend có thể cùng repository.
-   Tổ chức API dưới `/api/v1/...` hoặc versioning convention được thống
    nhất sau audit.
-   API layer chỉ parse/validate/authenticate/authorize/serialize;
    business logic nằm trong services.
-   Services không phụ thuộc React/Next request objects.
-   Database access qua repository/model layer.
-   Thiết kế để API có thể scale/deploy riêng khi cần. Không buộc phải
    tách repository.
-   Dùng `server-only` hoặc boundary tương đương để chặn server modules
    bị import vào client.
-   Chỉ public DTO, không trả Mongoose document hoặc internal fields
    trực tiếp.

## 4. Authentication & Authorization qua TM-Hub

### 4.1 Yêu cầu

TM-Admin dùng TM-Hub làm nguồn xác thực và phân quyền quản trị. Không
giữ login/password/JWT issuer riêng như hệ IAM chính nếu Hub đã cung cấp
flow tương ứng.

### 4.2 Audit trước khi code

Đọc: - `https://github.com/tuanmjnh/tm-hub` -
`https://github.com/tuanmjnh/tm-platform` - Package
`@tuanmjnh/tm-hub-client` - Tài liệu IAM/RBAC, multi-app, app
credentials, auth/session, permission catalog. - Các integration hiện có
trong app khác nếu cần xác minh contract.

Ghi rõ: - Login flow và callback. - Client/app registration. - App
ID/secret usage (server-side only). - Token/session format và
lifetime. - Refresh/logout/revocation behavior. - User identity
mapping. - Role/permission retrieval. - Tenant/app scoping. - Error
handling và Hub unavailable behavior.

Không tự tạo endpoint, header, token claim hoặc permission semantics khi
chưa tìm thấy trong Hub.

### 4.3 Implementation rules

-   Hub credentials chỉ ở server env.
-   Không gửi app secret xuống browser.
-   Nếu browser cần gọi Hub, chỉ dùng public-safe client capabilities;
    privileged calls phải qua TM-Admin server.
-   Enforce permissions ở mọi API mutation và data access.
-   UI hide/show permission chỉ là UX; server là enforcement authority.
-   Có graceful error state khi Hub unavailable; không bypass auth.
-   Audit log các thao tác nhạy cảm theo khả năng hiện có.

## 5. MongoDB / Mongoose

-   MongoDB Atlas + Mongoose server-only.
-   Đọc lại implementation hiện tại trong
    `server/middleware/0.mongodb.ts`, models, services và connection
    helpers.
-   Tái sử dụng hoặc nâng cấp `@tuanmjnh/tm-mongo` nếu phù hợp; đọc
    README/source/tests trước.
-   Không tạo kết nối mới cho từng request.
-   Connection helper phải chống concurrent duplicate connect, xử lý
    reconnect/fail-fast, pool và timeout hợp lý.
-   Không copy Mongoose model instance giữa các hot reload contexts;
    tránh `OverwriteModelError`.
-   Có index audit và query performance baseline.
-   Không expose URI, credentials, model internals hoặc raw Mongo errors
    cho client.
-   Hỗ trợ database name/config qua server env; tenant isolation theo
    chiến lược được xác nhận sau audit.
-   Không tự động đổi schema collection trong migration nếu chưa có
    mapping/backup/rollback.

### 5.1 Database configuration

Tên biến đề xuất chỉ là baseline, cần đối chiếu `.env.example` source:

``` env
MONGODB_URI=
MONGODB_NAME=
```

Nếu nhiều môi trường/tenant có database riêng, định nghĩa config
resolution rõ ràng. Không để client gửi MongoDB URI hoặc database name
tùy ý.

## 6. Domain modules và feature parity

Phải bảo toàn các domain đã có trong source. Thứ tự chuyển đổi có thể
theo dependency, nhưng không được loại bỏ module.

### 6.1 System & Access

-   Users / staff identity mapping (phân biệt Hub identities với local
    business staff records).
-   Roles/permissions/routes nếu còn dùng trong domain local.
-   Dynamic menu/navigation.
-   System configs.
-   Root/system operations, seed/recalc.
-   Audit trail và session-related screens nếu còn phù hợp.

Không tạo local admin IAM trùng TM-Hub. Nếu source hiện tại có user/role
models, audit và phân loại: - Hub-managed identity/authorization. -
Local business staff/customer/supplier records. - App-specific
preferences/profile.

### 6.2 Content

-   Posts, pages, categories, attributes, keywords.
-   Draft/publish lifecycle.
-   SEO metadata, slug, locale.
-   Media references.
-   Public read API contracts cho TM-Site.
-   Rich text/editor behavior.

### 6.3 Catalog / Products

-   Products, variants, options, attributes, categories.
-   Pricing, barcode/QR.
-   Bulk import/export.
-   Product media and SEO.
-   Inventory integration boundaries.

### 6.4 Commerce / POS

-   Customers, customer segments.
-   Orders and lifecycle.
-   Cart/checkout public endpoints nếu có.
-   POS counter sales.
-   Payment/transaction integration.
-   Idempotency và concurrency cho order/stock mutation.

### 6.5 Inventory / Purchasing

-   Stock levels and adjustments.
-   Warehouses, transfers.
-   Suppliers.
-   Purchase orders, goods receipt.
-   Stock ledger/audit.
-   Prevent negative/incorrect stock according to existing business
    rules.

### 6.6 Finance

-   Transactions, payments, debts, financial center, reports.
-   Decimal/money precision; không dùng floating point không kiểm soát.
-   Permission và audit cho thao tác tài chính.
-   Không thay đổi business calculations nếu chưa có regression tests.

### 6.7 HR

-   Staff, attendance, payroll.
-   Sensitive data access control.
-   Audit và export safeguards.

### 6.8 Customer/Supplier portals

-   Route boundaries và data ownership.
-   Portal auth strategy phải được xác minh; không dùng Hub admin
    identity cho end-customer login.
-   API scope chỉ truy cập record thuộc chính user/organization.

### 6.9 Notifications

-   In-app notifications.
-   Web Push/VAPID.
-   Firebase Cloud Messaging nếu đang dùng.
-   Email/provider integrations.
-   Secrets chỉ server-side.
-   Unsubscribe/preferences và permission handling.

### 6.10 Company & Config (bắt buộc hoàn thiện)

**Company domain** - Company profile. - Brand profile. - Business/legal
information. - Contact information. - Addresses/locations. - Social
links. - Company introduction/about text. - Logo/media references nếu
quản lý thêm metadata trong DB.

**Config domain** - System configuration. - Website configuration. -
Branding display/theme values. - SEO defaults. - PWA
metadata/configuration. - Feature flags. - Integration settings. -
Runtime/application settings.

Nguyên tắc: - Company là dữ liệu doanh nghiệp/thương hiệu. - Config là
cách ứng dụng vận hành/hiển thị. - Không trộn hai domain thành một
document tùy tiện. - Dữ liệu text và metadata lưu DB. - Static image
assets của TM-Site được quản lý theo tenant folder/storage; TM-Admin có
thể lưu metadata/reference và hướng dẫn triển khai, không giả định có
thể ghi trực tiếp vào filesystem của deployment Website. - Cần hỗ trợ
TM-Admin hoạt động bình thường dù TM-Site chưa được cài đặt.

## 7. API contracts cho TM-Site và consumer khác

TM-Admin cần phân biệt: - Private admin APIs. - Authenticated
internal/service APIs. - Public read-only APIs.

Public API baseline: - Published content/pages. -
Categories/taxonomies. - Published product/catalog data khi bật. -
Company/brand public profile. - Navigation/menu public. - SEO/public
metadata. - Media references.

Yêu cầu: - Versioned API. - DTO contracts và Zod validation. -
Pagination/filter/sort allowlist. - Cache headers/ETag hoặc cache
strategy. - Rate limiting và abuse protection. - CORS allowlist khi cần;
CORS không thay thế auth. - Không trả draft/private/internal fields. -
Tenant context được xác định server-side, không tin tenant ID từ body. -
Public API có thể tắt theo feature/config khi khách hàng chỉ dùng
TM-Admin. - API docs/OpenAPI nếu phù hợp. - Contract tests để consumer
không bị phá vỡ khi update.

## 8. TM-Platform integration

Đọc source packages hiện có: - `@tuanmjnh/tm-types` -
`@tuanmjnh/tm-validators` - `@tuanmjnh/tm-utils` -
`@tuanmjnh/tm-hub-client` - `@tuanmjnh/tm-mongo` -
`@tuanmjnh/tm-ai-client` - `@tuanmjnh/tm-ui`

Đặc biệt: - `tm-ui` là Nuxt UI/Vue package theo README; không import vào
Next.js. - Không tạo lại package `tm-types`, `tm-validators`,
`tm-utils`, `tm-mongo` nếu chức năng hiện tại đủ dùng. - Có thể bổ sung
contracts/API clients hoặc Next server helpers vào TM-Platform sau khi
xác định use cases. - Giữ server-only exports tách biệt với browser
exports. - Không để package browser entry import Mongoose,
`node:crypto`, filesystem hoặc secrets. - Package phải có tests,
typecheck, build, exports map và release version.

## 9. Frontend / UX migration

-   Dùng React App Router.
-   Admin shell: sidebar, header, breadcrumbs, navigation,
    command/search nếu source có.
-   Client-side navigation, table/filter/form interactions.
-   Server components mặc định; client components chỉ cho interactive
    UI.
-   Chọn form library/validation strategy có type safety.
-   Table, editor, drag/drop, chart, import/export, print workflows phải
    có parity.
-   Không chỉ dựng dashboard đẹp mà bỏ nghiệp vụ thật.
-   Dùng design tokens và centralized theme.
-   Responsive cho desktop/tablet/mobile; ưu tiên workflow quản trị
    desktop.
-   Accessibility và keyboard behavior.

## 10. Data migration & backward compatibility

-   Không tự ý drop collections hoặc rename fields.
-   Tạo inventory field/collection/index.
-   Nếu chỉ đổi framework, ưu tiên giữ nguyên MongoDB schema ban đầu.
-   Tạo scripts idempotent, dry-run, logs, checkpoints và rollback.
-   Backup trước migration thật.
-   Test migration trên database copy/staging.
-   So sánh record counts và representative documents.
-   Không chạy seed reset trên production.
-   Seed development phải có credentials an toàn, không dùng mật khẩu
    mặc định công khai.

## 11. Environment & deployment

Tạo `.env.example` mới, có chú thích từng biến. Tối thiểu phân nhóm: -
App URL/Node runtime. - MongoDB URI/database. - TM-Hub integration
settings theo contract đã xác minh. - Storage/media providers. -
Mail/notification providers. - VAPID/FCM nếu dùng. - OAuth provider
settings nếu domain cần. - Logging/observability.

Không commit `.env`, secrets hoặc production config.

Deployment: - Next.js Node server, không static export. - Hỗ trợ
standalone output nếu phù hợp. - Health/readiness endpoints không tiết
lộ secrets. - Graceful shutdown và DB disconnect. - Logs structured,
request ID/correlation ID. - Migrations/seed chạy thành bước kiểm soát
riêng. - Có staging, production, rollback notes. - Kiểm thử target
deploy thực tế; không giả định mọi Vercel/serverless behavior giống
long-lived Node.

## 12. Testing strategy

### Unit

-   Validators, services, permission policies, money calculations,
    business rules.

### Integration

-   Mongo models/repositories.
-   API handlers.
-   TM-Hub adapter mocked theo contract đã xác minh.
-   Storage/email/notification adapters.

### E2E

-   Admin login via Hub.
-   Permission denied/allowed.
-   CRUD từng domain.
-   Content publish.
-   Product/order/POS/inventory flows.
-   Finance/HR permission boundaries.
-   Company/Config update.
-   Import/export.
-   Notifications.
-   API public/private access.

### Regression

-   So sánh API behavior và business calculations với source.
-   Kiểm tra data integrity.
-   Browser bundle không chứa Mongoose/secret.

## 13. Phases và acceptance criteria

### A0 --- Source audit

-   [ ] Inventory toàn bộ pages/routes/components/composables/stores.
-   [ ] Inventory API endpoints và middleware.
-   [ ] Inventory models, indexes, services, seed.
-   [ ] Feature parity matrix.
-   [ ] Auth/RBAC mapping.
-   [ ] Env/deploy inventory.
-   [ ] Không sửa/xóa behavior trước khi mapping.

### A1 --- Foundation

-   [ ] Next.js App Router + React + TypeScript strict.
-   [ ] UI shell và design tokens.
-   [ ] Server/client boundary.
-   [ ] Error handling/logging.
-   [ ] Test/lint/typecheck/build CI.
-   [ ] MongoDB connection utility.
-   [ ] TM-Platform dependencies pinned/versioned.

### A2 --- Hub authentication

-   [ ] Flow xác thực đã đối chiếu TM-Hub.
-   [ ] Login/callback/logout/refresh theo Hub contract.
-   [ ] Session secure.
-   [ ] Server-side permission enforcement.
-   [ ] Hub unavailable behavior an toàn.

### A3 --- Core backend

-   [ ] Models/repositories/services.
-   [ ] API validation/versioning.
-   [ ] Seed/migration tooling.
-   [ ] Audit/logging.
-   [ ] API contract docs.

### A4 --- Admin UI & domains

-   [ ] System/navigation.
-   [ ] Company/Config.
-   [ ] Content.
-   [ ] Catalog/products.
-   [ ] Commerce/POS.
-   [ ] Inventory/purchasing.
-   [ ] Finance.
-   [ ] HR.
-   [ ] Customer/supplier portals.
-   [ ] Notifications/settings.
-   [ ] Mọi domain có test và permission.

### A5 --- API for external consumers

-   [ ] Public read APIs.
-   [ ] Authenticated service APIs.
-   [ ] DTO/schema versioning.
-   [ ] Rate limiting/cache.
-   [ ] Contract tests.
-   [ ] API documentation.

### A6 --- Production readiness

-   [ ] Full build/typecheck/lint/test pass.
-   [ ] E2E critical paths pass.
-   [ ] Data migration rehearsal.
-   [ ] Security review.
-   [ ] Deployment/rollback docs.
-   [ ] TM-Admin chạy không cần TM-Site.

### TM-Admin Definition of Done

Không được tuyên bố hoàn thành nếu chỉ có dashboard hoặc CRUD một phần.
Phải đạt: - Tất cả module source đã được mapping và xử lý trạng thái. -
Critical business workflows có parity và tests. - Hub auth/RBAC thực sự
hoạt động theo contract. - MongoDB persistence và migration an toàn. -
Company/Config quản lý đầy đủ. - Public API contract có tài liệu và
test. - Standalone deploy hoạt động. - Không phụ thuộc TM-Site.

## 14. Handover sang TM-Site

Trước khi bắt đầu TM-Site, tạo/hoàn thiện: -
`docs/api/public-api-contract.md` - `docs/api/service-api-contract.md` -
`docs/data/company-brand-contract.md` -
`docs/data/content-contract.md` -
`docs/deployment/tenant-deployment.md` -
`docs/integration/tm-platform-packages.md`

Chỉ đánh dấu API ổn định khi có version, DTO, auth, tenant rules, error
format, pagination, caching và contract tests.

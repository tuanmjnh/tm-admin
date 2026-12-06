# TM-Admin & TM-Site --- Implementation Overview

> **Tài liệu lịch sử (Historical, `MASTER.md` §8).** Kế hoạch 5-phase trước khi kiểm toán trong thư mục `docs/start/` đã được thay thế bởi bộ tài liệu kiểm toán & lộ trình hiện hành: đọc [`../audit/MASTER.md`](../audit/MASTER.md), [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) và [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md) trước khi thực thi bất kỳ thay đổi nào.
>
> **Tài liệu điều phối tổng thể dành cho AI coding agent**
>
> Phiên bản: 1.0\
> Ngày: 2026-11-24\
> Trạng thái: Architecture baseline --- cần audit source trước khi triển
> khai\
> Thứ tự bắt buộc: **TM-Admin trước → hoàn thiện và ổn định → TM-Site
> sau**

------------------------------------------------------------------------

## 1. Mục tiêu

Chuyển hai repository Nuxt 4 hiện tại sang Next.js/React theo hướng sản
phẩm độc lập, có thể triển khai cho nhiều khách hàng:

-   **TM-Admin**: ứng dụng quản trị tổng hợp, có giao diện admin,
    backend/API server, MongoDB/Mongoose, quản lý cấu hình hệ thống,
    thông tin công ty/thương hiệu và các module nghiệp vụ.
-   **TM-Site**: ứng dụng website độc lập, có SSR/SEO, backend/API
    riêng, Google sign-in cho người dùng cuối, branding assets theo mã
    khách hàng và dữ liệu nội dung lấy qua API.
-   **TM-Platform**: thư viện dùng chung trong repository hiện tại; mở
    rộng có kiểm soát để cung cấp contracts, validators, utilities, SDK,
    models/services dùng chung.
-   **TM-Hub**: tiếp tục là nền tảng hạ tầng chung của hệ sinh thái;
    không đổi phạm vi, không chuyển thành backend riêng cho
    TM-Admin/TM-Site.

Không tạo repository mới. Không gộp bốn repository thành một monorepo
ứng dụng. Không triển khai TM-Site trước TM-Admin.

## 2. Repository nguồn cần đọc

AI phải đọc repository nguồn trước khi thay đổi code. Không được chỉ dựa
vào tài liệu này hoặc README.

  -------------------------------------------------------------------------------------------
  Vai trò                 Repository                                  Mục đích
  ----------------------- ------------------------------------------- -----------------------
  Tham chiếu (read-only)  https://github.com/tuanmjnh/nuxt4-cms       Nguồn tham chiếu: domain
                                                                      rules, schema và service
                                                                      phong phú hơn; không sửa

  Website nguồn           https://github.com/tuanmjnh/nuxt4-website   Nguồn tham khảo/chuyển
                                                                      đổi TM-Site; audit thực
                                                                      tế trước khi kết luận

  Shared platform         https://github.com/tuanmjnh/tm-platform     Tái sử dụng và bổ sung
                                                                      packages

  Hạ tầng IAM             https://github.com/tuanmjnh/tm-hub          Đọc contracts/tài liệu
                                                                      tích hợp; giữ nguyên
                                                                      phạm vi
  -------------------------------------------------------------------------------------------

Mặc định các URL trên trỏ đến repository và branch `main` tại thời điểm
lập tài liệu. Trước khi làm việc, kiểm tra default branch, commit mới
nhất và working tree. Nếu repository đã cập nhật, ưu tiên source hiện
tại thay vì các mô tả snapshot trong tài liệu này.

### 2.1 Snapshot đã xác nhận từ README/package.json

**nuxt4-cms** - README mô tả Nuxt 4 app có SPA-style frontend + Nitro
API. - Các domain đã được mô tả: Content, Products/Catalog,
Commerce/Customers/Orders/POS, Inventory, Purchasing, Finance, HR,
Customer/Supplier portals, Notifications, System, Settings, PWA, i18n. -
README ghi nhận 87 route pages, 189 components, 62 composables, 22 Pinia
stores, khoảng 40 Mongoose models và 27 services tại thời điểm README
được viết. Đây là số liệu tham khảo, phải kiểm kê lại từ source. - Stack
được khai báo: Nuxt 4, Vue 3, Nuxt UI 4, Tailwind CSS 4, Pinia, Mongoose
9, Zod 4, JWT/bcrypt, Cloudinary, Web Push/FCM, TipTap/TinyMCE. - Có tài
liệu trong `docs/`: ARCHITECTURE, API_REFERENCE, ENVIRONMENT,
AUTH_SESSIONS, DEPLOYMENT, PWA và tài liệu từng module. AI phải đọc các
tài liệu này.

**nuxt4-website** - README hiện đang mô tả Nuxt UI starter template,
chưa phải tài liệu mô tả đầy đủ sản phẩm Website. - `package.json` khai
báo Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, Mongoose 9, SQLite dependency,
i18n, sitemap/robots, PWA và một số package khác. - Không được tự giả
định các chức năng Website đã tồn tại. Phải kiểm kê toàn bộ source,
routes, components, composables, server handlers, models, config, assets
và các thay đổi chưa commit trước khi lập migration checklist.

**tm-platform** - README hiện mô tả shared libraries versioned dưới npm
scope `@tuanmjnh`. - Packages được liệt kê: `tm-types`, `tm-validators`,
`tm-utils`, `tm-ai-client`, `tm-hub-client`, `tm-cut-core`, `tm-mongo`,
`tm-ui`. - `tm-ui` hiện là Nuxt UI/Vue package; không mặc định có thể
dùng trực tiếp trong React/Next.js. - README mô tả build bằng pnpm
workspace, tsup, TypeScript declarations, test và release từng package
độc lập. - Phải đọc package README, `package.json`, exports, source,
tests, build scripts và release scripts trước khi mở rộng. Không tạo
package trùng chức năng đang có.

**tm-hub** - README mô tả centralized multi-tenant control plane, IAM,
authorization, dynamic configuration, media/storage gateway,
notifications và AI provider domain. - README hiện mô tả Nuxt 4 +
Supabase/PostgreSQL cho chính TM-Hub. Đây chỉ là thông tin về nội bộ
Hub; không có nghĩa CMS/Website phải dùng chung database của Hub. - Có
tài liệu kiến trúc, IAM/RBAC, provider connections, storage gateway và
multi-app. Phải đọc contracts thực tế trước khi tích hợp. - TM-Hub đang
phục vụ nhiều ứng dụng trong hệ sinh thái; không được thu hẹp nó thành
backend riêng của TM-Admin/TM-Site.

## 3. Quy tắc kiến trúc không được vi phạm

1.  TM-Hub giữ nguyên phạm vi và vai trò hiện tại.
2.  TM-Admin là sản phẩm độc lập; chạy được khi không có TM-Site.
3.  TM-Site là sản phẩm độc lập; có thể lấy dữ liệu từ CMS API hoặc
    nguồn dữ liệu khác.
4.  TM-Admin xác thực quản trị nội bộ (standalone) và enforce
    permission phía server. Tích hợp TM-Hub, nếu bổ sung sau này, phải
    là mở rộng của lớp standalone hiện có và chỉ dùng giao thức Hub thực
    sự hỗ trợ; không thay thế authorization cục bộ.
5.  TM-Site cung cấp đăng nhập người dùng cuối bằng Google OAuth/OIDC;
    tài khoản ứng dụng và quyền người dùng cuối được quản lý trong
    database TM-Site hoặc domain account service được chỉ định.
6.  Không dùng TM-Hub IAM làm nơi thay thế user/customer account của
    website.
7.  Không lưu credential, refresh token, provider secret hoặc private
    key trong browser bundle.
8.  Mongoose và MongoDB chỉ chạy server-side.
9.  TM-Admin và TM-Site có server/backend/API boundary riêng. Có thể
    cùng repository với frontend nhưng phải tách lớp và có thể triển
    khai/scale API độc lập.
10. Không dùng Next.js static export. Cần Node.js server runtime cho
    SSR/API/auth/database.
11. TM-Platform chỉ chứa logic/contracts/integrations thực sự dùng
    chung; không chứa màn hình hoặc nghiệp vụ riêng của một khách hàng.
12. Không tạo repository mới. Giữ bốn repository hiện có; đổi tên repo
    chỉ khi chủ dự án yêu cầu riêng.

## 4. Kiến trúc đích

``` text
TM-Hub
  └── IAM / RBAC / App identity / Provider services / Shared infrastructure
          ▲
          │ Hub SDK / Auth integration
          │
TM-Platform
  ├── tm-types
  ├── tm-validators
  ├── tm-utils
  ├── tm-hub-client
  ├── tm-ai-client
  ├── tm-mongo
  ├── shared domain contracts / API clients / server utilities
  └── React/Next integrations (only when justified)
          ▲                         ▲
          │                         │
      TM-Admin                  TM-Site
      Next.js                   Next.js
      Admin UI                  SSR Website
      Admin API                 Website API
      Mongoose                  Google OAuth/OIDC
      Company/Config            Customer accounts
      Business modules          CMS/API content consumer
```

TM-Admin và TM-Site không được import source code trực tiếp từ
repository còn lại. Giao tiếp qua versioned API contracts hoặc packages
đã phát hành trong TM-Platform.

## 5. Phân định xác thực

### 5.1 TM-Admin

> Verified 2026-12-06 against source. TM-Admin authenticates locally
> (standalone). It does not call TM-Hub to sign in, and no TM-Hub auth
> route or variable exists in this repository.

-   `POST /api/auth/login` verifies email/username + scrypt password
    against the `accounts` collection in TM-Admin's own MongoDB.
-   `POST /api/auth/refresh` rotates the session, `POST /api/auth/logout`
    revokes it, `GET /api/auth/me` reports the current session.
-   Sessions are HMAC-SHA256 signed tokens (`AUTH_SESSION_SECRET`, 12h
    TTL, `jti`) carried as a Bearer header or the HttpOnly
    `tm_admin_session` cookie. Production requires a 32+ char secret and
    fails closed without it.
-   Mọi API quản trị phải xác thực và authorize server-side qua
    `requireWorkspacePermission`; quyền được đọc từ `role`,
    `roleCodes` và collection `roles`, không tin role/permission gửi từ
    browser.
-   TM-Hub vẫn là IAM/control plane chung của hệ sinh thái cho các ứng
    dụng khác. Tích hợp TM-Admin với Hub là hạng mục tương lai, không
    phải hành vi hiện tại; nếu làm, phải mở rộng lớp standalone này chứ
    không thay thế nó.

    Chi tiết: [AUTH_AND_RBAC.md](../architecture/AUTH_AND_RBAC.md).

### 5.2 TM-Site

-   Google sign-in sử dụng OAuth 2.0 Authorization Code Flow với OIDC,
    `state`, `nonce`, PKCE khi phù hợp.
-   Server xác minh ID token: issuer, audience, signature, expiry, nonce
    và các claim cần thiết.
-   Dùng Google `sub` kết hợp provider để định danh liên kết; không dùng
    email làm khóa định danh duy nhất.
-   Lưu profile người dùng, trạng thái, tenant association, roles,
    consent/audit/session trong database của TM-Site.
-   Không yêu cầu Gmail API scope nếu chỉ cần đăng nhập Google.
-   Có chính sách account linking rõ ràng; không tự động gộp hai tài
    khoản chỉ vì email giống nhau.
-   Session cookie cần `HttpOnly`, `Secure` ở production, `SameSite` phù
    hợp, rotation/revocation và CSRF protection theo mô hình auth.

## 6. Tenant code và branding assets

Mỗi bản triển khai TM-Site mặc định được build/deploy cho một mã khách
hàng.

Ví dụ:

``` env
TM_TENANT_CODE=sen-tuan
```

Cấu trúc:

``` text
public/
  tenants/
    default/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
    sen-tuan/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
```

Quy tắc: - Tenant code chỉ là identifier chọn bộ assets/cấu hình triển
khai, không phải cơ chế xác thực hoặc phân quyền. - Validate tenant code
theo allowlist pattern, ví dụ `^[a-z0-9]+(?:-[a-z0-9]+)*$`. - Chặn path
traversal; không nối trực tiếp chuỗi ENV vào filesystem path mà không
validate. - Resolve từng asset độc lập: tenant file nếu tồn tại →
default file → asset fallback tích hợp. - Nếu folder tenant không tồn
tại, log cảnh báo và dùng default; không làm hỏng toàn bộ build. - Với
Next.js `public/`, URL asset phải ổn định và có thể truy cập sau deploy.
Có thể chọn/copy bộ assets vào build output hoặc resolve URL
tenant-aware. Kiểm chứng hành vi trong môi trường deploy thực tế. - Nếu
build riêng từng khách hàng, `TM_TENANT_CODE` có thể là build arg hoặc
runtime env tùy cách đóng gói. Chốt rõ trong pipeline; không giả định
mọi platform đều expose build env giống nhau. - Một build phục vụ nhiều
tenant theo domain là chế độ tương lai riêng, không nằm trong MVP mặc
định.

## 7. Company và Config

TM-Admin đã có định hướng hai domain:

**Company** - Company profile - Brand profile - Legal/business
information - Address, phone, email, contact details - Social links -
Company introduction/about - Business locations/branches nếu cần

**Config** - System configuration - Website configuration - Branding
display/theme configuration - SEO defaults - PWA settings (metadata,
không thay thế static icons) - Feature flags - Integration settings -
API/runtime behavior settings

Không trộn Company và Config vào một collection JSON khổng lồ. Chọn
collection/schema theo domain và truy cập qua service layer. Nội dung
text/SEO/brand metadata được quản lý trong DB; logo/favicon/PWA image
files được quản lý theo folder tenant hoặc storage asset strategy.

## 8. Database và dữ liệu

-   TM-Admin sử dụng MongoDB Atlas + Mongoose server-side.
-   TM-Site có database/config riêng hoặc nguồn dữ liệu riêng theo triển
    khai.
-   Không mặc định hai ứng dụng truy cập cùng một database/collection.
-   Website ưu tiên lấy nội dung từ public API của TM-Admin/CMS vì API
    là boundary ổn định hơn schema MongoDB.
-   TM-Site vẫn có thể dùng Mongoose cho website-specific data: users,
    OAuth identities, sessions, consent, local settings,
    cache/projection nếu cần.
-   Nếu direct DB mode được bật, phải có schema/version compatibility,
    access control, tenant isolation và chỉ chạy server-side.
-   Tạo index cho tenant keys, unique provider identities, slug/locale
    và các query paths quan trọng.
-   Tránh N+1 query, không tạo connection mới mỗi request; dùng
    connection pooling phù hợp serverless/long-lived Node runtime.
-   Không copy model Mongoose giữa ứng dụng. Shared model factory/types
    chỉ được đặt ở TM-Platform khi có nhiều consumer thực sự và không
    làm rò rỉ server-only dependency.

## 9. TM-Platform --- nguyên tắc mở rộng

Audit packages hiện có trước. Nhóm khả năng có thể cần:

-   Shared contracts/types và DTOs
-   Zod schemas
-   Pure utilities
-   API client/fetch abstractions
-   TM-Hub SDK adapters
-   Auth/permission integration helpers
-   Mongoose connection utilities và model factories server-only
-   CMS public API client
-   React/Next adapters nếu có nhiều consumer thực tế

Không tạo tất cả package chỉ vì có tên trong danh sách. Ưu tiên package
nhỏ, API rõ, test, exports map browser/server, version riêng. Giữ
`tm-ui` Vue/Nuxt độc lập; chỉ xây React UI package nếu có nhu cầu được
xác nhận.

## 10. Thứ tự triển khai bắt buộc

### Phase 0 --- Audit

-   Audit 4 repos và docs.
-   Xác định module, routes, APIs, models, services, permissions, seed
    data, environment variables.
-   Lập mapping Nuxt/Vue → Next/React.
-   Ghi nhận tính năng hiện có, thiếu, lỗi và nợ kỹ thuật.
-   Không xóa code cũ trước khi mapping và xác nhận parity.

### Phase 1 --- TM-Platform readiness

-   Kiểm tra packages hiện có.
-   Bổ sung chỉ những contracts/utilities cần thiết để TM-Admin tích
    hợp.
-   Xác định package versioning/release.
-   Không refactor TM-Hub.

### Phase 2 --- TM-Admin migration

-   Dựng Next.js App Router, React, TypeScript, UI foundation.
-   Giữ auth standalone và enforce permission server-side.
-   Chuyển database/models/services/API.
-   Chuyển các module nghiệp vụ theo thứ tự ưu tiên và dependency.
-   Chuyển Company/Config.
-   Kiểm thử API, RBAC, data migration, deployment.
-   Hoàn thành acceptance checklist TM-Admin trước khi chuyển Phase 3.

### Phase 3 --- TM-Site audit & design

-   Audit source Website thực tế.
-   Xác định public routes, SEO, content model, i18n, PWA, integrations.
-   Chốt API contracts với TM-Admin.
-   Chốt Google OAuth và website account model.
-   Chốt tenant branding asset resolver.

### Phase 4 --- TM-Site migration

-   Next.js App Router SSR.
-   Website API server.
-   Google OAuth/OIDC và customer account DB.
-   Public CMS API client.
-   Tenant assets + fallback.
-   SEO/i18n/PWA.
-   E2E, performance, security, deploy per tenant.

## 11. Quy tắc làm việc cho AI coding agent

1.  Bắt đầu bằng audit, không viết code ngay.
2.  Đọc README, package manifests, docs, source, tests, CI, deployment
    config và git status.
3.  Tạo `docs/migration/` hoặc thư mục docs tương đương trong repo đích
    để lưu audit, mapping và decision records.
4.  Giữ nguyên business behavior trừ khi có yêu cầu thay đổi được ghi
    nhận.
5.  Không bỏ module chỉ vì migration phức tạp.
6.  Không thay đổi TM-Hub.
7.  Không tạo repo mới.
8.  Không giả định API TM-Hub; xác minh từ source/docs.
9.  Không đưa Mongoose, secrets, Node APIs vào client bundle.
10. Không dùng static export.
11. Mỗi phase phải có test và báo cáo hoàn thành.
12. Không bắt đầu TM-Site implementation khi TM-Admin API contracts chưa
    ổn định.
13. Mọi thay đổi schema phải có migration/compatibility plan.
14. Không tự động chạy destructive DB operations, seed reset hoặc drop
    collection trên môi trường thật.
15. Không hardcode credential mẫu vào source.
16. Khi phát hiện tài liệu khác source, source hiện tại là căn cứ kỹ
    thuật; cập nhật tài liệu để phản ánh sự thật.

## 12. Definition of Done cấp hệ sinh thái

-   [ ] TM-Hub không bị thay đổi phạm vi hoặc kiến trúc.
-   [ ] TM-Platform packages có version, tests, build và exports rõ
    ràng.
-   [ ] TM-Admin hoạt động độc lập, có API server và database riêng.
-   [ ] TM-Admin login (standalone) và enforce permission server-side.
-   [ ] Company và Config quản lý được qua TM-Admin.
-   [ ] TM-Site hoạt động độc lập với nguồn dữ liệu cấu hình.
-   [ ] TM-Site SSR/SEO hoạt động trên Node runtime.
-   [ ] TM-Site Google login và customer accounts được quản lý
    server-side.
-   [ ] Branding assets theo `TM_TENANT_CODE` và fallback per-file.
-   [ ] Không có secrets hoặc MongoDB/Mongoose trong browser bundle.
-   [ ] Có kiểm thử tenant isolation, auth, permissions, API và
    deployment.
-   [ ] Có tài liệu build/deploy và rollback cho từng ứng dụng.

------------------------------------------------------------------------

## 13. Tài liệu triển khai theo ứng dụng

1.  [01-TM-ADMIN-MIGRATION.md](./01-TM-ADMIN-MIGRATION.md) --- phải hoàn
    thiện trước.
2.  [02-TM-SITE-MIGRATION.md](./02-TM-SITE-MIGRATION.md) --- chỉ triển
    khai sau khi TM-Admin API contracts ổn định.
3.  [app-managed-providers.md](../integration/app-managed-providers.md) --- kiến trúc App-Managed Providers (19 AI + 9 Infra) đồng bộ với `tm-hub` & `tm-platform`.
4.  [UI_ARCHITECTURE_GUIDE.md](../architecture/UI_ARCHITECTURE_GUIDE.md) & [AGENTS.md](../../AGENTS.md) --- quy chuẩn tái sử dụng component, `GridList` (`list`/`grid`), Dropdown Actions & Mobile Context Menu.

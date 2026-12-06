# TM-Site --- Next.js Website Platform & Multi-Customer Deployment Specification

> **Tài liệu lịch sử (Historical, `MASTER.md` §8).** Việc triển khai TM-Site bị khóa bởi các quyết định `D3`, `D5` trong [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) và Phase `A3`–`A4` trong [`../audit/UPGRADE_ROADMAP.md`](../audit/UPGRADE_ROADMAP.md).
>
> **Tài liệu triển khai ưu tiên số 2 --- chỉ bắt đầu sau khi TM-Admin hoàn thiện các API contracts cần thiết**
>
> Phiên bản: 1.0\
> Ngày: 2026-11-24\
> Source repository: https://github.com/tuanmjnh/nuxt4-website\
> CMS/API consumer: https://github.com/tuanmjnh/nuxt4-cms (sau chuyển
> đổi là TM-Admin)\
> Shared packages: https://github.com/tuanmjnh/tm-platform

------------------------------------------------------------------------

## 1. Mục tiêu sản phẩm

TM-Site là nền tảng website độc lập cho nhiều khách hàng, được xây dựng
bằng Next.js/React.

Mỗi khách hàng có thể có: - Một bản build/deploy TM-Site riêng. -
API/backend server riêng. - Cấu hình API endpoint riêng. - Mã khách hàng
chọn bộ branding assets. - Nội dung text/company/SEO lấy từ
database/API. - Google sign-in cho người dùng cuối. - Database website
riêng cho customer accounts, OAuth identities, sessions và dữ liệu đặc
thù.

TM-Site không bắt buộc phải dùng TM-Admin. Khi có TM-Admin, Website ưu
tiên lấy dữ liệu public qua TM-Admin API. Nếu không có CMS, Website có
thể dùng API hoặc data source tương thích khác.

## 2. Source audit bắt buộc

Repository nguồn: `https://github.com/tuanmjnh/nuxt4-website`

README hiện tại chỉ mô tả Nuxt UI starter template. `package.json` có
Nuxt 4, Vue 3, Nuxt UI 4, Tailwind 4, Mongoose, SQLite dependency, i18n,
sitemap/robots, PWA và các packages liên quan.

Không được kết luận đây chỉ là starter hoặc đã có một website hoàn chỉnh
khi chưa đọc toàn bộ source. Audit: - Git status, branches, latest
commit. - `package.json`, lockfile, `nuxt.config.ts`, app config. -
`app/`, `pages/`, `components/`, `layouts/`, `composables/`,
`stores/`. - `server/`, API handlers, middleware, models, services. -
`content/`, `i18n/`, `public/`, `assets/`, `images/`. - SEO metadata,
sitemap, robots, PWA/service worker. - Tests, CI, deploy config,
environment files. - Các docs và TODO hiện có.

Tạo: - `docs/migration/00-source-audit.md` -
`docs/migration/01-route-and-page-inventory.md` -
`docs/migration/02-api-and-data-source-inventory.md` -
`docs/migration/03-seo-i18n-pwa-audit.md` -
`docs/migration/04-tenant-branding-design.md` -
`docs/migration/05-auth-account-design.md` -
`docs/migration/06-migration-decisions.md`

Ghi đường dẫn file cụ thể, không đoán chức năng.

## 3. Kiến trúc Next.js đích

### 3.1 Baseline

-   Next.js App Router.
-   React + TypeScript strict.
-   Server Components mặc định cho trang public.
-   Client Components cho tương tác.
-   Node.js runtime cho SSR, Website API, OAuth callback và Mongoose.
-   Không static export.
-   Có thể dùng `output: "standalone"` khi deploy Node server phù hợp.
-   SEO qua Metadata API, dynamic metadata, sitemap, robots, canonical
    URLs.
-   i18n theo audit và yêu cầu sản phẩm.
-   Cache/revalidation theo từng nhóm dữ liệu; không cache private
    customer data.
-   Tách Website API/backend khỏi page rendering theo boundary rõ ràng.

### 3.2 Logical components

``` text
TM-Site
  ├── Web SSR Server
  │     ├── Public pages
  │     ├── SEO metadata
  │     ├── Tenant runtime context
  │     └── Data fetching
  │
  ├── Website API Server
  │     ├── Google OAuth callbacks
  │     ├── Customer account APIs
  │     ├── Session APIs
  │     ├── Public website APIs
  │     └── CMS/source adapters
  │
  ├── Data layer
  │     ├── TM-Site MongoDB (accounts/sessions/local data)
  │     └── External CMS/API clients
  │
  └── Branding resolver
        ├── Tenant assets
        └── Default fallback
```

Server và API có thể cùng repository, nhưng cần có deployment
boundaries, env config, health checks, auth boundaries và scaling
strategy riêng. Không cần tạo repository mới.

## 4. Tenant code và per-customer branding assets

### 4.1 Deployment parameter

Ví dụ:

``` env
TM_TENANT_CODE=sen-tuan
```

Đây là mã khách hàng được dùng để chọn folder assets tương ứng. Với mô
hình triển khai ban đầu, một build/deploy phục vụ một tenant.

### 4.2 Folder layout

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
    customer-b/
      favicon.ico
      logo.svg
      logo.png
      apple-touch-icon.png
      pwa-192.png
      pwa-512.png
      og-image.png
```

Có thể mở rộng các asset slots theo nhu cầu: - Brand logo light/dark. -
Header/footer logo. - Favicon sizes. - PWA icons. - Apple touch icon. -
Open Graph/social share image. - Login illustration/background. -
Brand-specific static illustrations.

Không lưu text nội dung công ty, slogan hoặc SEO description cố định
trong folder assets; những dữ liệu này thuộc database/API.

### 4.3 Fallback algorithm

Fallback độc lập cho từng asset:

1.  Resolve tenant code đã validate.
2.  Kiểm tra asset tồn tại trong `tenants/{tenantCode}/`.
3.  Nếu không có, kiểm tra `tenants/default/`.
4.  Nếu default cũng không có, dùng built-in fallback hoặc omit theo
    loại asset.
5.  Log warning cho thiếu asset tenant; không log secret.
6.  Trả URL ổn định mà Next.js có thể render trong
    SSR/metadata/manifest.

Không fallback cả folder theo kiểu chỉ cần thiếu một file là bỏ toàn bộ
tenant assets. Mỗi file phải fallback độc lập.

### 4.4 Safety

-   Validate mã theo `^[a-z0-9]+(?:-[a-z0-9]+)*$`.
-   Chặn `..`, slash, backslash, null bytes và path traversal.
-   Không cho request query param tùy ý đổi tenant nếu deployment là
    single-tenant.
-   Không sử dụng `TM_TENANT_CODE` như auth/permission proof.
-   Không expose absolute filesystem paths.
-   Kiểm tra file allowlist/manifest; tránh đọc arbitrary path.
-   Asset URLs không được chứa secrets.

### 4.5 Build-time vs runtime

MVP: một tenant cho một deployment. - ENV có thể được cung cấp trong
build pipeline hoặc runtime tùy cách resolver được triển khai. - Phải
quyết định rõ asset selection xảy ra lúc build hay lúc server start. -
Nếu assets nằm trong `public/` và được copy theo build, cần xác minh
Next build/deploy artifact chứa đúng file. - Nếu runtime env đổi sau
build, không giả định folder assets tự thay đổi; cần thiết kế runtime
asset resolution hoặc build lại. - Không tạo một bản build đa tenant
theo domain ở MVP. - Multi-tenant runtime theo domain là phase tương lai
riêng, cần tenant resolver, domain mapping, cache isolation và asset
hosting strategy.

## 5. Config và Company data

TM-Admin quản lý các domain Company và Config trong database. TM-Site
đọc các dữ liệu public qua API.

### 5.1 Company data

-   Company name/legal name.
-   Brand display name.
-   About/introduction.
-   Address/location.
-   Phone/email/contact.
-   Social links.
-   Business information được phép public.
-   Company/brand metadata.

### 5.2 Website config

-   Site title/name.
-   Tagline.
-   Theme colors/design tokens.
-   Header/footer configuration.
-   Navigation.
-   SEO defaults.
-   Default locale/language.
-   Feature flags.
-   Contact/social display options.
-   Website integrations (public-safe config only).

### 5.3 SEO config

-   Default title/description.
-   Per-page title/description.
-   Canonical URL.
-   Open Graph metadata.
-   Robots directives.
-   Sitemap inclusion/priority/frequency nếu cần.
-   Structured data.

### 5.4 Nguồn dữ liệu

Ưu tiên: 1. TM-Site server đọc public API của TM-Admin. 2. Có thể dùng
API/data provider khác thông qua adapter. 3. Direct MongoDB mode chỉ là
tùy chọn triển khai đặc biệt; server-only, schema compatibility phải
được quản lý và không phải mặc định.

TM-Site không được phụ thuộc trực tiếp vào TM-Admin MongoDB schema trong
mode mặc định.

## 6. TM-Admin API integration

Trước khi code, đọc các contracts bàn giao từ TM-Admin: - Public API
contract. - Company/brand data contract. - Content/page/category
contracts. - Product/catalog contract nếu website có catalog. - Media
URL/asset contract. - Error/pagination/cache behavior. - Tenant
identification and authorization.

Yêu cầu: - API base URL cấu hình qua server env. - Không hardcode domain
CMS. - Dùng API client package từ TM-Platform nếu có. - Server-side API
credentials nếu cần; không expose private token. - Public read APIs
không được cấp quyền ghi. - Timeout/retry/backoff hợp lý. - Cache theo
tag/path và revalidation webhook khi CMS publish/update. - Không cache
lỗi auth hoặc private data như public. - Fallback/error page khi CMS API
unavailable; không giả lập nội dung như thể đã load thành công. - Nếu
website dùng source khác, triển khai adapter có cùng domain contract.

ENV đề xuất (tên cuối cùng cần thống nhất trong implementation):

``` env
TM_TENANT_CODE=sen-tuan
TM_SITE_API_BASE_URL=https://site-api.example.com
TM_CMS_API_BASE_URL=https://admin-api.example.com
TM_SITE_DATABASE_URI=
TM_SITE_DATABASE_NAME=
```

Không bắt buộc dùng cả hai API base URL nếu API topology khác. Secrets
chỉ ở server.

## 7. Google OAuth/OIDC và customer accounts

TM-Site là public-facing website. Đăng nhập Google dành cho khách
hàng/người dùng cuối, không dùng TM-Hub admin login.

### 7.1 OAuth flow

-   Authorization Code Flow + OIDC.
-   `state`, `nonce`, PKCE theo thư viện và flow.
-   Redirect URI chính xác theo domain.
-   Validate issuer, audience, signature, expiry, nonce.
-   Lưu Google `sub` làm provider subject ổn định.
-   Scope tối thiểu: `openid email profile`.
-   Không xin Gmail mailbox access nếu chỉ cần login.
-   Credentials và token exchange chỉ ở server.

### 7.2 Account database

Tối thiểu cần domain: - `users` --- local website user profile/status. -
`user_identities` --- provider, providerSubject, userId, email snapshot,
verified status. - `user_sessions` --- session
lifecycle/revocation/expiry. - `user_consents` --- consent/legal
acceptance nếu cần. - `user_activity` hoặc audit records --- chỉ lưu dữ
liệu cần thiết.

Tên collection và schema phải được đối chiếu với TM-Platform/current
source trước khi tạo. Không tạo duplicate model package nếu đã có
package tương đương.

### 7.3 Identity rules

-   Unique key: `(tenantId, provider, providerSubject)` hoặc
    `(provider, providerSubject)` nếu database được cô lập theo tenant.
-   Không định danh user chỉ bằng email.
-   Không tự động merge Google identity với local account chỉ vì email
    trùng.
-   Xác minh `email_verified` khi cần email trust.
-   Có account linking flow rõ ràng.
-   Account disabled/blocked không được tạo session.
-   Tenant isolation trong login, session lookup và account APIs.

### 7.4 Session security

-   Cookie `HttpOnly`, `Secure` production, `SameSite` phù hợp.
-   CSRF protection cho state-changing requests.
-   Rotate session ID sau login/privilege change.
-   Logout revoke session.
-   Expiry/cleanup.
-   Rate limit login/callback/account endpoints.
-   Không trả access/refresh tokens cho browser nếu không cần.
-   Không lưu Google client secret trong client config.

## 8. TM-Site database

MongoDB/Mongoose server-side chỉ dùng cho website-specific data: -
Customer accounts/identities/sessions. - Consent/preferences. -
Website-specific interactions (nếu có). - Local
configuration/cache/projection khi cần.

Không mặc định lưu toàn bộ CMS content trong TM-Site database. Nếu cần
local cache/read model, định nghĩa ownership, TTL/revalidation và
source-of-truth rõ ràng.

Mỗi deployment có thể cấu hình database riêng:

``` env
TM_SITE_DATABASE_URI=
TM_SITE_DATABASE_NAME=
```

Không truy cập database từ React client.

## 9. PWA, favicon và metadata

-   PWA manifest phải dùng tenant-aware name/short_name/theme colors và
    icon URLs.
-   Icon URLs resolve qua tenant asset resolver.
-   Favicon/Apple icon theo tenant.
-   Metadata API lấy company/site config từ server data layer.
-   Không để static metadata import nhầm tenant.
-   Service worker cache phải phân biệt versioned assets và tenant data.
-   Không cache private account APIs trong service worker.
-   Cần test install/update/uninstall và icon trên browser/mobile thực
    tế.

## 10. SEO, SSR, performance

-   Server Components mặc định cho public content.
-   Dynamic metadata từ Company/Config và page records.
-   Canonical URL theo domain triển khai.
-   Sitemap chỉ chứa published public pages.
-   Robots config theo môi trường; staging không index.
-   Structured data đúng loại nội dung.
-   Locale/hreflang theo cấu hình thực tế.
-   Image optimization và dimensions.
-   Cache/revalidation theo tag hoặc path.
-   Không cache tenant A data sang tenant B.
-   Tối ưu TTFB, LCP, CLS; tránh client-side fetching cho dữ liệu cần
    SEO.
-   API timeout và graceful degradation.

## 11. TM-Platform packages

Audit package hiện có trước khi dùng: - `tm-types` - `tm-validators` -
`tm-utils` - `tm-api-client` (nếu đã có hoặc được bổ sung) -
`tm-mongo` - `tm-hub-client` (không dùng cho public Google customer auth
trừ khi có use case cụ thể) - `tm-ai-client` nếu website có AI features.

Có thể bổ sung CMS public API client hoặc generic content API client
trong TM-Platform khi có nhiều consumer. Không tạo `tm-site-client` nếu
chỉ TM-Site dùng và không có lý do reuse. Không dùng `tm-ui` Vue package
trong React.

## 12. Build/deploy cho nhiều khách hàng

### 12.1 Mỗi khách hàng một deployment

Ví dụ:

``` text
Deployment: sen-tuan
  TM_TENANT_CODE=sen-tuan
  TM_CMS_API_BASE_URL=https://admin-api.sen-tuan.example
  TM_SITE_DATABASE_NAME=site_sen_tuan
  Branding folder: public/tenants/sen-tuan/

Deployment: customer-b
  TM_TENANT_CODE=customer-b
  TM_CMS_API_BASE_URL=https://admin-api.customer-b.example
  TM_SITE_DATABASE_NAME=site_customer_b
  Branding folder: public/tenants/customer-b/
```

Một số khách hàng có thể dùng default branding folder nếu chưa có folder
riêng, nhưng database/API tenant identity vẫn phải là mã khách hàng
thật.

### 12.2 Build pipeline

-   Input tenant code.
-   Validate format.
-   Resolve tenant assets.
-   Check asset manifest.
-   Build Next.js Node server.
-   Run typecheck/tests.
-   Package correct runtime assets.
-   Deploy API and SSR service with matching tenant env.
-   Verify health, domain, OAuth redirect URI, CMS API connectivity,
    branding assets and PWA manifest.

### 12.3 Example scripts (illustrative)

``` bash
TM_TENANT_CODE=sen-tuan pnpm build
```

Không được thêm script chỉ đổi ENV nếu resolver thực tế không sử dụng
ENV tại thời điểm đó. Xác định build-time/runtime semantics bằng test.

### 12.4 Runtime config vs build config

-   `TM_TENANT_CODE`: tenant deployment identity.
-   `TM_CMS_API_BASE_URL`: server-only upstream.
-   `TM_SITE_DATABASE_URI`: server-only secret.
-   Google OAuth client ID/secret: server-side config; public client ID
    chỉ expose khi implementation thực sự cần.
-   Branding text: database/API, không hardcode build env.
-   Static assets: tenant folder + default fallback.

## 13. Testing strategy

-   Tenant code validation and path traversal tests.
-   Asset resolution per-file fallback tests.
-   Missing tenant folder fallback tests.
-   Missing default asset behavior.
-   Build artifact contains correct assets.
-   SSR metadata correct per tenant.
-   PWA manifest and icons correct.
-   CMS API adapter contract tests.
-   CMS unavailable timeout/fallback.
-   Google OAuth state/nonce/issuer/audience/signature tests.
-   Account creation and provider identity uniqueness.
-   Account linking collision tests.
-   Session rotation/revocation/CSRF tests.
-   Tenant isolation tests.
-   SEO canonical/sitemap/robots tests.
-   No secret/Mongoose in browser bundle.
-   E2E critical public pages and login.

## 14. Phases và acceptance criteria

### S0 --- Audit

-   [ ] Full source inventory.
-   [ ] Existing page/routes/API/models/assets documented.
-   [ ] SEO/i18n/PWA audit.
-   [ ] Confirm what must be preserved.
-   [ ] Review TM-Admin API contracts.

### S1 --- Foundation

-   [ ] Next.js App Router.
-   [ ] SSR Node runtime.
-   [ ] Server/API boundaries.
-   [ ] Error/logging/health.
-   [ ] Environment schema validation.
-   [ ] Build/deploy pipeline.

### S2 --- Tenant branding

-   [ ] `TM_TENANT_CODE`.
-   [ ] Tenant folder mapping.
-   [ ] Per-file fallback to default.
-   [ ] Path traversal prevention.
-   [ ] Logo/favicon/PWA/OG assets.
-   [ ] Build artifact verification.

### S3 --- Data integration

-   [ ] CMS API client.
-   [ ] Company/brand config.
-   [ ] Content/page/category.
-   [ ] Catalog if required.
-   [ ] Cache/revalidation.
-   [ ] Alternative data-source adapter.

### S4 --- Website features

-   [ ] Public pages/routes from audit.
-   [ ] Responsive layouts.
-   [ ] i18n.
-   [ ] SEO metadata/sitemap/robots.
-   [ ] PWA.
-   [ ] Forms/contact and integrations from source audit.

### S5 --- Customer authentication

-   [ ] Google OAuth/OIDC.
-   [ ] Local user records.
-   [ ] Provider identity linking.
-   [ ] Session management.
-   [ ] Customer account APIs/UI.
-   [ ] Tenant isolation and abuse protection.

### S6 --- Production readiness

-   [ ] SSR/API deploy independently.
-   [ ] Per-customer build tested.
-   [ ] Branding fallback tested.
-   [ ] Google OAuth production callback tested.
-   [ ] SEO/PWA verified.
-   [ ] Performance/security tests.
-   [ ] Runbook and rollback docs.

## 15. TM-Site Definition of Done

-   [ ] Website chạy độc lập trên Node server, có SSR.
-   [ ] API/backend riêng và có thể deploy/scale riêng.
-   [ ] Không cần TM-Admin để build hoặc boot; nếu không có CMS thì dùng
    configured data adapter khác.
-   [ ] CMS integration dùng API contract, không phụ thuộc trực tiếp
    Mongo schema.
-   [ ] `TM_TENANT_CODE` chọn đúng assets.
-   [ ] Thiếu từng file tenant sẽ fallback đúng file default.
-   [ ] Company/brand text lấy từ DB/API.
-   [ ] Google sign-in hoạt động an toàn.
-   [ ] Customer accounts được quản lý trong database.
-   [ ] Tenant isolation được test.
-   [ ] SEO, sitemap, robots, PWA và metadata đúng theo tenant.
-   [ ] Không có secrets/Mongoose trong browser bundle.
-   [ ] Có tài liệu build/deploy riêng cho từng khách hàng.

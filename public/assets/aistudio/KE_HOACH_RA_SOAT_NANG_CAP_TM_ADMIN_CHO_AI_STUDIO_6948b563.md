# Kế hoạch rà soát và nâng cấp TM-Admin

> Tài liệu định hướng để Google AI Studio kiểm tra repository, đề xuất và thực hiện nâng cấp TM-Admin theo từng giai đoạn.  
> Dự án đích: `D:\Applications\tm-admin` (Next.js).  
> Dự án tham chiếu: `D:\Applications\nuxt4-cms` (Nuxt 4).  
> Nguyên tắc dữ liệu: tài khoản xác thực tập trung qua TM-Hub; TM-Admin giữ dữ liệu nghiệp vụ.

## 1. Mục tiêu

Hoàn thiện TM-Admin thành hệ thống quản trị mới có thể thay thế dần các chức năng cần thiết của `nuxt4-cms`, đồng thời:

- Dùng TM-Hub làm hệ thống duy nhất để xác thực danh tính người dùng.
- Không lưu mật khẩu, password hash hoặc tài khoản đăng nhập local trong TM-Admin.
- Tiếp tục lưu dữ liệu nghiệp vụ trong MongoDB mà TM-Admin được cấu hình để sử dụng: khách hàng, nhà cung cấp, hồ sơ nhân sự, sản phẩm, đơn hàng, kho, nội dung, tài chính và cấu hình công ty.
- Chỉ lưu ID/định danh TM-Hub trong hồ sơ nghiệp vụ khi cần liên kết một hồ sơ với người dùng đăng nhập.
- Hỗ trợ tenant/brand theo mã cấu hình, ví dụ `sen-tuan`, có fallback an toàn về `default`.
- Bảo đảm tương thích dữ liệu hiện hữu bằng quy trình kiểm tra, mapping và migration có kiểm soát.
- Nâng cấp theo từng giai đoạn, có tiêu chí hoàn thành và kiểm chứng trước khi chuyển giai đoạn.

## 2. Bối cảnh và phát hiện cần dùng làm đầu vào

Các phát hiện sau đến từ lần audit chỉ đọc. Hãy xác minh lại trên repository và database được cung cấp trước khi thay đổi vì code, dữ liệu hoặc môi trường có thể đã cập nhật:

1. `tm-admin` có 71 file API dưới `app/api`; `nuxt4-cms` có 369 file dưới `server/api`. Không coi hai hệ thống đã đạt parity.
2. Database được kiểm tra có tên `tm-admin`. Collection `companies` có 1 bản ghi nhưng không có `key: "primary"`; collection `system_configs` có 69 bản ghi nhưng cũng không có `key: "primary"`. API mới đang truy vấn theo khóa đó.
3. Database có 0 bản ghi `accounts` và 16 bản ghi `users`. Luồng đăng nhập local mới tra collection `accounts`; mục tiêu kiến trúc mới là bỏ đăng nhập local và dùng TM-Hub.
4. Database có nhiều thế hệ dữ liệu song song như `items`/`products`, `catalog_categories`/`categories`, `contents`/`content`, cùng các collection `crm_*`. Không được tự ý gộp hoặc xóa các collection này.
5. TM-Admin đang có policy quyền nhân viên hardcode, trong khi Role lưu permission trong MongoDB. Cần xác minh và thống nhất nguồn quyền thực thi.
6. Session revocation đang dùng bộ nhớ tiến trình; cần đánh giá với triển khai nhiều instance/serverless.
7. `tm-admin` đang chậm hơn `origin/main` một commit. `nuxt4-cms` có thay đổi local chưa commit và file untracked. Bảo toàn các thay đổi này; không reset, checkout, clean hoặc ghi đè.
8. Lần audit đã chạy typecheck, boundary check và lint của `tm-admin` thành công. Chưa chạy build hoặc test tích hợp. Test tích hợp có thể gọi API ghi dữ liệu và cần môi trường staging riêng.

## 3. Nguyên tắc bắt buộc khi AI Studio thực hiện

### 3.1. Bảo vệ repository và bí mật

- Đọc `AGENTS.md`, README, tài liệu architecture, migration và API contracts trong cả hai dự án trước khi sửa code.
- Bắt đầu bằng `git status` ở cả hai repository. Ghi lại các file đã thay đổi trước khi làm việc.
- Không ghi đè hoặc xóa thay đổi local có sẵn trong `nuxt4-cms`; không tự cập nhật branch hoặc merge commit.
- Không đọc, in, đưa vào log, câu trả lời hoặc tài liệu bất kỳ secret nào từ `.env`, `.env.local`, credentials, MongoDB URI, TM-Hub secret, token hay dữ liệu nhạy cảm.
- Có thể đọc tên biến môi trường và kiểm tra biến đã cấu hình hay chưa, nhưng không xuất giá trị.
- Không đưa dữ liệu cá nhân, email, điện thoại, mật khẩu, hash, token, địa chỉ hoặc khóa API vào báo cáo. Khi kiểm tra dữ liệu mẫu, chỉ ghi tên field, kiểu dữ liệu và trạng thái redacted.

### 3.2. Bảo vệ dữ liệu

- Giai đoạn rà soát ban đầu chỉ được dùng thao tác đọc: list database/collection/index, đếm an toàn, kiểm tra field shape với giá trị redacted.
- Không ghi, cập nhật, xóa, seed, migrate, tạo index hoặc thay đổi schema trên database production trong giai đoạn audit.
- Không chạy test tích hợp hoặc script nếu chúng có thể gọi API ghi tới database đang cấu hình.
- Migration chỉ được chạy sau khi có kế hoạch được người dùng duyệt, backup xác nhận, database staging và phương án rollback.
- Không sửa dữ liệu thật bằng script một lần. Migration phải có dry-run, báo cáo trước/sau, khả năng chạy lại an toàn và log lỗi không chứa dữ liệu nhạy cảm.

### 3.3. Cách làm

- Trước tiên lập báo cáo kiểm tra và danh sách file dự kiến thay đổi; không bắt đầu migration hoặc thay đổi dữ liệu chỉ từ suy đoán.
- Chia thay đổi code thành các bước nhỏ, độc lập, mỗi bước có tiêu chí nghiệm thu.
- Ưu tiên tái sử dụng component, API patterns, validation, security headers và logger đang có.
- Giữ ranh giới Client/Server: client không import `server/*`, Mongoose, filesystem, secrets hoặc SDK chỉ dành cho server.
- Xác thực và phân quyền bắt buộc được kiểm tra ở server API; ẩn nút trên UI không được xem là bảo mật.
- Không thêm dữ liệu demo vào runtime production.
- Không tuyên bố feature parity nếu mới có UI hoặc model mà chưa có API, validation, authorization, persistence và kiểm thử.

## 4. Mô hình đích: TM-Hub và TM-Admin

### 4.1. TM-Hub chịu trách nhiệm

- Đăng nhập, mật khẩu, MFA nếu được bật ở Hub, trạng thái tài khoản và vòng đời danh tính.
- Định danh người dùng ổn định, ưu tiên `hubUserId` hoặc subject do Hub cấp; không dùng email làm khóa liên kết chính vì email có thể đổi.
- Phát hành kết quả xác thực/claims theo contract đã được TM-Hub hỗ trợ.
- Tài khoản khách hàng hoặc nhà cung cấp chỉ được tạo trên Hub khi người đó cần đăng nhập portal.

### 4.2. TM-Admin chịu trách nhiệm

- Hồ sơ khách hàng, nhà cung cấp, nhân viên; dữ liệu liên hệ và nghiệp vụ phù hợp với chính sách nội bộ.
- Sản phẩm, giá, biến thể, đơn hàng, đơn mua hàng, tồn kho, kho, giao vận, báo giá, thanh toán/đối soát, CMS, Company và SystemConfig.
- Liên kết tới TM-Hub bằng `hubUserId` khi hồ sơ nghiệp vụ cần đăng nhập hoặc cần audit theo danh tính.
- Quyền truy cập chức năng TM-Admin theo contract claims/role được chốt với Hub. Không tạo luồng password local song song.

### 4.3. Không nhân đôi dữ liệu ngang hàng

Không đồng bộ bản sao username/password/email/role vào TM-Admin để dùng làm một identity store thứ hai. Hồ sơ nghiệp vụ có thể chứa `hubUserId`, mã nhân viên hoặc mã khách hàng và các thuộc tính vận hành riêng. Nếu cần cache tên hiển thị hoặc trạng thái Hub, phải quy định rõ nguồn gốc, thời hạn và cách cập nhật; cache không được trở thành nguồn xác thực.

## 5. Các giai đoạn thực hiện

## Giai đoạn 0 — Xác nhận hiện trạng và baseline

### Việc cần kiểm tra

- Git status, branch/commit, thay đổi chưa commit của cả hai repo; không thay đổi những file này.
- Manifest, lockfile, Node/pnpm version, Next.js/Nuxt versions, scripts, cấu hình build và deploy.
- `AGENTS.md`, docs architecture, feature parity, API inventory, data model inventory, auth/RBAC, environment/deployment, migration scripts.
- Cấu trúc route/page/API, model/service, validation, test và client/server boundaries.
- Database đang được app mới cấu hình để kết nối: chỉ ghi tên database, collection, index, count an toàn, field names/types. Che toàn bộ values nhạy cảm.
- Biến môi trường bắt buộc theo tên và trạng thái đã cấu hình/chưa cấu hình; không in giá trị.

### Đầu ra bắt buộc

- Báo cáo baseline code và dữ liệu.
- Bảng chức năng legacy → chức năng mới → trạng thái (`đã có`, `một phần`, `chưa có`, `không còn cần`).
- Danh sách rủi ro P0/P1/P2 và kế hoạch file dự kiến chỉnh.
- Danh sách câu hỏi/contract còn thiếu với TM-Hub.

### Tiêu chí hoàn thành

- Mọi kết luận quan trọng có đường dẫn file và bằng chứng cụ thể.
- Không có thay đổi file, database hoặc deployment.
- Không có secret hoặc dữ liệu cá nhân trong output.

## Giai đoạn 1 — Chốt contract đăng nhập TM-Hub

### Kiểm tra

- Đọc integration code hiện tại ở `server/auth/tmHub.ts`, callback, login, me, refresh, logout, guard, client AuthProvider và `lib/apiClient.ts`.
- Xác nhận Hub hỗ trợ authorization code/state, PKCE nếu có, callback URL, audience/app ID, claims, role/permission, logout, expiry, refresh, error handling và môi trường local/staging/production.
- Xác nhận cách Hub biểu diễn danh tính ổn định, trạng thái tài khoản, nhóm/role và trường hợp user không có quyền TM-Admin.

### Thay đổi mong muốn

- Chỉ giữ TM-Hub làm phương thức xác thực người dùng.
- Loại bỏ password login local, admin passcode như phương thức đăng nhập thường xuyên, local account setup, local password reset và tự đăng ký tài khoản local nếu chúng còn trong UX/API.
- Tạo hoặc cập nhật một luồng bootstrap admin an toàn, giới hạn trong cấu hình lần đầu và khóa sau khi hoàn tất; không tạo tài khoản local thay thế Hub.
- Kiểm tra `state`/nonce chống CSRF, xác thực callback origin, expiry, audience, issuer, chữ ký hoặc exchange code theo contract Hub chính thức.
- Không trả Hub access/refresh token, app secret hoặc claim nội bộ về client nếu không cần thiết.
- Dùng session cookie an toàn hoặc mô hình session server-side đã thống nhất; không lưu token nhạy cảm vào localStorage/sessionStorage.
- Xử lý account bị khóa, Hub không khả dụng, callback lỗi, đổi role, logout và hết hạn phiên với thông báo rõ ràng.

### Tiêu chí nghiệm thu

- Không tồn tại đường đăng nhập bằng mật khẩu local trong ứng dụng vận hành.
- Tài khoản Hub hợp lệ được cấp quyền đúng; tài khoản không có quyền bị từ chối.
- Token/cookie không lộ trong log hoặc URL; callback state được xác thực.
- Kiểm thử auth dùng mock/staging Hub, không kết nối production Hub.

## Giai đoạn 2 — Thiết kế RBAC và phiên làm việc

### Kiểm tra

- So sánh role legacy (`roles`, `allowedRoutes`, `roleId`, `isRoot`) với role/permission mới.
- Kiểm tra API guard cho mọi route có GET/POST/PATCH/DELETE và các public/service/portal routes.
- Kiểm tra session revocation trong môi trường nhiều instance/serverless và luồng account disable/role change.

### Thay đổi mong muốn

- Chốt nguồn permission: claims từ Hub, role mapping do TM-Admin quản lý, hoặc kết hợp có quy tắc ưu tiên rõ. Không để UI Role và policy hardcode đưa ra hai kết quả khác nhau.
- Nếu permission TM-Admin là nghiệp vụ riêng, map Hub subject/group sang permission nội bộ; ghi lại audit khi mapping đổi.
- Loại bỏ role/account local chỉ dùng để đăng nhập. Giữ Role quản lý quyền nghiệp vụ nếu thực sự cần, nhưng gắn mapping Hub minh bạch.
- Dùng trạng thái phiên dùng chung/persistent hoặc phương án tương đương; kiểm tra account/role hiện hành hoặc xác định thời hạn cache/revalidation.
- Áp dụng quyền tối thiểu, chặn tự nâng quyền, bảo vệ role hệ thống, kiểm soát IDOR và scope tenant ở server.

### Tiêu chí nghiệm thu

- Có ma trận role × module × action được duyệt.
- Mỗi API nhạy cảm có kiểm thử cho allowed/denied/unauthenticated.
- Đổi role/disable user có thời điểm hiệu lực và cách thu hồi phiên được kiểm chứng.
- Audit ghi actor Hub ổn định, action, resource, request ID; không ghi token/secret.

## Giai đoạn 3 — Contract tenant, Company và SystemConfig

### Kiểm tra

- Phân biệt `TM_TENANT_CODE` dùng chọn asset/build với Company/Brand data trong MongoDB.
- Đọc `server/tenant/branding.ts`, `lib/tenantBranding.server.ts`, `public/tenants`, các trang settings và public bootstrap.
- Đối chiếu schema mới với trường thực tế trong `companies`, `system_configs`, `system_datas` và các collection liên quan.
- Xác định database dùng chung nhiều tenant hay mỗi tenant một database; xác định tenant scope của mọi query.

### Thay đổi mong muốn

- Tenant code hợp lệ chọn `public/tenants/<code>`; nếu không tìm thấy hoặc code không hợp lệ thì fallback `default`.
- Tenant code không được quyết định tùy ý từ query/header do client cung cấp nếu có thể truy cập dữ liệu tenant khác.
- Company lưu thông tin pháp lý/doanh nghiệp; brand config lưu nhận diện/SEO/cách hiển thị; SystemConfig lưu cấu hình runtime. Không lưu cùng một thuộc tính ở nhiều nơi nếu chưa có quy tắc ưu tiên.
- Quy định field contract, locale fallback, currency/timezone, public/private fields và version schema.
- Tạo compatibility reader hoặc migration có kế hoạch cho dữ liệu legacy không có `key: "primary"`; không tự tạo record mới làm che khuất record cũ.

### Tiêu chí nghiệm thu

- Bootstrap TM-Site trả đúng Company/Brand/locale/menu/config cho tenant được cấu hình.
- Fallback `default` hoạt động và không làm lộ dữ liệu tenant khác.
- Settings API đọc đúng dữ liệu hiện hữu; update round-trip không làm mất trường ngoài schema.
- Trường private như tax/internal config không xuất hiện ở public DTO.

## Giai đoạn 4 — Data inventory, migration và rollback

### Kiểm tra theo miền

Đối chiếu collections legacy và mới, schema, indexes, counts, IDs, references, soft deletes, timestamps và trạng thái:

- Identity/profile: `users`, `accounts`, `staff`/staff profile.
- Catalog/inventory: `items`, `products`, `catalog_items`, item/catalog categories, variants/options, inventories, `crm_inventories`, stock transactions.
- Content: `contents`, `content`, `posts`, `static_pages`, content categories, media, menus/menu items.
- Commerce: customers, orders, quotations, purchase orders, suppliers, warehouses, shipments.
- Finance: payments, payment transactions, finance transactions, debts, counters.
- Configuration/provider: companies, system configs/data, provider configs, shipping carrier configs.
- Audit/session/notifications: history, audit logs, sessions, notifications.

### Quy trình bắt buộc

1. Tạo mapping source → target theo field; đánh dấu trường bỏ, chuyển đổi, tổng hợp và không xác định.
2. Xác định collection nào đang được production app ghi; không suy luận chỉ từ tên hoặc số lượng.
3. Tạo migration `dry-run` chỉ đọc, tạo báo cáo counts/duplicates/orphans/invalid enums.
4. Thiết lập staging DB đã anonymize và backup/restore thử nghiệm.
5. Thực hiện migration trên staging, kiểm tra tham chiếu và so sánh kết quả.
6. Có kế hoạch rollback/forward-fix, thời gian cutover, khoảng dừng ghi nếu cần và tiêu chí chấp nhận.
7. Chỉ chạy trên production sau khi người dùng duyệt kế hoạch, backup và thời điểm triển khai.

### Tiêu chí nghiệm thu

- Migration chạy lặp lại không tạo bản sao.
- Số bản ghi và liên kết quan trọng được so sánh; mọi chênh lệch có giải thích.
- Không xóa collection legacy trong lần chuyển đổi đầu.
- Có thể rollback ứng dụng và dữ liệu theo quy trình đã kiểm chứng.

## Giai đoạn 5 — Hoàn thiện data access và nghiệp vụ cốt lõi

Ưu tiên theo trình tự:

1. Company, SystemConfig, tenant/brand bootstrap.
2. CMS: trang, bài viết, danh mục, menu, media, SEO, đa ngôn ngữ.
3. Catalog: sản phẩm, biến thể/attributes, category, giá, trạng thái publish.
4. Customer, supplier và liên kết Hub khi có portal.
5. Orders, purchase orders, kho, stock ledger và idempotency.
6. Finance, payment/reconciliation, báo cáo.
7. Shipping: carrier config, rate, shipment, tracking/webhook.
8. Quotations, POS nâng cao, customer segments, HR/attendance/payroll nếu còn nằm trong phạm vi sản phẩm.

Với mỗi module, yêu cầu đủ: UI, API, validation, server authorization, tenant scope, persistence, audit, error/loading/empty state, pagination/filtering, import/export nếu legacy đang dùng, và kiểm thử phù hợp.

## Giai đoạn 6 — API, dữ liệu và hiệu năng

- Chuẩn hóa response/error format, pagination, sort/filter allowlist, request ID, `Cache-Control` và OpenAPI contract.
- Dùng Zod hoặc validation tập trung cho input API; giới hạn payload, query sizes, file types/sizes và các thao tác tốn tài nguyên.
- Kiểm tra transaction/atomicity cho order, stock, purchase receipt, payment và counters; tránh cập nhật một phần gây lệch ledger.
- Thêm idempotency cho thao tác có thể gửi lại; webhook cần xác minh chữ ký, chống replay và xử lý trùng.
- Thiết kế index theo query thật; kiểm tra index hiện có trước khi tạo index mới.
- Dùng lean/select projection/pagination hợp lý; không tải toàn collection khi UI chỉ cần một trang.
- Không trả internal costs, secrets, password hashes, provider credentials hoặc thông tin cá nhân không cần thiết.
- Rà soát HTML/rich text sanitization, URL validation, upload path, CSV/Excel import/export và formula injection.

## Giai đoạn 7 — UI, accessibility và vận hành

- Tuân thủ `AGENTS.md`, UI architecture guide và các component hiện hữu; kiểm tra `GridList`, responsive overlays, mobile actions, input/select và validation.
- Hỗ trợ loading, empty, disconnected, permission denied, error retry và optimistic update có rollback.
- Kiểm tra keyboard navigation, focus management, screen reader labels, contrast và responsive trên mobile/tablet.
- Không đưa implementation detail, stack trace hoặc Mongo error raw ra giao diện.
- Tách log kỹ thuật khỏi audit nghiệp vụ; thêm correlation/request ID và không log secrets/PII.
- Xác định health/readiness, monitoring, backup, restore, alerting, deployment secrets và rollback.

## Giai đoạn 8 — Kiểm thử và phát hành

### Kiểm tra trước merge

- `pnpm exec tsc --noEmit`
- `pnpm run lint`
- `pnpm run check:boundary`
- Unit tests cho validation, mapping và business rules.
- API tests với database test riêng và Hub mock/staging.
- Integration tests cho login, RBAC, Company/Config, tenant isolation, CMS/catalog, order/inventory và public API.
- Build trên môi trường CI/staging; kiểm tra cấu hình deploy thực tế.
- Không chạy test ghi dữ liệu vào production hoặc database lấy từ `.env.local`.

### Tiêu chí phát hành

- Tất cả kiểm tra bắt buộc đạt; lỗi còn lại được ghi nhận và chấp thuận rõ.
- Migration/rollback đã thử ở staging.
- Hub callback và permission mapping được kiểm chứng với tenant/app đúng.
- Có checklist cutover, giám sát sau release và người chịu trách nhiệm rollback.

## 6. Danh sách chức năng cần đối chiếu parity

AI Studio hãy tạo ma trận chi tiết từ code thực tế, không dựa riêng trên README:

- Authentication, SSO, session, user profile và RBAC.
- Company, brand, tenant, locales, currency, system config và provider configuration.
- Products, options/variants, categories, attributes, import/export và pricing.
- Customers, segments, orders, POS, quotations và portal.
- Suppliers, purchase orders, warehouses, inventory, stock history/transfers.
- Payments, finance transactions, debts, reports, reconciliation.
- Shipping carrier, rates, shipments, tracking, webhook.
- CMS pages/posts/categories/menus/redirects/media/SEO.
- Staff, attendance, salary, payroll.
- Notifications, push, mail, audit/history, maintenance and system data.

Mỗi mục phải có các cột: legacy route/UI/model/service; new route/UI/model/service; trạng thái parity; khác biệt dữ liệu; mức ưu tiên; phụ thuộc; kiểm thử; quyết định `giữ/nâng cấp/bỏ/chuyển sang hệ thống khác`.

## 7. Định dạng báo cáo AI Studio cần trả về

Sau mỗi giai đoạn, báo cáo bằng tiếng Việt, ngắn gọn nhưng có bằng chứng:

1. Việc đã kiểm tra và phát hiện.
2. File đã thay đổi và lý do.
3. Quyết định kiến trúc/mapping đã dùng.
4. Kết quả lệnh kiểm tra/test; nêu rõ lệnh nào chưa chạy và vì sao.
5. Rủi ro còn lại, dữ liệu cần xác nhận và bước tiếp theo.
6. Nếu cần ghi database, migration, deploy hoặc thao tác production: dừng sau khi chuẩn bị kế hoạch reviewable; không thực hiện trước khi có phê duyệt rõ ràng.

## 8. Prompt khởi động dành cho Google AI Studio

```text
Hãy đọc toàn bộ file kế hoạch này trước. Repository đích là D:\Applications\tm-admin, repository tham chiếu là D:\Applications\nuxt4-cms.

Làm theo từng giai đoạn theo đúng thứ tự. Bắt đầu ở Giai đoạn 0: chỉ kiểm tra và lập báo cáo, chưa sửa code, chưa ghi database, chưa chạy migration, chưa deploy. Đọc AGENTS.md và git status của cả hai repo; giữ nguyên tất cả thay đổi local/untracked có sẵn. Không đọc hoặc in giá trị secret từ bất kỳ file env nào. Nếu kiểm tra MongoDB, chỉ dùng quyền đọc và chỉ báo tên collection/index/count/field shape đã redacted.

Xác thực người dùng phải dùng TM-Hub duy nhất. Không tạo hoặc giữ password login local trong TM-Admin. Dữ liệu nghiệp vụ như khách hàng, nhà cung cấp, nhân sự, sản phẩm, đơn hàng, kho, nội dung và tài chính tiếp tục thuộc MongoDB/TM-Admin; lưu hubUserId làm liên kết khi cần, không nhân đôi credentials.

Sau Giai đoạn 0, trả về baseline, ma trận parity, rủi ro theo mức độ và danh sách file dự kiến chỉnh. Chỉ sau khi có duyệt cho giai đoạn triển khai mới bắt đầu sửa code. Không thực hiện ghi/migrate dữ liệu thật, không xóa collection, không deploy nếu chưa được duyệt riêng. Mỗi thay đổi phải có kiểm thử phù hợp trên test/staging riêng, không dùng database production.
```

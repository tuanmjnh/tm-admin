# TM Admin --- Phase 0 Audit & Architecture Baseline

> **Tài liệu giao việc cho AI coding agent**\
> Repository: `https://github.com/tuanmjnh/tm-admin`\
> Legacy reference: `https://github.com/tuanmjnh/nuxt4-cms`\
> Trạng thái: **PHASE 0 --- READ-ONLY AUDIT, DOCUMENTATION & DECISION
> BASELINE**\
> Nguyên tắc: Không tự ý refactor hoặc thay đổi hành vi ứng dụng trong
> Phase 0.

------------------------------------------------------------------------

## 1. Mục tiêu

Thực hiện một đợt kiểm tra toàn diện repository `tm-admin`, đối chiếu
với tài liệu và nghiệp vụ của `nuxt4-cms`, sau đó tạo bộ tài liệu chuẩn
để các AI agent có thể triển khai các phase tiếp theo mà không hiểu sai
kiến trúc, không làm mất chức năng và không tạo thêm nợ kỹ thuật.

Phase 0 phải trả lời được:

1.  `tm-admin` hiện thực sự có những module, màn hình, API, model,
    workflow và tính năng nào?
2.  Những tính năng nào đã hoàn thiện, đang làm dở, chỉ có UI, chỉ có
    API, hoặc chưa tồn tại?
3.  Tính năng từ `nuxt4-cms` nào cần giữ, chuyển đổi, thay thế hoặc loại
    bỏ?
4.  Kiến trúc Next.js hiện tại có nhất quán và đủ an toàn để phát triển
    tiếp không?
5.  App có thể chạy độc lập, không phụ thuộc `tm-hub`, hay không?
6.  Khi tích hợp TM Hub, ranh giới trách nhiệm giữa app và Hub phải như
    thế nào?
7.  Những vấn đề nào cần xử lý trước khi triển khai module nghiệp vụ?
8.  Roadmap tiếp theo phải chia thành những phase/task có tiêu chí
    nghiệm thu rõ ràng nào?

**Kết quả cuối cùng:** một bộ tài liệu hiện trạng, ma trận parity, audit
bảo mật, quyết định kiến trúc và roadmap có thể giao trực tiếp cho AI
agent thực hiện.

------------------------------------------------------------------------

## 2. Bối cảnh kiến trúc và các quyết định nền tảng

### 2.1. Vai trò các repository

-   `tm-admin`: ứng dụng quản trị hiện tại, cần được audit và hoàn thiện
    trên kiến trúc đang có.
-   `nuxt4-cms`: nguồn tham chiếu legacy về nghiệp vụ, tính năng, API,
    dữ liệu và quy trình. Đây không phải codebase để sao chép nguyên
    trạng.
-   `tm-hub`: Control Plane tùy chọn, cung cấp các năng lực tập trung
    như IAM/SSO, RBAC/capabilities, remote config, media, notification,
    audit hoặc AI relay theo phạm vi đã được xác định.
-   `tm-hub-client`: SDK kết nối app với TM Hub.
-   `tm-platform`: các package dùng lại được giữa nhiều ứng dụng. App có
    thể dùng một phần package hoặc không dùng TM Hub.

### 2.2. Nguyên tắc Standalone-first, Hub-optional

`tm-admin` phải hoạt động độc lập khi không cấu hình TM Hub:

-   Có thể khởi động, đăng nhập, phân quyền và vận hành module nghiệp vụ
    bằng cơ chế local.
-   Dùng MongoDB/Mongoose theo cấu hình của chính app.
-   Không được yêu cầu Hub để khởi tạo database, tạo session local hoặc
    truy cập các chức năng cốt lõi.
-   Khi có cấu hình Hub, app có thể bật adapter tích hợp cho những tính
    năng đã được thiết kế rõ.
-   Hub mất kết nối không được làm hỏng khả năng đăng nhập local hoặc
    khiến các nghiệp vụ độc lập không thể hoạt động.
-   Không được âm thầm chuyển từ local auth sang Hub auth hoặc ngược lại
    khi xảy ra lỗi.

Tách biệt rõ ba khái niệm:

1.  **Authentication:** xác minh danh tính và tạo session.
2.  **Authorization:** kiểm tra quyền trên resource/action.
3.  **Identity/Control Plane integration:** đồng bộ hoặc xác thực qua
    Hub khi app chủ động bật chế độ tích hợp.

Không đồng nhất tài khoản local, Hub identity, app membership và role.
Phải mô tả rõ mapping, ownership, lifecycle và trường hợp xung đột.

### 2.3. Không ép buộc framework UI

-   `tm-admin` hiện là ứng dụng React/Next.js; mọi UI runtime phải phù
    hợp React.
-   Package `@tuanmjnh/tm-ui` hiện là hệ Vue/Nuxt, không được import
    trực tiếp vào React app.
-   Có thể chia sẻ design tokens, naming, UX contract và tài liệu thiết
    kế.
-   Nếu cần component package dùng chung cho React, đề xuất package
    React riêng (ví dụ `tm-ui-react`) trong một quyết định kiến trúc độc
    lập.
-   Không chuyển framework chỉ để dùng một package UI.

### 2.4. Database và môi trường

-   Kiểm tra cấu hình database hiện tại và cách app chọn database.
-   Môi trường test/dev có thể dùng database `sen-tuan` theo quyết định
    phát triển đã thống nhất, nhưng tuyệt đối không suy đoán hoặc tự ý
    đổi URI/database.
-   Không chạy migration, seed, cleanup hoặc thao tác ghi lên database
    thật trong Phase 0.
-   Không in secrets, connection strings, dữ liệu cá nhân hoặc bản ghi
    khách hàng vào tài liệu.

### 2.5. Không đưa `@tm/flow-server` trở lại

Không thêm hoặc đề xuất `@tm/flow-server` như dependency bắt buộc. Nếu
phát hiện tài liệu/code cũ nhắc tới package này, đánh dấu là legacy hoặc
obsolete và ghi rõ cách xử lý.

------------------------------------------------------------------------

## 3. Phạm vi Phase 0

### Được phép

-   Đọc toàn bộ source, config, scripts, docs và git history cần thiết.
-   Chạy các lệnh read-only như `git status`, `git log`, `find`, `rg`,
    kiểm tra dependency và static analysis.
-   Chạy typecheck/lint/build nếu các lệnh đó không ghi dữ liệu nghiệp
    vụ, không chạy migration/seed và không cần quyền production.
-   Viết hoặc cập nhật tài liệu trong thư mục docs được chỉ định.
-   Tạo sơ đồ Mermaid, bảng inventory và checklist.
-   Ghi nhận lệnh kiểm thử không thể chạy và lý do.

### Không được phép

-   Không refactor code.
-   Không đổi schema, collection, index hoặc dữ liệu.
-   Không chạy migration, seed, reset, cleanup, import/export database.
-   Không thay đổi auth/session/permission implementation.
-   Không đổi dependencies hoặc package manager lockfile.
-   Không sửa API contract hoặc endpoint.
-   Không xóa file, module, route, component hoặc legacy docs.
-   Không thay đổi deployment/environment/secret.
-   Không tuyên bố một tính năng hoàn thiện chỉ vì có page hoặc
    endpoint.
-   Không đánh dấu test pass nếu chưa chạy và chưa ghi lại bằng chứng.

Nếu phát hiện lỗ hổng nghiêm trọng, ghi nhận mức độ, vị trí, tác động và
hướng khắc phục; không tự sửa trong Phase 0.

------------------------------------------------------------------------

## 4. Quy tắc làm việc bắt buộc cho AI agent

1.  Đọc `AGENTS.md`, `README.md`, `package.json`, các tài liệu kiến trúc
    và hướng dẫn đóng góp trước.
2.  Xác nhận branch, commit hiện tại và trạng thái working tree. Không
    ghi đè thay đổi đang có của người dùng.
3.  Tạo inventory từ source thực tế; không dùng số liệu cũ trong docs
    làm sự thật mặc định.
4.  Mọi nhận định quan trọng phải có bằng chứng: đường dẫn file,
    symbol/function, route hoặc command output.
5.  Phân biệt rõ:
    -   `Verified`: đã xác minh trực tiếp.
    -   `Partially verified`: mới xác minh một phần.
    -   `Inferred`: suy luận từ cấu trúc/code.
    -   `Unknown`: chưa đủ dữ liệu.
    -   `Not tested`: chưa chạy được kiểm thử.
6.  Không dùng từ "complete", "production-ready", "secure" nếu không có
    tiêu chí và bằng chứng.
7.  Khi tài liệu mâu thuẫn với code, ghi cả hai phía và xác định code
    hiện tại là hiện trạng triển khai; không tự chọn một phía để che mâu
    thuẫn.
8.  Khi hai nguồn code mâu thuẫn, xác định entrypoint/runtime đang được
    sử dụng và ghi rõ độ tin cậy.
9.  Không copy nguyên tài liệu Nuxt/Vue/Nitro vào hướng dẫn Next/React.
10. Không đưa secrets hoặc dữ liệu thật vào Markdown, log, screenshot
    hay test report.
11. Không thực hiện thay đổi ngoài Phase 0 dù có thể thấy cách sửa đơn
    giản.
12. Mỗi kết luận phải dẫn đến một trong các trạng thái: giữ nguyên, cần
    xác minh, cần quyết định owner, hoặc đề xuất xử lý ở phase sau.

------------------------------------------------------------------------

## 5. Công việc audit chi tiết

### Workstream A --- Repository & runtime baseline

Kiểm tra:

-   Framework, runtime, package manager, Node version và scripts.
-   Next.js/React/Tailwind/UI library versions.
-   App Router hay Pages Router; route groups, layouts, middleware.
-   Server/client boundaries, server actions, API handlers.
-   Build config, TypeScript config, ESLint config, aliases.
-   Environment variables và cách validate.
-   Deployment target, runtime assumptions, cron/background jobs nếu có.
-   Git branch, latest commit, dirty files.
-   Dependency trùng lặp, package không dùng, version mismatch.

Đặc biệt xác minh discrepancy đã từng ghi nhận: README mô tả Next.js 15
trong khi `eslint-config-next` ở package manifest có thể thuộc major 16.
Không kết luận chỉ từ một dependency; kiểm tra `next`, React, eslint
config và lockfile thực tế.

**Đầu ra:** bảng runtime/dependency baseline, các mismatch, lệnh đã chạy
và kết quả.

### Workstream B --- Feature & module inventory

Tạo danh sách đầy đủ theo module, không chỉ theo thư mục. Các nhóm đã
thấy trong repository cần được xác minh lại gồm:

-   CMS/content.
-   Catalog/product.
-   Commerce/orders.
-   Inventory/stock.
-   Purchasing/suppliers.
-   Finance/payments/receivables/reports.
-   HR/attendance/payroll.
-   Shipping/fulfillment.
-   Notifications.
-   Providers/integrations.
-   System/settings/users/roles.
-   Portals hoặc các khu vực dành cho người dùng bên ngoài.

Với mỗi module, thống kê:

-   Route/page.
-   UI components.
-   API route/handler.
-   Model/schema/collection.
-   Service/repository.
-   Validation/schema.
-   Permission/policy.
-   Test.
-   Docs.
-   Workflow liên module.

Không suy ra module đã hoàn thiện từ việc có thư mục hoặc menu.

Dùng các trạng thái:

  -----------------------------------------------------------------------
  Trạng thái                          Ý nghĩa
  ----------------------------------- -----------------------------------
  `Complete-verified`                 Luồng chính và các trường hợp lỗi
                                      quan trọng đã được kiểm chứng

  `Implemented-partial`               Có triển khai nhưng còn thiếu phần
                                      hoặc edge cases

  `UI-only`                           Có giao diện nhưng chưa có backend
                                      hoàn chỉnh

  `API-only`                          Có API nhưng chưa có UI/flow đầy đủ

  `Scaffold`                          Mới có khung hoặc placeholder

  `Legacy`                            Code cũ, không còn là hướng triển
                                      khai hiện tại

  `Missing`                           Chưa tìm thấy

  `Unknown`                           Chưa đủ bằng chứng
  -----------------------------------------------------------------------

**Đầu ra:** module inventory và feature completion matrix.

### Workstream C --- Legacy feature parity (`nuxt4-cms`)

Dùng `nuxt4-cms` như nguồn yêu cầu nghiệp vụ, không phải bản thiết kế
code cho Next.js.

Đối chiếu:

-   Pages/screens và menu.
-   API endpoints và method.
-   Database models/fields/relationships.
-   Auth, roles, permissions và menu visibility.
-   Business rules, validation, status transitions.
-   Upload/media/storage.
-   Search/filter/sort/pagination.
-   Import/export.
-   Notifications.
-   Reports/dashboard.
-   Background jobs/automation.
-   Integrations và provider management.
-   User-facing portals.

Mỗi tính năng phải có mapping:

  ------------------------------------------------------------------------------
  Legacy       Legacy      TM Admin     Status      Gap         Recommendation
  capability   evidence    equivalent                           
  ------------ ----------- ------------ ----------- ----------- ----------------

  ------------------------------------------------------------------------------

Không yêu cầu giữ lại mọi thứ. Phân loại:

-   `Keep`: nghiệp vụ vẫn cần, cần có trong TM Admin.
-   `Rebuild`: giữ nghiệp vụ nhưng triển khai lại theo Next/React.
-   `Replace`: đã có cách mới tốt hơn.
-   `Retire`: không còn cần, cần owner xác nhận.
-   `Defer`: để phase sau.
-   `Needs-owner-decision`: chưa đủ căn cứ.

Kiểm tra kỹ các số liệu legacy từng được ghi trong tài liệu (ví dụ API
handlers, models, pages, components, stores). Chỉ đưa vào báo cáo như số
liệu lịch sử nếu không thể tái xác minh. Không dùng số đếm cũ làm tiêu
chí parity.

**Đầu ra:** `LEGACY_FEATURE_PARITY.md`.

### Workstream D --- API inventory & contract

Tạo inventory API thực tế:

-   HTTP method + route.
-   Module/owner.
-   Authentication requirement.
-   Authorization permission.
-   Input schema.
-   Output shape.
-   Error contract/status codes.
-   Side effects.
-   Idempotency behavior.
-   Pagination/filter/sort.
-   Rate limiting hoặc abuse protection.
-   Audit logging.
-   Tests.

Phát hiện:

-   Endpoint trùng hoặc chồng trách nhiệm.
-   Route không còn được gọi.
-   API inventory docs không khớp source.
-   Endpoint không validate input.
-   Endpoint thiếu authorization.
-   API trả lỗi không nhất quán.
-   API có side effect nhưng thiếu idempotency.
-   Test đang gọi endpoint không còn tồn tại.

Không gọi endpoint ghi dữ liệu để "thử" trên môi trường thật. Chỉ dùng
test environment an toàn và chỉ khi đã xác nhận không ảnh hưởng dữ liệu.

**Đầu ra:** API inventory, contract gaps và security findings.

### Workstream E --- Database & data model audit

Đếm và lập inventory model từ source thực tế, bao gồm cả model được đăng
ký động hoặc import gián tiếp nếu có.

Với mỗi model:

-   File và model name.
-   Collection name.
-   Fields/types/defaults.
-   Required/unique/index.
-   References/embedded documents.
-   Timestamps/soft delete.
-   Tenant/app scope nếu có.
-   Validation.
-   Data ownership/module owner.
-   API/service consumers.
-   Migration/backfill assumptions.

Kiểm tra:

-   Model trùng tên hoặc trùng collection.
-   Index thiếu hoặc không phù hợp.
-   Quan hệ tham chiếu không nhất quán.
-   Dữ liệu có thể bị orphan.
-   Soft delete và hard delete semantics.
-   Multi-tenant/app scope nếu thực sự có.
-   Transaction/session usage.
-   Các thao tác cần atomicity.
-   Race condition có thể xảy ra.
-   Schema docs lệch source.

Không dump dữ liệu. Không ghi giá trị thật của khách hàng/user vào tài
liệu.

**Đầu ra:** `DATABASE_AUDIT.md`, model/collection matrix và danh sách
rủi ro.

### Workstream F --- Authentication, session, authorization & security

Audit riêng từng lớp:

#### Authentication/session

-   Session creation, verification, expiration, refresh.
-   Cookie flags: HttpOnly, Secure, SameSite, Path, Domain.
-   CSRF strategy.
-   Session revocation/logout.
-   Multi-instance behavior.
-   Key management and rotation.
-   Brute-force/rate limit.
-   Password hashing and reset flow.
-   Error handling and logging.

#### Authorization

-   Role/permission model.
-   Resource/action checks.
-   Server-side enforcement ở mọi API/server action.
-   UI hiding có bị nhầm là security boundary không.
-   Default-deny behavior.
-   Permission cache invalidation.
-   Local roles so với Hub roles/capabilities.
-   Menu permission so với API permission.

#### Provider secrets

-   Encryption/decryption implementation.
-   Key source and fallback.
-   Key versioning/rotation.
-   Secret masking in responses/logs.
-   Access control.
-   Persistence and multi-instance consistency.

#### Các điểm phải xác minh đặc biệt từ lần audit trước

-   `server/auth/session.ts`: đã có dấu hiệu fallback signing key từ
    `MONGODB_URI` hoặc random in-memory key. Xác minh lại đường đi thực
    tế, môi trường nào kích hoạt và ảnh hưởng restart/multi-instance.
-   `server/providers/runtime.ts`: đã có dấu hiệu fallback encryption
    key từ `ADMIN_PASSCODE`, `TM_ADMIN_SERVICE_KEY`, `MONGODB_URI` hoặc
    random memory key. Xác minh lại và đánh giá nguy cơ mất khả năng
    decrypt dữ liệu đã lưu.
-   `server/auth/guard.ts`: rà soát logic revocation và mọi nhánh lỗi
    database. Đảm bảo lỗi kiểm tra revocation không vô tình cho phép
    session bị thu hồi tiếp tục được chấp nhận.
-   `.env.example`: so sánh mô tả optional/recommended với yêu cầu thực
    tế của production.

Không được khẳng định có lỗ hổng nếu chưa chứng minh được đường thực
thi. Ghi severity, exploit precondition, impact, evidence và
remediation.

**Severity:**

-   `Critical`: có thể dẫn tới takeover, bypass auth, lộ secrets hoặc
    mất dữ liệu diện rộng.
-   `High`: bypass permission, session compromise, secret exposure hoặc
    integrity issue đáng kể.
-   `Medium`: thiếu kiểm soát có điều kiện, rủi ro vận hành hoặc dữ liệu
    giới hạn.
-   `Low`: hardening, observability hoặc maintainability.
-   `Info`: cải tiến/ghi chú.

**Đầu ra:** `API_SECURITY_AUDIT.md` và security remediation backlog.

### Workstream G --- Architecture & domain boundaries

Đánh giá cấu trúc hiện tại theo module ownership.

Định hướng để đánh giá, không phải yêu cầu refactor ngay:

``` text
src/
  app/
  components/
  server/
    core/
      database/
      auth/
      rbac/
      security/
      validation/
      audit/
      events/
    modules/
      content/
      catalog/
      commerce/
      inventory/
      purchasing/
      finance/
      hr/
      shipping/
      notifications/
      providers/
      system/
    integrations/
      tm-hub/
      storage/
      ai/
```

Có thể giữ cấu trúc hiện tại nếu có lý do tốt. Không di chuyển hàng loạt
chỉ để giống sơ đồ trên.

Với mỗi module, xác định:

-   Owner của model/data.
-   Service API công khai.
-   Những module được phép gọi.
-   Không cho phép module truy cập trực tiếp model nội bộ của module
    khác nếu có thể dùng service contract.
-   Event phát ra và event được tiêu thụ.
-   Transaction boundary.
-   Audit requirements.
-   Permission namespace.

Kiểm tra dependency cycles và business logic nằm sai tầng
(UI/API/model).

**Đầu ra:** architecture map, dependency map, domain boundary proposal.

### Workstream H --- Cross-module workflows

Phân tích các workflow thực tế, đặc biệt:

#### Order-to-fulfillment

1.  Tạo đơn.
2.  Validate sản phẩm/giá/khách hàng.
3.  Reserve hoặc trừ tồn kho theo policy.
4.  Ghi stock movement.
5.  Thanh toán/công nợ.
6.  Tạo shipment/fulfillment.
7.  Cập nhật trạng thái đơn.
8.  Gửi notification.
9.  Ghi audit trail.

Phải xác định rõ thứ tự, transaction boundary, retry, idempotency và
cách phục hồi nếu một bước thất bại. Không mặc định tất cả bước phải nằm
trong một transaction MongoDB.

#### Purchasing-to-stock

-   Purchase order.
-   Supplier.
-   Receiving.
-   Stock movement.
-   Cost update.
-   Payables/finance.
-   Audit.

#### HR attendance-to-payroll

-   Attendance source.
-   Approval/correction.
-   Payroll calculation inputs.
-   Locking/period close.
-   Audit and permission.

Với từng workflow, lập bảng:

  -------------------------------------------------------------------------------------
  Step       Module     Input      State      Failure    Retry/idempotency   Audit
             owner                 change     mode                           
  ---------- ---------- ---------- ---------- ---------- ------------------- ----------

  -------------------------------------------------------------------------------------

Nếu workflow chưa có trong source, đánh dấu là đề xuất tương lai, không
được mô tả như hiện trạng.

**Đầu ra:** workflow map và danh sách consistency risks.

### Workstream I --- TM Platform & TM Hub integration

Kiểm tra integration hiện tại và các docs liên quan:

-   `@tuanmjnh/tm-hub-client`.
-   Các package `tm-platform` được dùng thực tế.
-   Cấu hình optional/required.
-   Server-only/client-safe imports.
-   Runtime compatibility với Next.js.
-   Error handling và timeout.
-   Retry/circuit breaker/cache.
-   Secret handling.
-   SSO identity mapping.
-   RBAC/capability mapping.
-   Remote config ownership.
-   Media/storage/notification/AI relay boundaries.

Yêu cầu:

-   Không import secret-bearing Hub client vào client bundle.
-   Không expose app secret/service key ra browser.
-   Không để Hub outage khóa app local.
-   Không tạo hai nguồn chân lý cho cùng một loại role/permission mà
    không có mapping rõ.
-   Không ép mọi app phải dùng Hub.
-   Ghi rõ capability nào local, capability nào optional Hub, capability
    nào chỉ hoạt động khi Hub connected.
-   Không đưa Vue package vào React runtime.

**Đầu ra:** `TM_PLATFORM_INTEGRATION_AUDIT.md` hoặc phần tương ứng trong
architecture decisions.

### Workstream J --- UI/UX & design system

Audit:

-   App shell, sidebar, topbar, breadcrumbs.
-   Module navigation và permission visibility.
-   Page layout consistency.
-   Table/list/filter/search/pagination.
-   Form validation and dirty state.
-   Modal/dialog/slideover.
-   Dropdown actions.
-   Toast/loading/empty/error states.
-   Responsive behavior.
-   Keyboard/accessibility.
-   Theme/tokens/typography/spacing.
-   i18n nếu có.
-   Reusable component boundaries.

Đặc biệt kiểm tra `UI_SHELL_ARCHITECTURE.md`: nếu tài liệu đang chứa đặc
thù TM Studio (MCP, Timeline Editor, Google avatar hoặc các khái niệm
không phổ quát), không được xem nó là chuẩn shell dùng chung cho TM
Admin.

Đề xuất tách tài liệu nếu phù hợp:

-   `APP_SHELL_ARCHITECTURE.md`: shell dùng chung, không gắn với một app
    cụ thể.
-   `TM_ADMIN_UI_SPEC.md`: đặc tả riêng TM Admin.
-   `MOBILE_INTERACTION_SPEC.md`: mobile navigation, sheet, responsive
    interaction.

Không cần redesign trong Phase 0. Chỉ audit và đề xuất.

### Workstream K --- Tests, quality gates & operational readiness

Kiểm tra:

-   Unit tests.
-   Integration tests.
-   API tests.
-   Component tests.
-   E2E tests.
-   Typecheck.
-   Lint.
-   Build.
-   Coverage (nếu có).
-   Test data/fixtures.
-   CI workflow.
-   Health/readiness endpoints.
-   Logging/observability.
-   Backup/restore documentation.
-   Deployment and rollback.

Xác minh `scripts/verify-core.mjs`: nếu script đang gọi endpoint đã bị
xóa hoặc không khớp API inventory, ghi rõ. Phân biệt: - Static
verification. - Unit tests. - Integration tests. - E2E tests cần
server. - Smoke tests cần môi trường đã cấu hình.

Không đánh dấu `pnpm test` pass chỉ vì script khởi chạy thành công; phải
kiểm tra assertions và exit code.

**Đầu ra:** quality baseline và production-readiness gap list.

------------------------------------------------------------------------

## 6. Bộ tài liệu bắt buộc phải tạo

Tạo trong `docs/audit/` (nếu repo đã có quy ước docs khác thì tuân theo
quy ước hiện tại và ghi lại vị trí):

### 6.1. `MASTER.md`

Tài liệu entrypoint cho mọi AI agent: - Mục tiêu và phạm vi TM Admin. -
Kiến trúc tổng quan. - Các nguyên tắc không được vi phạm. - Link tới các
tài liệu audit/architecture/roadmap. - Current phase và trạng thái. -
Những việc tuyệt đối không làm. - Cách bắt đầu một task mới.

### 6.2. `CURRENT_STATE_AUDIT.md`

-   Repo/runtime baseline.
-   Module inventory.
-   Page/API/model/component counts đã xác minh.
-   Test/build status.
-   Điểm mạnh, hạn chế và technical debt.
-   Evidence links tới source.

### 6.3. `LEGACY_FEATURE_PARITY.md`

-   Feature matrix giữa `nuxt4-cms` và `tm-admin`.
-   Keep/Rebuild/Replace/Retire/Defer/Owner decision.
-   Gap và acceptance criteria cấp cao.

### 6.4. `DATABASE_AUDIT.md`

-   Model/collection inventory.
-   Schema/index/relationship.
-   Ownership.
-   Data integrity risks.
-   Transaction/migration considerations.
-   Không chứa dữ liệu thật hoặc secrets.

### 6.5. `API_SECURITY_AUDIT.md`

-   API inventory summary.
-   Auth/session/RBAC findings.
-   Provider secret findings.
-   Input validation, rate limit, audit.
-   Severity và remediation backlog.
-   Evidence và test status.

### 6.6. `ARCHITECTURE_DECISIONS.md`

Ghi các quyết định theo ADR format: - Context. - Decision. -
Alternatives. - Consequences. - Status: Proposed / Accepted / Rejected /
Needs owner. - Owner questions.

Tối thiểu phải có ADR cho: 1. Standalone-first, Hub-optional. 2. Local
auth và Hub identity/SSO boundary. 3. Local RBAC và Hub capability
mapping. 4. React UI và Vue UI package separation. 5. Database
ownership/module boundaries. 6. Provider secret encryption/key rotation.
7. Cross-module events/transactions. 8. Legacy docs status and migration
approach.

Không tự đánh dấu `Accepted` với quyết định cần owner phê duyệt.

### 6.7. `UPGRADE_ROADMAP.md`

Chia phase và task: - Objective. - Dependencies. - Priority. - Scope. -
Files/modules likely affected. - Risks. - Acceptance criteria. - Test
requirements. - Rollback considerations. - Definition of Done.

Roadmap dự kiến:

  Phase   Mục tiêu
  ------- -------------------------------------------------------
  0       Audit, documentation, owner decisions
  1       Security & core foundation
  2       Shared UI/app shell & developer experience
  3       Business modules and workflow completion
  4       Optional TM Hub/TM Platform integration
  5       E2E, performance, deployment and production readiness

Có thể thay đổi thứ tự nếu audit chứng minh cần thiết. Security
Critical/High phải được xử lý trước khi mở rộng tính năng liên quan.

### 6.8. `AI_IMPLEMENTATION_RULES.md`

Hướng dẫn bắt buộc cho các agent triển khai sau Phase 0: - Đọc docs nào
trước. - Coding conventions. - Architecture boundaries. -
API/data/security rules. - Testing requirements. - Git/change
discipline. - Không làm việc ngoài task scope. - Không tự ý thay đổi ADR
accepted. - Báo cáo evidence và file changes. - Cách xử lý khi thiếu
thông tin hoặc docs mâu thuẫn.

### 6.9. `AUDIT_EXECUTION_LOG.md`

-   Ngày/commit/branch.
-   Agent/tool/runtime nếu biết.
-   Commands đã chạy.
-   Kết quả và exit code.
-   Files inspected.
-   Tests skipped và lý do.
-   Hạn chế của lần audit.
-   Các việc còn pending.

### 6.10. `OWNER_DECISIONS.md`

Danh sách câu hỏi cần owner quyết định, mỗi câu có: - ID. -
Context/evidence. - Options. - Recommendation. - Trade-offs. - Exact
decision required. - Status.

Không chôn câu hỏi quan trọng trong đoạn văn dài.

------------------------------------------------------------------------

## 7. Tiêu chí chất lượng tài liệu

-   Viết bằng tiếng Việt rõ ràng; tên code/API/package giữ nguyên tiếng
    Anh.
-   Markdown có heading, bảng, checklist và link nội bộ.
-   Mỗi kết luận kỹ thuật quan trọng có đường dẫn file và symbol/line
    nếu có thể.
-   Ghi ngày và commit SHA của audit.
-   Không ghi thông tin bí mật.
-   Không lặp cùng một nội dung ở nhiều file; dùng link tới tài liệu
    nguồn.
-   Số liệu phải có cách đếm và phạm vi.
-   Ghi rõ "đã xác minh" hay "chưa xác minh".
-   Mỗi finding phải có priority/severity và next action.
-   Không để roadmap chỉ là danh sách ý tưởng chung chung; phải đủ chi
    tiết để agent có thể tạo task và triển khai.

------------------------------------------------------------------------

## 8. Acceptance criteria --- Phase 0

Phase 0 chỉ được xem là hoàn thành khi:

-   [ ] Đã xác nhận repo, branch, commit và working tree.
-   [ ] Đã đọc các tài liệu chỉ dẫn gốc.
-   [ ] Đã lập inventory module/page/API/model ở mức có thể kiểm chứng.
-   [ ] Đã có ma trận feature parity với legacy.
-   [ ] Đã đối chiếu docs với source và ghi rõ mọi discrepancy lớn.
-   [ ] Đã audit auth/session/RBAC/provider secrets.
-   [ ] Đã audit database models/collections/indexes.
-   [ ] Đã xác định standalone-vs-Hub boundary.
-   [ ] Đã đánh giá React/Vue UI package compatibility.
-   [ ] Đã kiểm tra test/lint/typecheck/build hoặc ghi rõ lý do không
    chạy.
-   [ ] Đã có architecture decisions và các câu hỏi owner.
-   [ ] Đã có roadmap theo phase/task/acceptance criteria.
-   [ ] Đã có AI implementation rules.
-   [ ] Không có thay đổi runtime/source ngoài phạm vi docs được cho
    phép.
-   [ ] Không có secrets hoặc dữ liệu cá nhân trong output.
-   [ ] Có execution log đủ để người khác tái kiểm tra.

Nếu một tiêu chí chưa đạt, phải ghi `BLOCKED` hoặc `NOT VERIFIED`; không
được đánh dấu hoàn thành giả.

------------------------------------------------------------------------

## 9. Thứ tự thực hiện đề xuất

1.  **Baseline:** git status, branch, commit, repo instructions, package
    manifest, environment variable names.
2.  **Runtime map:** routes, pages, components, APIs, services, models.
3.  **Feature map:** phân loại module và completion status.
4.  **Legacy parity:** đối chiếu nghiệp vụ và data model.
5.  **Security/data:** session, RBAC, provider secrets, database
    integrity.
6.  **Architecture:** domain boundaries, workflows, Hub/Platform
    integration, UI system.
7.  **Quality:** test scripts, CI, build, deployment readiness.
8.  **Synthesis:** ADR, owner decisions, roadmap.
9.  **Review:** kiểm tra liên kết, số liệu, evidence, secrets,
    consistency giữa các docs.
10. **Final report:** tóm tắt findings, blocker, đề xuất phase tiếp
    theo.

Không viết roadmap chi tiết trước khi hoàn thành inventory; tránh lập kế
hoạch dựa trên giả định.

------------------------------------------------------------------------

## 10. Định dạng báo cáo cuối cùng của AI

Khi hoàn thành, phản hồi theo cấu trúc:

### A. Executive summary

-   Tổng quan trạng thái.
-   3--7 phát hiện quan trọng nhất.
-   Có thể bắt đầu Phase 1 chưa? Vì sao?

### B. Verified metrics

-   Modules/pages/APIs/models/tests.
-   Phạm vi và cách đếm.
-   Những số liệu không thể xác minh.

### C. Critical findings

  ID   Severity   Finding   Evidence   Impact   Recommended phase
  ---- ---------- --------- ---------- -------- -------------------

### D. Owner decisions

Liệt kê các quyết định đang chặn thiết kế hoặc triển khai.

### E. Files created/updated

Liệt kê đường dẫn tài liệu và nội dung chính.

### F. Commands/tests

Lệnh đã chạy, exit code và kết quả; nêu rõ những gì chưa chạy.

### G. Next action

Đề xuất đúng một bước triển khai tiếp theo có phạm vi rõ, không tự bắt
đầu nếu chưa được owner đồng ý.

------------------------------------------------------------------------

## 11. Chỉ thị bắt đầu

Bắt đầu bằng việc đọc hướng dẫn repository và kiểm tra trạng thái Git.
Sau đó thực hiện Phase 0 theo các workstream ở trên.

**Không sửa code trong lần chạy này.** Nếu phát hiện lỗi có thể sửa
nhanh, chỉ ghi vào backlog. Ưu tiên tính chính xác, khả năng truy vết và
tài liệu có thể dùng lâu dài hơn tốc độ tạo báo cáo.

Kết quả phải giúp một AI agent mới, chưa biết lịch sử dự án, có thể đọc
`MASTER.md`, hiểu đúng kiến trúc TM Admin, biết tài liệu nào là legacy,
biết những gì đã xác minh và triển khai Phase 1 mà không phải tự đoán.

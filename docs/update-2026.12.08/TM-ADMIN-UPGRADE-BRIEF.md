# TM-Admin — Upgrade Brief: Canonical Data Management & Shared Mongo Contracts

**Repository:** <https://github.com/tuanmjnh/tm-admin>  
**Vai trò:** Ứng dụng quản trị dữ liệu và nghiệp vụ TM.  
**Mục tiêu:** Tiếp tục là nơi người quản trị tạo/sửa/quản lý dữ liệu gốc, đồng thời tương thích với shared collection contracts từ `tm-platform` để `tm-site` có thể kết nối MongoDB độc lập và đọc cùng dữ liệu.

## 1. Kiến trúc đã thống nhất

- `tm-admin` là ứng dụng độc lập, tự kết nối MongoDB thông qua `@tuanmjnh/tm-mongo` và `mongoose`.
- `tm-site` cũng là ứng dụng độc lập, có connection, model, repository và API riêng.
- Hai app có thể cùng sử dụng một database/collections. Không yêu cầu Site gọi API HTTP của Admin để lấy mọi dữ liệu storefront.
- `tm-platform` cung cấp shared data contracts, types, validation, constants, domain helpers và shared infrastructure helpers.
- Admin giữ quyền quản trị chính đối với sản phẩm, danh mục, nội dung, menu, cấu hình và các quy trình nghiệp vụ được xác định trong ownership matrix.
- Mỗi app có Mongoose model runtime riêng. Shared package không cung cấp một model/connection singleton dùng chung giữa hai app.

### Ownership không đồng nghĩa với độc quyền kết nối

Admin là nơi người dùng quản trị dữ liệu gốc; điều này không có nghĩa Site không được kết nối MongoDB. Site được đọc trực tiếp những collection đã được phân quyền trong data ownership matrix. Quyền ghi phải xác định riêng theo collection và operation.

## 2. Baseline từ lần audit trước

Snapshot đã audit:

- Commit `a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22`.
- `docs/audit/OWNER_DECISIONS.md` có quyết định D5 cũ yêu cầu Site chỉ gọi Admin HTTP API và không truy cập Admin MongoDB. Quyết định này mâu thuẫn với kiến trúc mới và phải được thay thế bằng decision record mới, không để hai hướng dẫn tồn tại song song.
- `app/api/v1/public/bootstrap/route.ts` đã xuất menu header/footer/quick.
- Internal menu UI có group, items, localized labels/URLs, parentId, sort order, link type, active và new-tab behavior.
- Public bootstrap group filtering/position semantics có dấu hiệu cần kiểm tra lại.
- Contract docs từng lệch implementation về query params, max limit, rate limits và tên menu quick.
- CI ở snapshot thất bại trước test do `pnpm-lock.yaml` thiếu nhưng workflow dùng frozen lockfile.

Agent phải đọc source mới nhất, đối chiếu actual DB model/schema và xác minh lại từng finding trước khi sửa.

## 3. Việc cần đọc trước khi triển khai

- `docs/audit/OWNER_DECISIONS.md` và các decision records liên quan.
- `docs/api/TM_SITE_API_CONTRACT.md`.
- `server/models/**`, validators, serializers, repositories và migrations.
- `app/api/**` đặc biệt các route public/service.
- `components/admin/views/MenusView.tsx` và menu-related UI.
- Auth, RBAC, permission middleware và system config.
- `package.json`, lockfiles, workspace config và `.github/workflows/**`.
- Shared package docs/versions trong `tm-platform`.

Không in secrets hoặc raw customer data khi audit.

## 4. Cập nhật kiến trúc và tài liệu quyết định

Tạo decision record mới (hoặc cập nhật theo convention hiện tại) để thay thế D5 cũ. Nội dung bắt buộc:

1. `tm-admin` và `tm-site` được phép kết nối độc lập đến cùng MongoDB database.
2. Cả hai dùng `tm-mongo`/Mongoose theo connection lifecycle riêng.
3. `tm-platform` là nguồn canonical cho shared data contracts và shared pure libraries.
4. Mỗi app tự sở hữu Mongoose models, repositories, services và APIs.
5. Admin quản trị dữ liệu gốc và các quy trình thuộc phạm vi Admin.
6. Site được đọc trực tiếp các collection nằm trong read allowlist.
7. Ghi dữ liệu từ Site được cho phép theo operation allowlist riêng; order/stock/payment có invariant và concurrency controls.
8. Mọi app phải tương thích với collection contracts đã phát hành.
9. Mongo URI/credentials chỉ có ở server runtime; không được gửi xuống browser.

Xóa hoặc đánh dấu superseded mọi hướng dẫn cũ nói Site tuyệt đối không truy cập Mongo. Không sửa lịch sử quyết định theo cách làm mất dấu vết; phải ghi rõ decision cũ đã bị thay thế.

## 5. Shared data contracts integration

Khi `tm-platform` phát hành data-contract package:

- Dùng version phù hợp trong Admin.
- Import canonical Zod schemas/types/constants từ public package exports.
- Không copy/paste schema sang một bộ types riêng không có kiểm thử.
- Giữ Mongoose models local; không chuyển runtime models sang package.
- Tạo tests chứng minh document được Admin model tạo ra parse được shared schema.
- Kiểm tra defaults, nested fields, ObjectId representation, timestamps, soft-delete, locale, active/published state và enum compatibility.
- Tách persisted document contract khỏi public API DTO; public endpoints phải dùng DTO đã lọc field.

Nếu shared contract mâu thuẫn với dữ liệu hiện có, báo cáo mismatch và đề xuất migration/compatibility. Không tự ý sửa production data hoặc đổi collection.

## 6. Collection ownership và compatibility matrix

Tạo tài liệu `docs/architecture/DATA_OWNERSHIP_MATRIX.md` (hoặc vị trí tương đương hiện có) với mỗi collection:

| Thuộc tính | Nội dung bắt buộc |
|---|---|
| Collection | Tên chính xác trong MongoDB |
| Canonical contract | Package + schema/version |
| Admin role | Own / read / write / admin-only |
| Site role | Read / write limited / none |
| Sensitive fields | Internal/private/secret fields cần lọc |
| Indexes | Indexes đang tồn tại và query patterns |
| Lifecycle | Tạo/sửa/xóa/soft-delete/publish |
| Migration | Backward compatibility và migration cần thiết |

Không mặc định tất cả collection đều do cả hai app ghi. Ví dụ định hướng cần xác minh:

- Menu/config/catalog/content: Admin quản trị; Site đọc public-visible projection/fields.
- Orders: Admin quản trị/tracking; Site có thể tạo order qua operation được duyệt, nhưng không tự ý đổi trạng thái quản trị.
- Inventory/pricing: Admin quản trị; Site chỉ đọc để hiển thị và dùng dữ liệu fresh khi checkout.
- Site-specific cache/analytics/session: nếu cần, dùng collection riêng có namespace rõ ràng và owner là Site; không trộn vào collection Admin.

## 7. Menu management và public data

Admin là nơi quản lý menu. Kiểm tra và hoàn thiện:

- MenuGroup position/location tương thích với `header`, `footer`, `quick` hoặc các giá trị thực tế đã chốt.
- MenuItem group relation, parentId, sortOrder, active, linkType, localized label/href và openInNewTab.
- Group inactive không được public serialize hoặc phải tuân theo rule đã chốt.
- Item inactive không xuất hiện trong public tree.
- Parent-child tree có thứ tự ổn định; xử lý orphan/cycle an toàn.
- Không để default `location: header` trong document vô tình ghi đè group position nếu business rule xác định location theo group. Chọn một nguồn sự thật và migrate/serialize nhất quán.
- URL sanitization chống javascript/data unsafe scheme và xử lý internal/external links rõ ràng.
- Locale fallback phải thống nhất với shared contract.

Public bootstrap/menu endpoint phải xuất đủ metadata để Site render đúng; không chỉ xuất flattened label/href. Nếu Site kết nối Mongo trực tiếp thì endpoint HTTP có thể tiếp tục phục vụ tích hợp khác, nhưng không phải dependency bắt buộc của Site.

## 8. Public data privacy và query consistency

- Tách persisted document khỏi public projection.
- Chỉ public những sản phẩm/category/content đã publish/active theo business rules.
- Kiểm tra field stock/variant/internal cost/customer data không bị expose ngoài ý muốn.
- Dùng explicit select/projection/serializer; không trả raw Mongoose documents.
- Rate limit/cache policy được document và tests đồng bộ với implementation.
- API contract docs phải khớp query params thực tế, giới hạn limit, response envelope, menu naming và error codes.
- Nếu Admin có public API, giữ chúng là một consumer interface độc lập; không ép Site phải sử dụng.

## 9. Commerce/data writes và sự phối hợp với Site

Nếu Site cần tạo đơn trực tiếp vào cùng database, hai app phải thống nhất order contract trước khi mở chức năng:

- Admin order reader/detail/list phải hiểu document do Site tạo.
- Customer/address/items/pricing/tax/shipping/discount snapshots phải có semantics rõ ràng.
- Site phải xác minh lại giá/khả dụng ở server từ dữ liệu hiện tại; không tin total/price/discount do browser gửi.
- Stock update/reservation phải atomic hoặc transactional theo khả năng Mongo deployment.
- Có idempotency key chống double-submit.
- Có trạng thái order và payment state riêng biệt; không đánh dấu paid nếu chưa có xác nhận thanh toán đáng tin cậy.
- Ghi audit metadata cần thiết, không lưu thông tin thẻ thanh toán nhạy cảm.
- Nếu chưa có cách xử lý concurrency/transaction an toàn, feature checkout production phải giữ disabled thay vì tạo order giả.

Admin không nên phụ thuộc vào code runtime của Site để đọc đơn hàng; shared schema/domain contract là điểm tương thích.

## 10. CI và kiểm thử

Khắc phục tình trạng CI đã thấy ở snapshot:

- Workflow dùng `pnpm install --frozen-lockfile` nhưng repo không có `pnpm-lock.yaml`.
- Xác minh package manager thực tế, pin version, commit lockfile đúng và giữ install reproducible.
- Không sửa bằng cách bỏ `--frozen-lockfile` để che lỗi reproducibility.

Bắt buộc:

- `lint`, `typecheck`, unit tests, integration tests, build.
- Model/contract parity tests cho collections ưu tiên.
- Tests cho menu serialization, group active/location, nested tree, URL sanitization và locale fallback.
- Public privacy tests.
- Tests cho RBAC/permissions và server-only Mongo access.
- Database integration dùng test DB/fixtures; không dùng production database trong CI.

## 11. Phases triển khai

### Phase 0 — Audit current main

- Xác minh SHA và status.
- Inventory models, collection names, indexes, API contracts, RBAC và current CI.
- Mark each prior audit finding `confirmed`, `fixed`, `drift` hoặc `unknown`.
- Không sửa code.

### Phase 1 — Replace obsolete D5 architecture decision

- Tạo decision record mới.
- Cập nhật architecture README/API docs để thống nhất direct Mongo access của Site.
- Tạo/hoàn thiện ownership matrix.

### Phase 2 — Align models with `tm-platform`

- Cài shared data-contract package sau khi package release.
- Refactor duplicate schemas/types có kiểm soát.
- Thêm model-contract parity tests.
- Không đổi schema persisted nếu không có migration plan.

### Phase 3 — Stabilize Admin data producers

- Sửa menu group/location/active serialization nếu tests xác nhận lỗi.
- Chuẩn hóa public-visible states và serializers.
- Đồng bộ API docs với code thật.
- Đảm bảo các indexes/constraints phản ánh query và uniqueness thật.

### Phase 4 — Commerce interoperability

- Chốt order/inventory/payment data contract với Site.
- Xác minh Admin order UI/API đọc được order do Site tạo.
- Thêm integration tests; chưa mở checkout production cho tới khi toàn bộ invariants pass.

### Phase 5 — CI, docs, release

- Fix lockfile/CI.
- Chạy typecheck/lint/test/build.
- Cập nhật docs và báo cáo consumer compatibility.

## 12. Acceptance criteria

- [ ] D5 cũ đã được thay thế rõ ràng; không còn tài liệu mâu thuẫn.
- [ ] Có data ownership/read-write matrix cho từng collection.
- [ ] Admin model outputs tương thích shared data contracts.
- [ ] Menu groups/items có semantics nhất quán và public tree đầy đủ.
- [ ] Public serializers không làm lộ sensitive/internal fields.
- [ ] API docs khớp implementation hiện tại.
- [ ] Admin có thể đọc/hiển thị các order hợp lệ do Site tạo theo contract đã thống nhất.
- [ ] Mongo access chỉ ở server runtime; không leak credentials.
- [ ] CI chạy thành công từ clean checkout với lockfile reproducible.
- [ ] Tests dùng test DB/fixtures, không động vào production data.

## 13. Giới hạn quyền của agent

Không được tự ý:

- Chạy migration/destructive command trên database production.
- Đổi Mongo database name, collection names, field names hoặc unique indexes mà không có migration/approval.
- Thay đổi login, RBAC hoặc quyền admin hiện hữu ngoài phạm vi đã audit.
- Xóa API endpoints chỉ vì Site không còn cần chúng.
- Bật checkout/payment production khi chưa chứng minh atomicity, idempotency và order visibility.
- Merge vào `main`, publish package hoặc deploy nếu chưa được yêu cầu.

## 14. Báo cáo cuối cùng

Agent phải liệt kê commit SHA, decision records đã cập nhật, collection ownership matrix, models/contracts đã tương thích, API/docs drift đã xử lý, tests/commands và kết quả, migrations chưa chạy, risks và owner decisions còn thiếu.

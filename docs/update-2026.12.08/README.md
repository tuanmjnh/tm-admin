# TM Admin / TM Site / TM Platform — Upgrade Briefs

**Ngày lập:** 2026-12-08  
**Mục đích:** Bộ tài liệu giao cho AI coding agent triển khai nâng cấp đồng bộ ba repository, theo kiến trúc MongoDB dùng chung nhưng mỗi ứng dụng tự chủ.

## Các tài liệu

1. [`TM-PLATFORM-UPGRADE-BRIEF.md`](./TM-PLATFORM-UPGRADE-BRIEF.md) — chuẩn hóa schema/contract của collections và thư viện dùng chung.
2. [`TM-ADMIN-UPGRADE-BRIEF.md`](./TM-ADMIN-UPGRADE-BRIEF.md) — chuẩn hóa vai trò quản trị, model, quyền ghi, menu và dữ liệu nghiệp vụ.
3. [`TM-SITE-UPGRADE-BRIEF.md`](./TM-SITE-UPGRADE-BRIEF.md) — hoàn thiện storefront với kết nối MongoDB độc lập, repository/service/API riêng.

## Kiến trúc đã thống nhất

- `tm-admin` và `tm-site` là hai ứng dụng độc lập, có thể build/deploy/vận hành riêng.
- Cả hai có thể kết nối trực tiếp đến MongoDB dùng chung thông qua `@tuanmjnh/tm-mongo` và `mongoose` (theo đúng API/package hiện có trong workspace), với connection lifecycle riêng của từng runtime.
- `tm-admin` là ứng dụng quản trị dữ liệu gốc: quản lý sản phẩm, danh mục, menu, nội dung, cấu hình và nghiệp vụ quản trị.
- `tm-site` tự xây dựng repository, service, loader và API phù hợp với storefront; không bắt buộc gọi API HTTP của `tm-admin` để đọc dữ liệu.
- `tm-platform` cung cấp định nghĩa schema/contract dữ liệu dùng chung, constants, types, validation, domain helpers và các thư viện nền. Nó không phải một service runtime bắt buộc và không giữ connection MongoDB dùng chung giữa hai app.
- Mỗi ứng dụng giữ Mongoose models, repositories, API handlers và UI riêng. Shared contracts mô tả cấu trúc dữ liệu chuẩn; không ép hai ứng dụng dùng chung một Mongoose connection hoặc chia sẻ trực tiếp model runtime.

## Sơ đồ phụ thuộc

```text
                         tm-platform
           ┌────────────────────────────────────┐
           │ Collection/data contracts          │
           │ Shared domain rules & utilities    │
           │ tm-mongo connection helpers        │
           │ Optional API contracts             │
           └──────────────────┬─────────────────┘
                              │ npm packages
                 ┌────────────┴────────────┐
                 │                         │
          ┌──────▼──────┐           ┌──────▼──────┐
          │  tm-admin   │           │   tm-site   │
          │             │           │             │
          │ Own models  │           │ Own models  │
          │ Own repos   │           │ Own repos   │
          │ Own APIs    │           │ Own APIs    │
          │ Own UI      │           │ Own UI      │
          └──────┬──────┘           └──────┬──────┘
                 │                         │
                 └──────────┬──────────────┘
                            │
                   ┌────────▼────────┐
                   │ Shared MongoDB  │
                   │ e.g. sen-tuan   │
                   └─────────────────┘
```

## Quy tắc không được phá vỡ

1. **Không tự suy đoán schema.** AI phải đọc models, migrations, repositories, validators, API handlers, fixtures và tài liệu đang có trong cả ba repo trước khi định nghĩa collection contract.
2. **Không tự ý đổi tên collection/field hoặc thay đổi dữ liệu cũ.** Mọi thay đổi phá vỡ tương thích cần migration, compatibility plan và owner approval.
3. **Không chia sẻ Mongoose runtime model/connection giữa app.** Chia sẻ schema/contract trung lập và kiểm thử tính tương thích; mỗi app tự compile model trên connection riêng.
4. **Quyền đọc và quyền ghi phải được quy định theo collection.** `tm-site` được đọc dữ liệu storefront cần dùng; các nghiệp vụ ghi như đơn hàng/tồn kho/thanh toán phải theo contract và quyền ghi được phê duyệt.
5. **Không tạo thành công giả.** API checkout không được trả về order thành công nếu chưa ghi nhận đơn hợp lệ vào nguồn dữ liệu được Admin quản trị.
6. **Không đưa secrets vào client.** Mongo URI, API secrets, signing keys và credential chỉ tồn tại ở server runtime.
7. **Không đưa fixture/mock vào production path.** Fixture phải được bật rõ ràng cho development/test; production thiếu cấu hình phải báo lỗi rõ ràng.
8. **Không thêm shared UI package chỉ vì hai app cùng dùng React.** Tuân thủ ADR hiện tại của `tm-platform`; ưu tiên schema/contracts/domain utilities. UI/theme vẫn do từng app tự quản lý trừ khi có quyết định kiến trúc mới.

## Thứ tự triển khai khuyến nghị

| Thứ tự | Repository | Kết quả bắt buộc |
|---|---|---|
| 1 | `tm-platform` | Có canonical collection contracts và domain helpers dựa trên schema thực tế; release version có thể cài từ hai app. |
| 2 | `tm-admin` | Models/validators/API tương thích contracts; cập nhật ownership, quyền ghi và tài liệu kiến trúc; CI chạy được. |
| 3 | `tm-site` | Kết nối Mongo độc lập; models/repos/services/API riêng; menu đầy đủ; catalog/search/SEO/checkout không dùng dữ liệu giả. |
| 4 | Cả ba | Integration/contract tests trên database test; xác minh Admin và Site đọc đúng cùng một document shape; CI xanh. |

Không bắt buộc phải dừng toàn bộ công việc theo đúng thứ tự nếu có thể làm song song, nhưng không release phần phụ thuộc khi contract chưa được chốt.

## Quy trình dành cho AI coding agent

- Đọc file này và file brief tương ứng của repository trước khi sửa code.
- Bắt đầu bằng audit read-only, ghi lại commit SHA, package versions, current scripts, env variables (chỉ tên biến, không in secret), models, collection names, indexes và test coverage.
- So sánh code thực tế với docs; đánh dấu `CONFIRMED`, `DRIFT`, `UNKNOWN`. Không biến giả định thành fact.
- Viết implementation plan theo phase và nêu file sẽ sửa trước khi thực hiện các thay đổi lớn.
- Thực hiện thay đổi nhỏ, có kiểm thử sau mỗi phase; không xóa đường dẫn cũ trước khi chứng minh không còn consumer.
- Không push thẳng `main`, không merge, không deploy, không chạy migration dữ liệu production và không đổi secrets nếu chưa có phê duyệt rõ ràng.
- Cuối cùng cập nhật docs, báo cáo file thay đổi, lệnh đã chạy, kết quả test, phần chưa làm và quyết định còn cần owner.

## Baseline repository được dùng khi soạn brief

Đây là snapshot từ lần audit trước; agent phải kiểm tra lại `main` mới nhất trước khi thực thi vì commit có thể đã thay đổi.

- `tm-admin`: `a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22` — <https://github.com/tuanmjnh/tm-admin/commit/a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22>
- `tm-site`: `8e08be0e719136970fef1e3146831857db10e78e` — <https://github.com/tuanmjnh/tm-site/commit/8e08be0e719136970fef1e3146831857db10e78e>
- `tm-platform`: `c7589fa3b315c16e284cc57e1fb24cce0fdeaf7b` — <https://github.com/tuanmjnh/tm-platform/commit/c7589fa3b315c16e284cc57e1fb24cce0fdeaf7b>

## Tiêu chí hoàn thành toàn bộ

- Hai app cài đặt và chạy độc lập, không cần app kia đang online.
- Mỗi app tự mở/đóng Mongo connection đúng lifecycle, chịu được concurrent requests và không tạo connection/model trùng lặp ngoài ý muốn.
- Cả hai tuân thủ cùng collection/data contracts đã phát hành từ `tm-platform`.
- Menu do Admin quản trị được Site đọc đầy đủ, giữ nhóm, vị trí, thứ tự, trạng thái, parent-child và metadata của link.
- Product/category/content queries hoạt động trên toàn bộ dữ liệu, không chỉ 50 records đầu tiên.
- Các thao tác tạo đơn và cập nhật nghiệp vụ có quyền ghi, validation, idempotency và xử lý cạnh tranh phù hợp; không có synthetic success.
- Không rò rỉ field nội bộ hoặc dữ liệu nhạy cảm qua public APIs.
- CI có lockfile/package-manager nhất quán, typecheck, lint, tests và build cho cả ba repo.
- Docs mô tả đúng code đang chạy và có hướng dẫn cài đặt, cấu hình, local development, test và release.

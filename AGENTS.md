# AGENTS.md — Quy chuẩn bắt buộc cho dự án TM-Admin

Mọi AI coding agent và lập trình viên khi làm việc trên `tm-admin` **BẮT BUỘC** tuân thủ đầy đủ kiến trúc UI, tái sử dụng component, danh sách `GridList`, Form, Overlays và ranh giới Client/Server được quy định trong tài liệu này và:

- [docs/architecture/UI_ARCHITECTURE_GUIDE.md](docs/architecture/UI_ARCHITECTURE_GUIDE.md)
- [docs/integration/app-managed-providers.md](docs/integration/app-managed-providers.md)
- [docs/start/00-IMPLEMENTATION-OVERVIEW.md](docs/start/00-IMPLEMENTATION-OVERVIEW.md)

---

## 1. Nguyên tắc Tái sử dụng Component (Component Reuse First — BẮT BUỘC)

1. **Ưu tiên dùng component sẵn có trước**:
   - Trước khi viết UI mới, **BẮT BUỘC** kiểm tra và sử dụng các component đã có trong `components/tm-ui/` và `components/ui/`:
     - **Layout & Shell**: `Page`, `BentoGrid`, `BentoCard`, `AppBackdrop`, `AppLoadingScreen`.
     - **Danh sách & Thao tác**: `GridList` (`viewMode: 'list' | 'grid'`), `DropdownMenu`.
     - **Overlays**: `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`, `BottomActionSheet`, `Dialog`, `Popover`.
     - **Form & Editor**: `AppInput`, `AppPasswordInput`, `AppTextarea`, `AppSelect`, `Button`, `Switch`, `Tabs`, `Badge`, `RichTextEditor`.
2. **Khi chưa có component phù hợp**:
   - **Ưu tiên 1**: Convert từ mã nguồn sẵn có trong hệ sinh thái (`D:\Applications\tm-hub\app\components`, `D:\Applications\tm-platform\packages`, `D:\Applications\nuxt4-cms\app\components`) vào `components/tm-ui/`.
   - **Ưu tiên 2**: Chỉ viết mới vào `components/tm-ui/` (hoặc `components/ui/`) khi cả hệ sinh thái chưa có, thiết kế theo pattern độc lập (`labels` prop + callbacks, không gán cứng `useI18n()` hay `apiFetch` vào UI primitive) để tái sử dụng cho nhiều app (`tm-admin`, `tm-site`, `tm-pos`).
   - **Cấm** viết lặp lại markup modal, dropdown, password input, toolbar filter, hoặc bảng thủ công bên trong từng view nghiệp vụ.

---

## 2. Quy chuẩn Danh sách, Actions & Mobile Context Menu

1. **Hiển thị danh sách (`GridList.tsx`)**:
   - Toàn bộ trang danh sách dữ liệu **BẮT BUỘC** sử dụng `GridList` (`components/tm-ui/GridList.tsx`) hỗ trợ đầy đủ cả 2 chế độ **`viewMode: 'list' | 'grid'`**, kèm nút chuyển đổi trên toolbar `#right`.
   - Phần chân danh sách hiển thị tổng bản ghi và chỉ hiện spinner khi đang tải (`loading`), không để chữ thừa khi đã tải xong.
2. **Dropdown Actions & Context Menu (Desktop + Mobile)**:
   - Mọi thao tác trên từng dòng/thẻ **LUÔN** sử dụng **Dropdown Actions** (`DropdownMenu` đặt ở cột cuối bên phải của hàng hoặc góc trên phải của card; ưu tiên icon + tooltip, gọn nhẹ).
   - **Hỗ trợ đầy đủ Context Menu & Mobile**:
     - Trên desktop: hỗ trợ chuột phải (`onContextMenu`) hoặc nút `...` mở `DropdownMenu` qua Radix Portal.
     - Trên mobile / thiết bị chạm: hỗ trợ mở **Context Menu / Action Sheet** (`BottomActionSheet`) khi chạm giữ hoặc bấm nút thao tác để người dùng thao tác thuận tiện bằng một tay.
3. **Toolbar & Bộ lọc**:
   - Ô tìm kiếm chính đặt ở bên trái (`#left`), bộ lọc (`FilterPopover`) và các nút chuyển chế độ / thao tác khác đặt bên phải (`#right`).
   - Khi có nhiều hơn 1 bộ lọc phụ, gom vào popover để không bao giờ vỡ layout khi co màn hình.

---

## 3. Quy chuẩn UI, Buttons, Typography & Layout

1. **Nút bấm (Buttons)**:
   - **BẮT BUỘC** dùng `Button` (`components/ui/button.tsx`) hoặc class chuẩn hệ thống.
   - Toàn bộ nút dùng `font-normal` (`400`), bo góc `rounded-md` (`0.375rem`), chiều cao `h-7`, `h-8` hoặc `h-9` (tùy ngữ cảnh compact/modal), **không** dùng `rounded-xl`, `font-bold`, `font-semibold`.
2. **Typography & BentoCard**:
   - Font UI: `Be Vietnam Pro` (`vi` + `en`); số liệu/mã/SKU: `JetBrains Mono` (`font-mono tabular-nums`).
   - Heading: Hero `h1` (`text-base sm:text-lg font-medium`), Page `h1` (`text-sm sm:text-base font-medium`), Section `h2` (`text-xs sm:text-sm font-medium`), Card `h3` (`text-xs font-medium`).
   - `BentoCard`: padding `p-4 sm:p-5` (Hero `p-5 sm:p-6`), truyền flex layout (`justify-between gap-*`) qua `bodyClassName`, không truyền trực tiếp vào `className`.
3. **Layout, Scroll & Dark/Light Mode**:
   - Shell dùng `h-dvh overflow-hidden flex`, sidebar & vùng nội dung cuộn độc lập với `min-h-0`, nội dung tối đa `max-w-[1600px]`, `data-scroll-behavior="smooth"`, custom scrollbar mảnh `6px`.
   - Mọi màu viền, nền, hover phải dùng CSS variables (`--tm-hairline*`, `--tm-surface-*`) hoặc luôn có `dark:hover:` tương ứng (không dùng `hover:bg-slate-*` trần không có `dark:hover:`).

---

## 4. Form Controls, Validation & Radix Portal Overlays

1. **Inputs & Textareas**:
   - Mọi ô nhập văn bản dùng `AppInput` / `AppTextarea` (`components/ui/input.tsx`, `components/ui/textarea.tsx`) có `maxLength`, bộ đếm ký tự và bắt lỗi bằng **Zod**.
   - Mọi ô nhập mật khẩu / API Key **BẮT BUỘC** dùng `AppPasswordInput` (`components/ui/input.tsx`) để icon mắt luôn căn giữa chuẩn và thống nhất toàn app.
2. **Selects**:
   - Mọi `<select>` dùng `AppSelect` / Radix `Select` (`components/ui/select.tsx` với Portal), **không** dùng `<select>` native của trình duyệt gây lệch viền/màu popup ở Dark Mode.
3. **Overlays**:
   - Mọi `Modal`, `Slideover`, `Popover`, `DropdownMenu`, `ConfirmModal`, `BottomActionSheet` phải render qua **Radix UI Portal** (hoặc portal chuyên dụng), **không** dùng `position: absolute` gây kẹt `z-index` bên trong bảng/card.
   - Mọi hành động xóa / ngắt kết nối / thao tác nguy hiểm phải xác nhận qua `ConfirmModal`.

---

## 5. Dữ liệu thật, Kiến trúc & Kiểm tra trước khi hoàn tất

1. **Dữ liệu thật từ MongoDB (Không dùng Demo Data trong runtime)**:
   - Không khởi tạo state nghiệp vụ bằng dữ liệu giả `INITIAL_*`. Mọi màn hình đọc/ghi trực tiếp qua `/api/*` tới MongoDB (`sen-tuan`), hiển thị trạng thái loading/empty rõ ràng.
   - Các serializer ở backend phải tương thích an toàn với dữ liệu thực tế (ví dụ dữ liệu kế thừa từ `nuxt4-cms` trong `sen-tuan`).
2. **Ranh giới Client / Server**:
   - Client (`app/`, `components/`) tuyệt đối không import `@/server/*`, `mongoose` hoặc secrets.
   - Không đặt `output: 'standalone'` hoặc `transpilePackages: ['motion']` trong `next.config.ts`.
3. **Kiểm tra bắt buộc sau mỗi lần sửa**:
   - Chạy `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary` và đảm bảo thoát với code `0`, 0 lỗi, 0 cảnh báo.

# AGENTS.md — Quy chuẩn bắt buộc cho dự án TM-Admin

Mọi AI coding agent và lập trình viên khi làm việc trên `tm-admin` **BẮT BUỘC** tuân thủ đầy đủ kiến trúc UI, tái sử dụng component, danh sách `GridList`, Form, Overlays và ranh giới Client/Server được quy định trong tài liệu này và:

- [docs/architecture/UI_ARCHITECTURE_GUIDE.md](docs/architecture/UI_ARCHITECTURE_GUIDE.md)
- [docs/integration/app-managed-providers.md](docs/integration/app-managed-providers.md)
- [docs/start/00-IMPLEMENTATION-OVERVIEW.md](docs/start/00-IMPLEMENTATION-OVERVIEW.md)

---

## 1. Kiến trúc Frontend chuẩn (React + Tailwind CSS + shadcn/ui) & Tái sử dụng Component (BẮT BUỘC)

1. **Stack giao diện thống nhất cho toàn app (`React + Tailwind CSS + shadcn/ui`)**:
   - Toàn bộ ứng dụng **BẮT BUỘC** xây dựng trên combo **React 19 + Tailwind CSS v4 + shadcn/ui** (`components.json`, Radix UI primitives, `class-variance-authority`, `cn()` từ `@/lib/utils`, icon từ `lucide-react`).
   - **Tầng Primitive (`components/ui/`)**: Sử dụng và mở rộng đúng chuẩn **shadcn/ui** (`Card`, `Button`, `Badge`, `Tooltip`, `Dialog`, `DropdownMenu`, `Popover`, `Select`, `Switch`, `Tabs`, `Input`, `Textarea`, `Sonner`). Không viết CSS tùy biến rời rạc hay markup HTML lặp lại khi đã có primitive của shadcn/ui.
   - **Tầng Composite (`components/tm-ui/`)**: Các component dùng chung theo layout hệ thống (`Page`, `BentoGrid`, `BentoCard`, `GridList`, `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`, `MediaPickerModal`, `RichTextEditor`) phải cấu thành từ các primitive của `components/ui/` (ví dụ `BentoCard` bọc trên `shadcn/ui Card`, luôn giữ padding chuẩn `p-4 sm:p-5` kể cả khi truyền `bodyClassName`).
2. **Nguyên tắc Tái sử dụng Component (Component Reuse First)**:
   - Trước khi viết UI mới, **BẮT BUỘC** kiểm tra và sử dụng các component đã có trong `components/ui/` và `components/tm-ui/`.
   - **Ưu tiên 1**: Thêm component chuẩn từ **shadcn/ui** vào `components/ui/` hoặc tái sử dụng từ hệ sinh thái vào `components/tm-ui/`.
   - **Ưu tiên 2**: Chỉ viết mới vào `components/tm-ui/` khi chưa có, thiết kế độc lập (`labels` prop hoặc `useI18n()` đồng bộ đầy đủ `vi`/`en`) và không viết cứng văn bản chưa dịch.
   - **Cấm** viết lặp lại markup card, modal, dropdown, password input, toolbar filter, hoặc bảng thủ công bên trong từng view nghiệp vụ.
3. **Giao diện gọn sạch, không vẽ vời**:
   - Chỉ hiển thị thẻ thống kê, bộ lọc hoặc tùy chọn của các **nhà cung cấp / tích hợp đã kết nối hoặc đang có dữ liệu**; ẩn hoàn toàn các nhà cung cấp chưa kết nối để tránh rối giao diện.
   - Mọi nhãn menu, tiêu đề trang, nút bấm, bộ lọc, hộp thoại và thông báo lỗi **BẮT BUỘC** đi qua từ điển i18n (`lib/i18n/messages.ts`) đầy đủ cả tiếng Việt (`vi`) và tiếng Anh (`en`).

---

## 2. Quy chuẩn Danh sách, Actions & Mobile Context Menu

1. **Hiển thị danh sách (`GridList.tsx`)**:
   - Toàn bộ trang danh sách dữ liệu **BẮT BUỘC** sử dụng `GridList` (`components/tm-ui/GridList.tsx`) hỗ trợ đầy đủ cả 2 chế độ **`viewMode: 'list' | 'grid'`**, kèm nút chuyển đổi `ViewModeToggle` dạng **icon + tooltip** (`shadcn/ui Tooltip`) trên toolbar `#right`.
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

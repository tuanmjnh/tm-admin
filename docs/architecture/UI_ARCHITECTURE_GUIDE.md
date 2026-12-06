# UI Architecture Guide (`tm-admin`)

> Tài liệu tham chiếu kỹ thuật cho kiến trúc giao diện, hệ thống component tái sử dụng, `GridList`, Context Menu trên Desktop/Mobile, Form & Overlays trong `tm-admin`.

---

## 1. Kho Component Sẵn Có (Reusable Component Inventory)

Trước khi tạo component mới, kiểm tra danh sách hiện có dưới đây:

### 1.1. Primitives (`components/ui/`)
- [button.tsx](../../components/ui/button.tsx): `Button` chuẩn (`font-normal`, `rounded-md`, `h-7`/`h-8`/`h-9`, biến thể glass/primary/danger/ghost).
- [input.tsx](../../components/ui/input.tsx):
  - `AppInput`: Hỗ trợ `maxLength`, đếm ký tự tự động, kiểm tra lỗi Zod realtime, và `endAdornment`.
  - `AppPasswordInput`: Component nhập mật khẩu / API Key chuẩn toàn app (icon mắt căn giữa chính xác theo `<input>`, tách biệt khỏi bộ đếm ký tự).
- [textarea.tsx](../../components/ui/textarea.tsx): `AppTextarea` có `maxLength`, đếm ký tự và Zod validation.
- [select.tsx](../../components/ui/select.tsx): `AppSelect` & Radix `Select` / `SelectContent` / `SelectItem` (render qua Portal, đồng bộ Dark/Light Mode).
- [dialog.tsx](../../components/ui/dialog.tsx), [popover.tsx](../../components/ui/popover.tsx), [dropdown-menu.tsx](../../components/ui/dropdown-menu.tsx), [switch.tsx](../../components/ui/switch.tsx), [tabs.tsx](../../components/ui/tabs.tsx), [badge.tsx](../../components/ui/badge.tsx).

### 1.2. Platform UI Kit (`components/tm-ui/` — Export tập trung qua [index.ts](../../components/tm-ui/index.ts))
- [Page.tsx](../../components/tm-ui/Page.tsx): Shell tiêu đề trang, subtitle, thanh công cụ và actions responsive.
- [GridList.tsx](../../components/tm-ui/GridList.tsx): Hiển thị danh sách hỗ trợ **`viewMode: 'list' | 'grid'`**, chọn nhiều dòng, sắp xếp, **chuột phải Context Menu (desktop)** và **chạm giữ / `BottomActionSheet` (mobile)**, trạng thái loading/empty.
- [TreeMenu.tsx](../../components/tm-ui/TreeMenu.tsx): Cây phân cấp (convert từ `HeTreeMenu.vue`) hỗ trợ **Drag & Drop sắp xếp & lồng cấp (`before | inside | after`)**, chống lặp vòng, expand/collapse, checkbox chọn nhiều, `RowActions` + Context Menu + Mobile `BottomActionSheet`.
- [FilterPopover.tsx](../../components/tm-ui/FilterPopover.tsx): Nút lọc + Radix Portal Popover cho slot `#right` (hỗ trợ `popover` prop khi có > 1 bộ lọc).
- [ViewModeToggle.tsx](../../components/tm-ui/ViewModeToggle.tsx): Nút chuyển đổi `list` / `grid` đồng bộ với `GridList`.
- [ListFooter.tsx](../../components/tm-ui/ListFooter.tsx): Chân danh sách hiển thị tổng bản ghi và trạng thái `loading` sạch.
- [RowActions.tsx](../../components/tm-ui/RowActions.tsx) & [DropdownMenu.tsx](../../components/tm-ui/DropdownMenu.tsx): Menu hành động qua Radix Portal + Mobile Sheet.
- [StatusBadge.tsx](../../components/tm-ui/StatusBadge.tsx): Pill trạng thái đồng bộ Dark/Light Mode với fallback an toàn.
- [EmptyState.tsx](../../components/tm-ui/EmptyState.tsx): Trạng thái rỗng dùng chung.
- [BentoGrid.tsx](../../components/tm-ui/BentoGrid.tsx): `BentoGrid` & `BentoCard` (padding `p-4 sm:p-5`, truyền flex qua `bodyClassName`).
- [ResponsiveModal.tsx](../../components/tm-ui/ResponsiveModal.tsx): `ResponsiveModal`, `ConfirmModal`, `BottomActionSheet`.
- [ResponsiveSlideover.tsx](../../components/tm-ui/ResponsiveSlideover.tsx): Drawer trượt bên phải cho form cập nhật / xem chi tiết.
- [RichTextEditor.tsx](../../components/tm-ui/RichTextEditor.tsx): Trình soạn thảo hỗ trợ TipTap & TinyMCE, H1–H3, Strikethrough, Align Justify, HR, Table, Link, Image, YouTube Embed, Media Gallery, Emoji.

---

## 2. Quy trình Tái sử dụng & Convert Component từ Hệ sinh thái

1. **Dùng sẵn**: Luôn ưu tiên import từ `components/tm-ui/` hoặc `components/ui/`.
2. **Convert từ nguồn có sẵn**: Nếu tính năng chưa có ở `tm-admin`, kiểm tra trước trong:
   - `tm-hub/app/components` (checkout anh em cùng cấp với `tm-admin`; ví dụ: `FilterPopover`, `ViewModeToggle`, `ListFooter`, `RowActions`, `StatusBadge`, `ModelSelect`, `IoModal`, `CloudinaryPicker`, `JsonEditor`, `Barcode`/`QrCode`).
   - `tm-platform/packages/tm-ui` (checkout anh em cùng cấp; package Vue — chỉ tham chiếu token và cách đặt tên, không import).
   - `nuxt4-cms/app/components` (docs: [`../reference/nuxt4-cms/`](../reference/nuxt4-cms/))
3. **Chuẩn tách biệt đa app**: Component đặt trong `components/tm-ui/` nhận text qua prop `labels` (có giá trị mặc định) và sự kiện qua callback props, không phụ thuộc trực tiếp vào `AdminWorkspace` để có thể tái sử dụng sang `tm-site` hoặc xuất bản thành package trong `tm-platform`.

---

## 3. Quy chuẩn `GridList`, Dropdown Actions & Mobile Context Menu

- **Chế độ hiển thị kép**: Mọi màn hình quản lý danh sách phải truyền `viewMode` (`'list' | 'grid'`) vào `<GridList>` để người dùng chuyển đổi mượt mà giữa dạng bảng (`list`) và dạng thẻ (`grid`) trên cả desktop và mobile.
- **Dropdown Actions**:
  - Đặt ở cột cuối bên phải (ở chế độ `list`) và góc trên phải card (ở chế độ `grid`).
  - Ưu tiên nút icon gọn (`MoreHorizontal` / icon hành động chính) kèm `title`/tooltip thay vì trải dài nhiều nút chữ.
- **Context Menu & Mobile Support**:
  - Cho phép mở menu ngữ cảnh qua chuột phải (`onContextMenu`) trên desktop hoặc nhấn giữ / bấm nút thao tác trên mobile để mở `BottomActionSheet` / `DropdownMenu` (qua Portal, không bị cắt bởi `overflow-hidden`).

---

## 4. Tokens & Dark/Light Mode Consistency

- **Viền & Bề mặt**: Dùng `border-[var(--tm-hairline)]`, `border-[var(--tm-hairline-strong)]`, `bg-[var(--tm-surface-solid)]`, `bg-[var(--tm-surface-subtle)]`.
- **Hover**: Luôn đồng bộ Dark Mode (ví dụ `hover:bg-slate-200/70 dark:hover:bg-white/10`), không dùng class hover sáng trần gây chói trên nền tối.
- **Color Scheme**: Giữ `color-scheme: light` trên `:root` và `color-scheme: dark` trên `.dark` trong `app/globals.css`.

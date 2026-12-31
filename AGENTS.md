# AGENTS.md — Quy chuẩn bắt buộc cho dự án TM-Admin

Mọi AI coding agent và lập trình viên khi làm việc trên `tm-admin` **BẮT BUỘC** tuân thủ đầy đủ kiến trúc, quy tắc thực thi, hợp đồng API/Auth/Data và ranh giới Client/Server trong bộ tài liệu chính thức của dự án.

### Thứ tự đọc bắt buộc trước khi sửa code

1. [docs/README.md](docs/README.md) — Bản đồ toàn bộ bộ tài liệu tự khép kín (`tm-admin` là repo làm việc chính theo quyết định `D0 = B` Next-first; `nuxt4-cms` chỉ là tham chiếu read-only theo `D6 = A`).
2. [docs/audit/MASTER.md](docs/audit/MASTER.md) — Điểm vào chương trình (phase `A0`–`A5`), 7 quy tắc bất biến (§5) và bảng tài liệu đã lệch (§4).
3. [docs/audit/AI_IMPLEMENTATION_RULES.md](docs/audit/AI_IMPLEMENTATION_RULES.md) — Quy tắc bắt buộc cho AI agent: kỷ luật phạm vi, điều cấm (§3), gate kiểm tra (§4), nhãn bằng chứng (§5), quy tắc API/Auth/Data/UI/Docs/Commit.
4. [docs/audit/OWNER_DECISIONS.md](docs/audit/OWNER_DECISIONS.md) & [docs/audit/ARCHITECTURE_DECISIONS.md](docs/audit/ARCHITECTURE_DECISIONS.md) — Các quyết định đã chốt (`D0 = B`, `D1 = A`, `D2 = B`, `D6 = A`, `D7 = A`), các cổng quyết định đang mở (`D3`–`D5`) và 9 ADR (`ADR-001`–`ADR-009`).
5. [docs/audit/UPGRADE_ROADMAP.md](docs/audit/UPGRADE_ROADMAP.md) — Lộ trình từng task `A1`–`A5`, tiêu chí nghiệm thu và backlog findings (`F-*`, `S-*`, `R-*`).
6. Tài liệu kỹ thuật & kiểm toán chuyên đề theo vùng cần sửa:
   - Bảo mật & dữ liệu: [docs/audit/DATABASE_AUDIT.md](docs/audit/DATABASE_AUDIT.md), [docs/audit/API_SECURITY_AUDIT.md](docs/audit/API_SECURITY_AUDIT.md), [docs/audit/API_INVENTORY.md](docs/audit/API_INVENTORY.md).
   - Kiến trúc ứng dụng: [docs/architecture/AUTH_AND_RBAC.md](docs/architecture/AUTH_AND_RBAC.md), [docs/architecture/MODULE_SPECS.md](docs/architecture/MODULE_SPECS.md), [docs/architecture/UI_ARCHITECTURE_GUIDE.md](docs/architecture/UI_ARCHITECTURE_GUIDE.md).
   - Môi trường, kiểm thử & vận hành: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md), [docs/TESTING.md](docs/TESTING.md), [docs/deployment/RUNBOOK.md](docs/deployment/RUNBOOK.md), [docs/deployment/tenant-deployment.md](docs/deployment/tenant-deployment.md).
   - Tích hợp & hợp đồng dữ liệu: [docs/integration/app-managed-providers.md](docs/integration/app-managed-providers.md), [docs/integration/tm-platform-packages.md](docs/integration/tm-platform-packages.md), [docs/data/company-brand-contract.md](docs/data/company-brand-contract.md), [docs/data/content-contract.md](docs/data/content-contract.md).
7. Tài liệu tham chiếu domain của `nuxt4-cms` (chỉ đọc): [docs/reference/README.md](docs/reference/README.md) và `docs/reference/nuxt4-cms/` (bao gồm `ARCHITECTURE.md`, `ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md`, `blueprint/00`–`06` và `modules/*.md`). **Không** chỉnh sửa bất kỳ file nào trong repo `nuxt4-cms` (bản sao cũ ở thư mục gốc đã được dọn gọn ngày 2026-12-06).

> **Lưu ý tài liệu lịch sử:** `docs/migration/*` và `docs/start/*` (bao gồm [docs/start/00-IMPLEMENTATION-OVERVIEW.md](docs/start/00-IMPLEMENTATION-OVERVIEW.md)) là tài liệu lịch sử và lệch một phần so với code hiện tại (ngoại trừ `migration/04` và phần auth của `start/00` đã được viết lại theo standalone auth). Khi tài liệu mâu thuẫn với source code, **source code là sự thật hiện hành**.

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
2. **Ranh giới Client / Server & Runtime**:
   - Client (`app/` trừ `app/api/`, `components/`, `lib/`) tuyệt đối không import `@/server/*`, `mongoose`, `node:crypto` hoặc đọc secrets.
   - Không đặt `output: 'standalone'` hoặc `transpilePackages: ['motion']` trong `next.config.ts`.
   - Mọi API route handler khai báo `export const runtime = 'nodejs'`, kiểm tra guard phân quyền trước khi đọc body (`requireWorkspacePermission`, `requirePermission`, `requireRootUser`, `requireAdminOrServiceKey`, `requireAuthenticatedUser`), và không bao giờ trả nguyên Mongoose document ra response công khai.
3. **Auth standalone & Portal fail-closed**:
   - Hệ thống dùng standalone auth nội bộ (4 routes `/api/auth/{login,logout,me,refresh}`), production bắt buộc có `AUTH_SESSION_SECRET` (>= 32 ký tự, fail-closed nếu thiếu) và `revoked_sessions` fail-closed khi lỗi DB.
   - Các portal route (`/api/v1/portal/my-*`) chỉ resolve bản ghi khách hàng/nhà cung cấp qua session account id (`hubUserId`) hoặc `Account.linkedEntityCode` (đã có index không duy nhất theo `D2 = B`); tuyệt đối không fallback tìm theo `email` tài khoản.
4. **Kiểm tra bắt buộc sau mỗi lần sửa**:
   - Chạy `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary` và đảm bảo thoát với code `0`, 0 lỗi, 0 vi phạm boundary (khôi phục `tsconfig.tsbuildinfo` nếu `tsc` làm thay đổi ngoài ý muốn).
   - Cập nhật [docs/audit/AUDIT_EXECUTION_LOG.md](docs/audit/AUDIT_EXECUTION_LOG.md) và các bảng trạng thái liên quan theo quy định trong [docs/audit/AI_IMPLEMENTATION_RULES.md](docs/audit/AI_IMPLEMENTATION_RULES.md).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

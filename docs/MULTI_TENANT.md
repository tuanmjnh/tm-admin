# Multi-Tenant Branding, Assets & Build Pipeline (`tm-admin`)

> Cập nhật theo kiến trúc Next.js 15 App Router hiện hành của `tm-admin`.

Một mã nguồn `tm-admin` duy nhất phục vụ nhiều khách hàng/thương hiệu (white-label) thông qua `TM_TENANT_CODE` (hoặc `TENANT_ID`), tự động chuẩn hóa thương hiệu, PWA icons, favicons, metadata `<head>` và hỗ trợ build đơn lẻ hoặc hàng loạt cho từng tenant.

Tài liệu liên quan: [deployment/tenant-deployment.md](deployment/tenant-deployment.md) · [ENVIRONMENT.md](ENVIRONMENT.md) · [README.md](README.md)

Nội dung:

1. [Cấu trúc thư mục tenant](#structure)
2. [Quy tắc ưu tiên logo nguồn (`logo.svg` -> `logo.png`)](#logo-priority)
3. [Cơ chế resolve `TM_TENANT_CODE` & biến môi trường](#resolution)
4. [Danh sách file sinh tự động (PWA + Favicon)](#assets)
5. [Khởi tạo & cấu hình tenant mới](#new-tenant)
6. [Cập nhật logo / icon cho tenant hiện có](#update-icons)
7. [Script dev & build theo từng tenant hoặc toàn bộ](#build-scripts)
8. [Bảng tổng hợp npm scripts](#scripts)

---

<a id="structure"></a>
## 1. Cấu trúc thư mục tenant

Toàn bộ profile thương hiệu của các tenant nằm dưới `public/tenants/` (commit lên Git để CI/CD, Vercel, Docker hoặc server build có sẵn tài nguyên tĩnh):

```text
public/
└── tenants/
    ├── default/
    │   ├── brand.json
    │   ├── logo.svg            # Ưu tiên số 1
    │   ├── apple-touch-icon.png
    │   ├── pwa-192.png
    │   ├── pwa-384.png
    │   ├── pwa-512.png
    │   ├── pwa-maskable-192.png
    │   ├── pwa-maskable-512.png
    │   ├── favicon.ico
    │   └── favicon.svg
    └── <tenant-id>/
        ├── brand.json
        ├── logo.svg            # Nếu không có sẽ tự động fallback sang logo.png
        └── ...
```

Các file môi trường riêng cho từng tenant đặt ở gốc repo dạng `.env.<tenant-id>` (đã được `.gitignore` loại trừ khỏi Git).

---

<a id="logo-priority"></a>
## 2. Quy tắc ưu tiên logo nguồn (`logo.svg` -> `logo.png`)

Cả bước **tạo asset (`scripts/lib/tenant-core.mjs`)** và bước **resolve runtime (`lib/tenantBranding.server.ts`)** đều áp dụng thứ tự ưu tiên cố định:

1. **Ưu tiên 1:** `public/tenants/<tenant-id>/logo.svg`
2. **Ưu tiên 2 (nếu không có `logo.svg`):** `public/tenants/<tenant-id>/logo.png`
3. **Ưu tiên kế tiếp:** `logo.webp` → `logo.jpg` → `logo.jpeg`
4. **Fallback mặc định:** nếu thư mục tenant chưa có bất kỳ file logo nào, hệ thống fallback sang `public/tenants/default/logo.svg` → `public/tenants/default/logo.png` (khi chạy runtime) hoặc tự tổng hợp `logo.svg` vector từ màu sắc trong `brand.json` (khi chạy `tenant:new` không kèm `--logo`).

> Với nguồn `.svg`, hệ thống tự tính mật độ raster hóa (`density`) theo `viewBox` / `width` / `height` của SVG để xuất ảnh PNG 512×512 luôn sắc nét kể cả khi file SVG gốc kích thước nhỏ (`24×24`, `1em`, ...).

---

<a id="resolution"></a>
## 3. Cơ chế resolve `TM_TENANT_CODE` & biến môi trường

1. **Đọc mã tenant**: ưu tiên `TM_TENANT_CODE`, sau đó tới `TENANT_ID`, mặc định `'default'`. Chỉ chấp nhận ký tự `[a-z0-9-]` (tối đa 48 ký tự, chặn path traversal).
2. **Tìm thư mục tenant**: kiểm tra `public/tenants/<cleanId>/`; nếu không có, tự động thử rút gọn hậu tố `-admin`, `-cms`, `-website`, `-web` (ví dụ `TM_TENANT_CODE=sentuan-admin` → `public/tenants/sentuan/`), cuối cùng fallback về `default`.
3. **Thứ tự hợp nhất cấu hình brand**: `DEFAULT_BRAND_META` → `public/tenants/default/brand.json` → `public/tenants/<tenant-id>/brand.json` → biến môi trường override (`TM_BRAND_NAME`, `TM_BRAND_SHORT_NAME`, `TM_BRAND_TAGLINE`, `TM_BRAND_DESCRIPTION`, `TM_PRIMARY_COLOR`, `TM_ACCENT_COLOR`, `TM_BG_COLOR`, `TM_THEME_COLOR`, `TM_GRADIENT_FROM`, `TM_GRADIENT_TO`, `TM_BRAND_MONOGRAM`).
4. **Thứ tự nạp file `.env` khi chạy CLI (`scripts/run-tenant.mjs`)**: `.env` → `.env.local` → `.env.<stripped>` → `.env.<tenant-id>` (biến môi trường từ shell/CI vẫn giữ độ ưu tiên cao nhất; mỗi tenant được build bằng một tiến trình riêng biệt nên không bị rò rỉ env giữa các tenant).
5. **Điểm tiêu thụ runtime**:
   - `app/layout.tsx`: tiêu đề, mô tả, OpenGraph, `apple-touch-icon`, `favicon.svg`, `favicon.ico`, `pwa-192.png`, `pwa-512.png`, `themeColor`.
   - `app/manifest.ts`: sinh `/manifest.webmanifest` động theo `brand` và `assets` của tenant đang kích hoạt.
   - `app/api/v1/public/branding/route.ts`: trả DTO chuẩn `TenantBrandingDTO` (7 asset keys theo contract `@tuanmjnh/tm-admin-contracts`).

---

<a id="assets"></a>
## 4. Danh sách file sinh tự động (PWA + Favicon)

Khi chạy `tenant:assets`, `tenant:assets:all`, `tenant:new`, hoặc `tenant:prepare`, `sharp` tạo đầy đủ các file sau vào `public/tenants/<tenant-id>/`:

| File | Kích thước & định dạng | Mục đích sử dụng |
|---|---|---|
| `apple-touch-icon.png` | `180×180` PNG (padding 4%) | Icon ghim màn hình chính iOS/iPadOS |
| `pwa-192.png` | `192×192` PNG (padding 4%) | PWA Manifest & shortcut icons |
| `pwa-384.png` | `384×384` PNG (padding 4%) | PWA Manifest |
| `pwa-512.png` | `512×512` PNG (padding 4%) | PWA Manifest & OpenGraph preview |
| `pwa-maskable-192.png` | `192×192` PNG (padding 16%, nền `backgroundColor`) | PWA maskable icon nhỏ |
| `pwa-maskable-512.png` | `512×512` PNG (padding 16%, nền `backgroundColor`) | PWA maskable icon lớn |
| `favicon.ico` | Multi-size `16×16`, `32×32`, `48×48` ICO | Favicon chuẩn trình duyệt desktop |
| `favicon.svg` | Copy nguyên bản `.svg` (nếu nguồn là SVG) hoặc SVG bọc PNG `128×128` | Modern SVG favicon |

---

<a id="new-tenant"></a>
## 5. Khởi tạo & cấu hình tenant mới

### Cách 1: Dùng logo chuẩn `.svg` (khuyến nghị) hoặc `.png`

```bash
npm run tenant:new -- sentuan \
  --name "Nội thất Sen Tuấn" \
  --short "Sen Tuấn" \
  --tagline "Quản trị bán hàng & kho nội thất" \
  --desc "Hệ thống quản trị doanh nghiệp Nội thất Sen Tuấn" \
  --color "#0f766e" \
  --accent "#2dd4bf" \
  --bg "#071314" \
  --monogram "ST" \
  --logo path/to/logo.svg
```

Nếu không có file `.svg`, truyền `--logo path/to/logo.png` — script tự copy thành `public/tenants/<tenant-id>/logo.png` và tạo toàn bộ bộ icon/favicon sắc nét từ ảnh PNG đó.

Lệnh trên tạo ra:
- `public/tenants/sentuan/brand.json`
- `public/tenants/sentuan/logo.svg` (hoặc `logo.png`) + toàn bộ 8 file icon PWA & favicon
- `.env.sentuan` (template cấu hình `TM_TENANT_CODE`, `TENANT_ID`, `MONGODB_DB_NAME=tm_admin_sentuan`)

### Cách 2: Không truyền `--logo`
Nếu bỏ qua `--logo`, hệ thống tự sinh `logo.svg` biểu tượng vector theo dải màu `--from` / `--to` / `--accent` và render bộ icon tương ứng.

---

<a id="update-icons"></a>
## 6. Cập nhật logo / icon cho tenant hiện có

- **Thay nhanh bằng file ngoài:**
  ```bash
  # Truyền .svg (ưu tiên mặc định) hoặc .png
  npm run tenant:assets -- sentuan --logo path/to/new-logo.svg

  # Nếu trước đây có sẵn logo.svg cũ và muốn thay hẳn sang logo.png
  npm run tenant:assets -- sentuan --logo path/to/new-logo.png --clean-source
  ```
- **Thay trực tiếp file trong `public/tenants/<tenant-id>/` rồi chạy lại:**
  ```bash
  npm run tenant:assets -- sentuan --force
  ```
- **Đồng bộ bổ sung asset thiếu (hoặc tái tạo tất cả) cho mọi tenant:**
  ```bash
  npm run tenant:assets:all
  npm run tenant:assets:all -- --force
  ```

---

<a id="build-scripts"></a>
## 7. Script dev & build theo từng tenant hoặc toàn bộ

### Chạy phát triển (Development)
```bash
npm run dev:tenant -- sentuan
# Hoặc chỉ định port riêng:
npm run dev:tenant -- sentuan --port 3001
```

### Build production cho 1 tenant
```bash
# Build vào .next/ (chuẩn bị asset + nạp .env.sentuan)
npm run build:tenant -- sentuan

# Build vào thư mục cô lập .next-tenants/sentuan/ (không đè lên .next/)
npm run build:tenant -- sentuan --isolated
```

### Build production cho toàn bộ tenant
```bash
# Build tuần tự toàn bộ tenant trong public/tenants/ vào .next-tenants/<tenant-id>/
npm run build:tenants:all

# Chỉ build một vài tenant cụ thể
npm run build:tenants:all -- --only default,sentuan

# Kiểm tra cấu hình, chuẩn bị asset & in kế hoạch build mà không chạy next build
npm run build:tenants:all -- --dry-run
```

Mỗi bản build cô lập sẽ ghi `.next-tenants/<tenant-id>/tenant-build.json` và tổng kết toàn cục tại `.next-tenants/build-summary.json`.

### Khởi chạy production cho 1 tenant đã build
```bash
npm run start:tenant -- sentuan
npm run start:tenant -- sentuan --port 3000 --isolated
```

---

<a id="scripts"></a>
## 8. Bảng tổng hợp npm scripts

| Script (`package.json`) | Lệnh thực thi | Chức năng |
|---|---|---|
| `npm run tenant:list` | `node scripts/tenant-tools.mjs list` | Liệt kê tất cả tenant, nguồn logo đang ưu tiên (`logo.svg` / `logo.png`), `.env` và trạng thái 9/9 asset |
| `npm run tenant:new -- <id>` | `node scripts/tenant-tools.mjs new` | Khởi tạo `brand.json`, `.env.<id>`, `logo.svg`/`logo.png` và bộ 8 icon/favicon |
| `npm run tenant:assets -- <id>` | `node scripts/tenant-tools.mjs assets` | Tạo/cập nhật icon & favicon cho 1 tenant (ưu tiên `logo.svg` -> `logo.png`) |
| `npm run tenant:assets:all` | `node scripts/tenant-tools.mjs assets:all` | Tạo/bổ sung icon & favicon cho tất cả tenant (thêm `-- --force` để ghi đè) |
| `npm run tenant:prepare -- [id]` | `node scripts/tenant-tools.mjs prepare` | Kiểm tra & tự động bổ sung asset thiếu trước khi chạy |
| `npm run dev:tenant -- <id>` | `node scripts/run-tenant.mjs dev` | Chuẩn bị asset + nạp `.env.<id>` + chạy `next dev --turbopack` |
| `npm run build:tenant -- <id>` | `node scripts/run-tenant.mjs build` | Chuẩn bị asset + nạp `.env.<id>` + chạy `next build` (hỗ trợ `--isolated`, `--dist-dir`) |
| `npm run build:tenants:all` | `node scripts/run-tenant.mjs build --all` | Build toàn bộ tenant tuần tự vào `.next-tenants/<id>/` và xuất `build-summary.json` |
| `npm run start:tenant -- <id>` | `node scripts/run-tenant.mjs start` | Nạp `.env.<id>` + khởi chạy `next start` từ `.next` hoặc `.next-tenants/<id>` |
| `npm run brand:icons` | `node scripts/generate-brand-icons.mjs` | Tạo nhanh bộ icon thương hiệu theo `--tenant <id>` và `--logo <path>` |

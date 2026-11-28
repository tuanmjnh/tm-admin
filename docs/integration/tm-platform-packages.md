# TM-Platform Shared Packages & Extraction Architecture

This document defines the clean modular boundaries prepared inside TM-Admin so future TM-Site, TM-POS, and mobile apps can share pure TypeScript packages without coupling to Next.js or Vue legacy packages.

## 1. UI Kit Separation Rule

- Legacy `@tuanmjnh/tm-ui` (Vue 3 / Nuxt) is **never imported** into Next.js/React code.
- TM-Admin implements a dedicated React 19 + Tailwind CSS v4 + `motion/react` + `lucide-react` kit under `/components/tm-ui/`:
  - `Page`, `GridList`, `BentoGrid` (`BentoCard`), `AppBackdrop`
  - `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`
  - `DropdownMenu`, `RichTextEditor` (TipTap ↔ TinyMCE dual engine on shared HTML)
  - `ThemeProvider`, `I18nProvider`, `MobileBarContext`

## 2. Extractable Shared Package Map

| Target Package | Current Source in TM-Admin | Purpose |
| --- | --- | --- |
| `@tuanmjnh/tm-types` | `components/admin/types.ts`, `lib/systemConfig.ts`, `lib/i18n/messages.ts` | Canonical DTOs for Products, Orders, Customers, Inventory, Finance, Staff, Roles, Promotions, Pages, Menus, Inquiries, and Dynamic `LocalizedText` (`Record<string, string>`). |
| `@tuanmjnh/tm-utils` | `lib/sanitizeHtml.ts`, `lib/barcode.ts`, `lib/csvExport.ts`, `lib/csvImport.ts`, `lib/utils.ts` | Pure deterministic utilities: HTML sanitizer, Code-39 barcode encoder, UTF-8 CSV/JSON export & auto-detecting import parsers, currency/date formatters, localized fallback resolver (`resolveLocalized`). |
| `@tuanmjnh/tm-mongo` | `server/db/mongodb.ts`, `server/models/*` | Singleton Mongoose connection helper and all 20 domain Mongoose schemas with `Map<String, String>` dynamic multi-language fields. |
| `@tuanmjnh/tm-hub-client` | `docs/api/public-api-contract.md` (`/api/v1/public/*`) | Typed HTTP client for TM-Site to consume `bootstrap`, `posts`, `products`, `pages`, `orders/lookup`, and `inquiries` endpoints with locale resolution and ISR caching. |

## 3. TM-Site Integration Checklist

1. Configure `TM_ADMIN_PUBLIC_BASE_URL` on TM-Site (server-side or public read-only origin).
2. On layout/boot, fetch `GET /api/v1/public/bootstrap?locale=<activeLocale>` and cache with Next.js `revalidate: 60`.
3. Render dynamic header/footer menus from `bootstrap.menus`, enabled language switcher from `bootstrap.languages`, and currency formatting rules from `bootstrap.currency`.
4. Wire storefront catalog to `GET /api/v1/public/products`, blog to `GET /api/v1/public/posts`, static SEO pages to `GET /api/v1/public/pages`, order tracking to `GET /api/v1/public/orders/lookup`, and contact/wholesale forms to `POST /api/v1/public/inquiries`.

## 4. App-Managed Providers (Đồng bộ Catalog với `tm-hub` & `tm-platform`)

- `tm-admin` triển khai mô hình **App-Managed Providers** (lưu trực tiếp trong MongoDB `provider_configs`, mã hóa AES-256-GCM bằng `TM_PROVIDER_SECRET_KEY`, fallback về `.env.local` / `.env`).
- Danh mục [lib/providerCatalog.ts](../../lib/providerCatalog.ts) đã hỗ trợ đầy đủ **19 AI Providers** tương thích chuẩn `tm-hub/shared/ai-providers.ts` & `@tm-platform/tm-ai-client`, cùng **9 Infra Providers** (Cloudinary, Cloudflare R2, S3, Google, SMTP, Resend, Brevo, VAPID, TM-Hub IAM).
- Xem chi tiết tại [app-managed-providers.md](./app-managed-providers.md).

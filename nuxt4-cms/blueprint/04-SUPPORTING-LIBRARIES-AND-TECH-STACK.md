# 04 — Supporting Libraries & Tech Stack Migration Matrix

> **Source Reference (`nuxt4-cms`)**: `package.json`, `app/components/**`, `server/modules/*`, `server/services/*`, `shared/utils/*`.
>
> **Target Goal (`tm-admin`)**: Replace Vue/Nuxt-specific packages with React 19 / Next.js 15 App Router-compatible equivalents, integrate `@tuanmjnh/tm-*` platform packages cleanly, and eliminate unused or deprecated dependencies.

---

## 1. Complete Library Mapping (`nuxt4-cms` → `tm-admin`)

| Capability | `nuxt4-cms` Library & Observed Usage | Current `tm-admin` Status | Target Package (`tm-admin`) | Migration & Optimization Notes |
|---|---|---|---|---|
| **Framework & Runtime** | `nuxt ^4.6.2`, `vue ^3.5.44` | `next ^15.4.9`, `react ^19.2.1` | Keep Next.js 15 App Router + React 19 (Node runtime) | No `output: 'export'`; keep `server-only` boundary |
| **UI Component System** | `@nuxt/ui ^4.12.0`, `@iconify-json/*` | Radix UI (`dialog`, `dropdown-menu`, `popover`, `select`, `switch`, `tabs`, `tooltip`), `cva`, `lucide-react`, `sonner` | Keep Radix UI + `shadcn/ui` primitives + `lucide-react` + `sonner` | Strictly follow `tm-admin/AGENTS.md` |
| **Animations** | CSS / Nuxt transitions | `motion ^12.23.24` | Keep `motion` (`motion/react`) | Never add `transpilePackages: ['motion']` in `next.config.ts` |
| **Server State & Caching** | `@pinia/nuxt ^0.11.3` (23 stores) + 66 composables | Manual `useState` + `apiFetch` in `AdminWorkspace.tsx` | **`@tanstack/react-query` (`^5.x`)** | Eliminates the 22-API boot fetch; gives cursor infinite queries (`useInfiniteQuery`), SWR cache, optimistic mutations & cross-module invalidation |
| **Client Ephemeral State** | `pinia` + `pinia-plugin-persistedstate` | React `useState` | **`zustand` (`^5.x`)** | Use only for POS multi-tab cart/draft session and UI preferences (`viewMode`, `sidebarCollapsed`); never duplicate server entities |
| **Forms & Validation** | `UForm` + `zod ^4.6.7` (`shared/schemas/*.ts`) | `@hookform/resolvers ^5.2.1`, `zod ^4.6.7` (manual `useState` in views) | **`react-hook-form` (`^7.x`)** + `@hookform/resolvers/zod` + `zod ^4.6.7` | `@hookform/resolvers` is already installed in `tm-admin` — wire `react-hook-form` across all modals/slideovers |
| **Rich Text Editor** | `@tiptap/vue-3 ^3.32.0` (`app/components/editor/tiptap/*`) + `tinymce ^8.10.0` (`Tinymce.vue`) | Custom `contentEditable` + `execCommand` (`RichTextEditor.tsx`) | **`@tiptap/react` (`^3.x`)**, `@tiptap/pm`, `@tiptap/starter-kit`, `table`, `link`, `image`, `text-align`, `youtube`, `underline`, `placeholder` | Replace `document.execCommand` with TipTap v3 React + custom `MediaPickerModal` image/gallery node; lazy-load via `next/dynamic({ ssr: false })` |
| **HTML Sanitization** | Custom helpers | Regex-based `lib/sanitizeHtml.ts` | **`isomorphic-dompurify`** | Replace regex HTML stripping with parser-based DOMPurify on both client preview and server persistence |
| **Charts & Analytics** | `@unovis/vue ^1.7.1`, `@unovis/ts` (`dashboard/*Chart.vue`, `finance/{center,reports}.vue`) | Custom inline SVG / CSS bars | **`recharts`** (React 19 compatible) | Responsive dark/light tooltips, Revenue vs Profit area/bar charts, Category donut, Inventory valuation charts |
| **Drag & Drop + Trees** | `sortablejs ^1.15.7` (`gridList`, `media/Gallery`, `AddressList`, `BankAccounts`), `@he-tree/vue ^2.10.1` (`HeTreeMenu.vue`) | Custom pointer/button move in `TreeMenu.tsx` | **`@dnd-kit/core` + `@dnd-kit/sortable` + `@dnd-kit/utilities`** | Accessible keyboard + touch + pointer sorting for `MenuItem` nesting, `Media` gallery reordering, `Product` variant/image ordering, and `GridList` rows |
| **Barcode Generation** | `jsbarcode ^3.12.3` (`BarcodeGenerator.vue`) | Custom Code39 SVG (`lib/barcode.ts`) | **`jsbarcode`** (for CODE128/EAN13/CODE39) | Keep `lib/barcode.ts` lightweight fallback, add `jsbarcode` for retail EAN-13 & CODE128 compatibility |
| **QR Code Gen & Scan** | `easyqrcodejs ^4.6.2` (`QrcodeGenerator.vue`), `qrcode ^1.5.4` (`totp/setup.post.ts`), `vue-qrcode-reader ^5.7.3` (`Reader.vue`) | Not yet ported | **`qrcode`** (server/client PNG/SVG) + **`@zxing/browser`** (camera scan) | Enables POS barcode/QR scanning, IMEI/Serial scan during PO Receiving, and TOTP QR setup |
| **Print & Document PDF** | `print-js ^1.6.0` (`Invoice.vue`, `useQuotationExport.ts`) | `window.print()` CSS | **`react-to-print`** + Tailwind `@media print` sheets | Supports thermal 80mm POS receipts, A4 Invoices, A4 Quotations via `DocumentTemplate`, and Barcode label grids |
| **Excel / CSV Import-Export** | `exceljs ^4.4.0` (`shared/utils/helper.ts`, `useQuotationExport.ts`) | `lib/csvExport.ts`, `lib/csvImport.ts` | Keep CSV/JSON helpers + **`exceljs`** (dynamic `import('exceljs')` on demand) | Lazy-load `exceljs` only when user triggers `.xlsx` export/import |
| **JSON Editor** | `vanilla-jsoneditor ^3.13.0`, `json-editor-vue` (`JsonEditor.vue`) | Plain `<textarea>` | `@uiw/react-codemirror` (`@codemirror/lang-json`) | Only used in System Config / Raw Provider panels; lazy-load via `next/dynamic` |
| **2FA TOTP & Passkeys** | `otplib 13.5.0` (`server/modules/totp/*`), `@simplewebauthn/server 14.0.3` (`server/modules/webauthn/*`) | Not yet ported | **`otplib`**, **`@simplewebauthn/server`**, **`@simplewebauthn/browser`** | Server-only verification (`server/auth/totp.ts`, `server/auth/webauthn.ts`); browser Passkey ceremonies in Profile & Login |
| **Password & Crypto** | `bcrypt ^5.1.1`, `jsonwebtoken ^9.0.3`, Node `crypto` | Node `crypto` (`scrypt`, `timingSafeEqual`, HMAC-SHA256, AES-256-GCM) | **Keep Node `crypto` (`scrypt` + HMAC-SHA256 + AES-256-GCM)** + `bcryptjs` fallback | Zero native C++ build friction; `bcryptjs` only verifies legacy `nuxt4-cms` `$2a$`/`$2b$` hashes and re-hashes with `scrypt` on login |
| **Database & Validation** | `mongoose ^9.4.1`, `zod ^4.6.7` | `mongoose ^9.13.1`, `zod ^4.6.7` | Keep `mongoose ^9.13.1` + `zod ^4.6.7` | Strictly `server-only` for Mongoose |
| **Media Storage** | `cloudinary ^2.11.0` (`cloudinary.service.ts`), `@vercel/blob` (unused) | `server/media/storage.ts` + `ProviderConfig` | **`cloudinary`** (server SDK) + **`@aws-sdk/client-s3`** (S3 + Cloudflare R2) | Unify behind `server/media/storage.ts` driver interface (`local | cloudinary | r2 | s3`) |
| **Email & Messaging** | `GoogleGmailClient` (`shared/google/gmail.ts`), `web-push ^3.6.7` (`push.service.ts`), `firebase-admin ^13.8.0`, `firebase ^12.17.0` | `ProviderConfig` (`smtp`, `resend`, `brevo`, `vapid`, `google`) | **`nodemailer`** + native `fetch` (Resend/Brevo/Gmail REST) + **`web-push`** + optional `firebase-admin` | Keep `firebase-admin` optional/lazy-imported only when `FCM` provider is enabled |
| **Dates & Device Parsing** | `date-fns ^4.4.0`, `ua-parser-js ^2.0.10` (`shared/utils/ua.ts`) | Custom `formatDate` helpers | **`date-fns`** + **`ua-parser-js`** | Drive date/number formatting from `SystemConfig.dateTime`; use `ua-parser-js` for `UserSession` device labels |

---

## 2. `@tuanmjnh/tm-*` Shared Platform Packages Integration

`tm-admin/package.json` depends on 8 packages from `tm-platform`:

| Package | Version | Intended Responsibility in `tm-admin` |
|---|---|---|
| `@tuanmjnh/tm-core` | `^0.5.0` | Shared core domain helpers, error/result primitives |
| `@tuanmjnh/tm-types` | `^0.2.0` | Shared DTOs, API contract types, pagination types between `tm-admin` and `tm-site` |
| `@tuanmjnh/tm-validators` | `^0.3.0` | Shared Zod v4 validation primitives (slug, phone, email, SKU, localized map) |
| `@tuanmjnh/tm-utils` | `^0.1.1` | Pure formatting, slugify, safe string/currency utilities (browser & server safe) |
| `@tuanmjnh/tm-mongo` | `^0.1.1` | `createMongoConnectionManager` pooling & health check helpers (server-only) |
| `@tuanmjnh/tm-auth` | `^0.1.0` | TM-Hub SSO token exchange, signature & permission helpers (server-only) |
| `@tuanmjnh/tm-ai-client` | `^0.5.0` | Unified runtime client for the 19 AI providers (`ProviderConfig`) |
| `@tuanmjnh/tm-storage` | `^0.1.0` | Unified media storage driver abstractions (`Cloudinary`, `R2`, `S3`) |

---

## 3. Dependency Hygiene & Bundle Rules

1. **Do Not Carry Over Unused `nuxt4-cms` Dependencies**: Verified unused in `nuxt4-cms` source (`@vercel/blob`, `tiptap-extension-code-block-shiki`, `@google-cloud/firestore` standalone) or Nuxt-specific (`nuxt-csurf`, `nuxt-og-image`, `@nuxtjs/device`, `@vite-pwa/nuxt`).
2. **Dynamic Code-Splitting (`next/dynamic`)**: Heavy client libraries (`@tiptap/react`, `recharts`, `exceljs`, `@zxing/browser`, `@codemirror/lang-json`) MUST be dynamically imported inside modal/tab subcomponents with `ssr: false`.
3. **Boundary Enforcement**: Run `pnpm run check:boundary` on every PR to verify zero server-only packages (`mongoose`, `otplib`, `@simplewebauthn/server`, `web-push`, `nodemailer`, `cloudinary`) leak into the client bundle.

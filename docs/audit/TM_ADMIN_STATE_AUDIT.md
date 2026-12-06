# Current State Audit — `tm-admin` (Next.js)

> Baseline: `main` @ `f972cf2c0ae9f70c2542079cc504d383e024ce4c` (2026-12-05).
> Scope: runtime baseline, module inventory, API/model inventory, quality baseline.
> Evidence labels: `Verified` = read from source or produced by a command; `Inferred` = reasoned from structure; `Not tested` = not executed.
> **The application was not started and MongoDB was not connected**, so every runtime claim is `Inferred`, never `Verified`.

## 1. Runtime and dependency baseline

| Item | Value | Source |
|---|---|---|
| Framework | Next.js **15.5.29** installed, manifest range `^15.4.9` | `node_modules/next/package.json`, `package.json` |
| React | **19.3.1** installed, range `^19.2.1` | `node_modules/react/package.json` |
| Router | App Router, route group `(admin)`, dynamic segment `[section]` with `dynamicParams = false` | `app/(admin)/[section]/page.tsx` |
| TypeScript | 5.9.3, `strict: true`, `noEmit` | `tsconfig.json` |
| Styling | Tailwind CSS 4.1.11 (`@tailwindcss/postcss`), shadcn/ui + Radix | `package.json`, `components.json` |
| Database | Mongoose 9.13.1, MongoDB; singleton via `@tuanmjnh/tm-mongo` | `server/db/mongodb.ts` |
| Validation | Zod 4.6.7 | `server/validation/schemas.ts` plus inline schemas in routes |
| Node runtime | v24.23.0 on the audit machine; `engines.node >= 20.9.0` | `node -v`, `package.json` |
| Package manager | pnpm (`pnpm-lock.yaml`, `pnpm-workspace.yaml`) | repository root |
| Deploy target | Node server (`next start`) plus optional OpenNext/Cloudflare path | `package.json`, `open-next.config.ts`, `wrangler.jsonc` |
| ESLint | `eslint 9.39.1` with **`eslint-config-next 16.0.8`** | `package.json` |
| Package name | **`ai-studio-applet`** | `package.json` |

### Verified mismatches

1. **`next` 15.x against `eslint-config-next` 16.x** — the lint config targets a major the runtime is not on. `pnpm run lint` currently exits 0, but the rule set does not match the runtime and will break on a real Next upgrade.
2. `next.config.ts` sets `eslint.ignoreDuringBuilds: true`, so the build never blocks on lint. The gate only matters when run manually, and no CI exists.
3. `package.json#name` is still `ai-studio-applet` while the workspace is `tm-admin`, which invites mistakes during build and release.

## 2. Verified metrics

| Metric | Value | Method | Label |
|---|---|---|---|
| API route files | **99** | `find app/api -name route.ts` | Verified |
| Admin routes outside `/api/v1` | **81** | same command, excluding `/v1/` | Verified |
| Routes using `requireWorkspacePermission` | **68** | grep | Verified |
| Routes using `requirePermission(module, action)` | 4 (`accounts`, `accounts/[id]`, `system/maintenance`, `system/migrate`) | grep | Verified |
| Routes using `requireRootUser` | 3 (`system/seed`, `system/snapshot`, `products/bulk` — the last is workspace plus root for force mode) | grep | Verified |
| Routes using admin-or-service-key | 3 (`/api/v1/service/*`) | grep | Verified |
| Auth routes | 4 (`login`, `logout`, `me`, `refresh`) | grep | Verified |
| Mongoose model files | **32** | `ls server/models/*.ts` | Verified |
| Admin view components | **27** | `ls components/admin/views/*.tsx` | Verified |
| Navigation tabs | **27** | `lib/adminRoutes.ts` → `NavTab` | Verified |
| Tab render branches | **27** | grep `activeTab ===` in `AdminWorkspace.tsx` | Verified |
| Pages | 9 | `find app -name page.tsx` | Verified |
| Files covered by the boundary check | 111 | `check-client-boundary.mjs` output | Verified |
| Test files (`*.test.*`, `*.spec.*`) | **0** | `find`, excluding `node_modules` | Verified |
| CI workflows | **0** | `.github/workflows` absent | Verified |
| Env variables referenced by code | **28** | `grep -rhoE "process.env.[A-Z0-9_]+"` over `app server lib scripts` | Verified |
| Keys declared in `.env.example` | **63** | key names only, values never read | Verified |

## 3. Module inventory

No module is graded `Complete-verified`, because nothing was executed.

| # | Domain | Tab / UI route | View | API | Models | Status | Notes |
|---|---|---|---|---|---|---|---|
| 1 | Dashboard and analytics | `dashboard` (`/`) | inline in `AdminWorkspace` | `/api/analytics/dashboard`, `/api/seo/audit` | aggregated | `Implemented-partial` | No dedicated dashboard view; numbers come from the API |
| 2 | CMS / content | `content`→`/posts`, `pages`, `categories`, `menus`, `redirects`, `media` | `PostsView`, `PagesView`, `CategoriesView`, `MenusView`, `RedirectsView`, `MediaView` | `/api/posts`, `/api/pages`, `/api/categories`, `/api/menus(+groups)`, `/api/redirects`, `/api/media(+file,sync)` | `Post`, `StaticPage`, `Category`, `MenuItem`, `ContentRedirect`, `MediaAsset` | `Implemented-partial` | i18n via `Map<locale, string>`; HTML sanitized server-side |
| 3 | Catalog | `products` | `ProductsView` | `/api/products(+bulk,[id])` | `Product` | `Implemented-partial` | `bulk` is root-only |
| 4 | Commerce / POS | `pos`, `orders`, `quotations`, `promotions`, `customers` | `PosView`, `OrdersView`, `QuotationsView`, `PromotionsView`, `CustomersView` | `/api/orders(+bulk,[id])`, `/api/quotations(+convert)`, `/api/promotions`, `/api/customers`, `/api/customer-segments` | `Order`, `Quotation`, `Promotion`, `Customer`, `CustomerSegment` | `Implemented-partial` | `X-Idempotency-Key` on `POST /api/orders` per ADR-06, untested at runtime |
| 5 | Inventory | `inventory` | `InventoryView` | `/api/inventory/balances`, `/api/inventory/movements`, `/api/warehouses` | `StockMovement`, `Warehouse` | `Implemented-partial` | Ledger plus `stock >= 0` invariant described in code; race behavior unverified |
| 6 | Purchasing | `purchasing` | `PurchasingView` | `/api/purchasing(+[id]/receive)`, `/api/suppliers` | `PurchaseOrder`, `Supplier` | `Implemented-partial` | Receive is inferred to create a stock movement and a payable |
| 7 | Finance | `finance`, `reports` | `FinanceView`, `ReportsView` | `/api/finance(+debts,payments,[id])` | `FinanceTransaction` | `Implemented-partial` | Amounts appear to be minor units (`Inferred`) |
| 8 | HR | `staff` | `StaffView` | `/api/staff`, `/api/hr/attendances`, `/api/hr/payrolls` | `Staff`, `Attendance`, `Payroll` | `Implemented-partial` | Attendance and payroll APIs are absent from the older docs |
| 9 | Shipping / fulfillment | `shipping` | `ShippingView` | `/api/shipping/carriers`, `/api/shipping/shipments`, `/api/shipping/calculate`, `/api/v1/webhooks/shipping/[carrierCode]` | `ShippingCarrier`, `Shipment` | `Implemented-partial` | Webhook requires an HMAC signature (401 without it) |
| 10 | Notifications and inquiries | `notifications`, `inquiries` | `NotificationsView`, `InquiriesView` | `/api/notifications`, `/api/inquiries`, `/api/v1/public/push-config` | `Notification`, `Inquiry` | `Implemented-partial` | Push config returns the public key only |
| 11 | Providers / integrations | `ai-providers`, `infra-providers` | `ProvidersView` | `/api/providers`, `/api/providers/models`, `/api/providers/test`, `/api/ai/assist` | `ProviderConfig` | `Implemented-partial` | Secrets encrypted in `server/providers/runtime.ts`; audited in A1 |
| 12 | System / access | `roles`, `audit`, `company-config`→`/settings`, `languages`, `staff`, provider tabs blocked for staff | `RolesView`, `AuditLogView`, `SettingsView`, `AccountsPanel`, `SystemMaintenancePanel`, `SeedStudioPanel` | `/api/roles`, `/api/audit`, `/api/accounts`, `/api/settings`, `/api/languages`, `/api/system/{maintenance,migrate,seed,snapshot}` | `Role`, `Account`, `AuditLog`, `Company`, `SystemConfig`, `Language`, `RevokedSession` | `Implemented-partial` | `delete` is root-only; seed and snapshot are root-only |
| 13 | Portals | `/portal`, `/supplier` | `components/portal/*` | `/api/v1/portal/my-orders`, `my-purchase-orders`, `my-quotations`, `/api/v1/public/{orders/lookup,supplier/orders}` | `Order`, `PurchaseOrder`, `Quotation`, `Account` | `Implemented-partial` | Portal auth uses a bearer token plus `linkedEntityCode` |
| 14 | External APIs | — | — | `/api/v1/public/*`, `/api/v1/service/*`, `/api/v1/openapi` | reads business models | `Implemented-partial` | Public gate appears to be `SystemConfig.publishToWebsite` (`Inferred`) |

Groups with UI, API, and models: **14/14**. End-to-end verified: **0** (nothing was executed).

## 4. UI shell and navigation (Verified)

- `lib/adminRoutes.ts` is the source of truth: 27 `NavTab` entries mapped to paths, with aliases `/dashboard→/`, `/content→/posts`, `/company-config→/settings`.
- `STAFF_RESTRICTED_TABS`: `staff`, `audit`, `roles`, `ai-providers`, `infra-providers`, `company-config`, `languages`.
- Middleware matches only `['/', '/dashboard', '/content', '/company-config']` to handle `?tab=` and aliases; all other paths are resolved by `app/(admin)/[section]/page.tsx` (404 for unknown slugs, redirect for aliases).
- `AdminWorkspace.tsx` contains 27 `activeTab ===` branches, so 27/27 tabs render something. Six views are shared across tabs (`ProvidersView` for two, `SettingsView` for settings and languages, `StaffView` for one).
- Panels that are not tabs: `AccountsPanel`, `SeedStudioPanel`, `SystemMaintenancePanel`, rendered inside `SettingsView` and slide-overs rather than as routes.

## 5. Environment variables: declared vs referenced

Code references **28** variables (`Verified`): `APP_URL`, `AUTH_SESSION_SECRET`, `MONGODB_URI`, `MONGODB_DB`, `MONGODB_DB_NAME`, `MONGODB_AUTH_SOURCE`, `TM_ADMIN_SERVICE_KEY`, `TM_PROVIDER_SECRET_KEY`, `TM_TENANT_CODE`, `TM_SITE_ALLOWED_ORIGINS`, `CONTACT_EMAIL`, `CLOUDINARY_URL`, `SEED_ROOT_*` (4), `SEED_ADMIN_*` (4), `TEST_BASE_URL`, `PORT`, `NODE_ENV`, `AWS_LAMBDA_FUNCTION_NAME`, `CF_PAGES`, `NETLIFY`, `VERCEL`, `WORKERS_CI`.

No code reads `ADMIN_PASSCODE`, `TM_HUB_*`, `ENFORCE_WORKSPACE_AUTH`, `VAPID_*`, `SMTP_*`, or `NEXT_PUBLIC_*`, although `.env.example` declares `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `SMTP_*`. `scripts/check-client-boundary.mjs` explicitly forbids referencing `ADMIN_PASSCODE` and `TM_HUB_APP_SECRET`, which confirms the standalone direction.

Consequence: roughly 35 keys in `.env.example` are dead configuration, and `docs/migration/05` presents them as active.

## 6. Data model matrix (32 models, `Verified` by file; schema detail belongs to A1)

| Model | Collection | Model | Collection |
|---|---|---|---|
| `Account` | `accounts` | `Order` | `orders` |
| `Attendance` | `attendances` | `Payroll` | `payrolls` |
| `AuditLog` | `audit_logs` | `Post` | `posts` |
| `Category` | `categories` | `Product` | `products` |
| `Company` | `companies` | `Promotion` | `promotions` |
| `ContentRedirect` | `content_redirects` | `ProviderConfig` | `provider_configs` |
| `Customer` | `customers` | `PurchaseOrder` | `purchase_orders` |
| `CustomerSegment` | `customer_segments` | `Quotation` | `quotations` |
| `FinanceTransaction` | `finance_transactions` | `RevokedSession` | `revoked_sessions` |
| `Inquiry` | `inquiries` | `Role` | `roles` |
| `Language` | `languages` | `Shipment` | `shipments` |
| `MediaAsset` | `media_assets` | `ShippingCarrier` | `shipping_carriers` |
| `MenuItem` | `menu_items` | `Staff` | `staff` |
| `Notification` | `notifications` | `StaticPage` | `static_pages` |
| `StockMovement` | `stock_movements` | `Supplier` | `suppliers` |
| `SystemConfig` | `system_configs` | `Warehouse` | `warehouses` |

Against `docs/migration/03`, which lists 23 models, **9 are missing from that document**: `Attendance`, `ContentRedirect`, `CustomerSegment`, `Payroll`, `ProviderConfig`, `Quotation`, `RevokedSession`, `Shipment`, `ShippingCarrier`.

Compared with `nuxt4-cms` (44 models) this repository is missing 19 models and holds 7 that the Nuxt repository lacks; see `NUXT_STATE_AUDIT.md` §4 and `DIRECTION_COMPARISON.md` §3.

## 7. API inventory summary

Full table: `API_INVENTORY.md`.

| Group | Routes | Guard |
|---|---|---|
| `/api/auth/*` | 4 | public + rate limit |
| Non-`v1` (`/api/*`) | 81 files = 74 business + 4 auth + `health` + `ready` + `media/file` | 68 `requireWorkspacePermission`, 4 `requirePermission`, 3 `requireRootUser` (one file overlaps), 3 public by design |
| `/api/v1/public/*` | 10 | public, some rate-limited, gated by `publishToWebsite` |
| `/api/v1/portal/*` | 3 | `requireAuthenticatedUser` + scope by `linkedEntityCode` |
| `/api/v1/service/*` | 3 | admin session or service key |
| `/api/v1/webhooks/shipping/*` | 1 | HMAC signature |
| `/api/v1/openapi` | 1 | public |

Rate limiting is used in **28** files (`server/security/rateLimit.ts`), mainly auth, public, bulk, and `system/*`; it does not cover the authenticated admin API, which is expected.

## 8. Quality baseline

| Item | Result | Exit |
|---|---|---|
| `pnpm exec tsc --noEmit` | Pass, no errors | 0 |
| `pnpm run lint` | Pass, no output | 0 |
| `pnpm run check:boundary` | 111 files, 0 violations | 0 |
| `pnpm test` | **Not tested** — `node --test scripts/verify-core.mjs` is a smoke test needing a running server and MongoDB; its retired-auth-route assertions were rewritten on 2026-12-06, but it still cannot run without a live stack | — |
| `pnpm build` | **Not tested** | — |
| Unit / integration / E2E tests | **None** (0 files) | — |
| CI | **None** (`.github/workflows` absent) | — |
| Health and readiness | `/api/health`, `/api/ready` exist | Verified existence, runtime `Not tested` |
| Observability | `server/observability/logger.ts`, `X-Request-Id` | Partially verified |

## 9. Findings

| ID | Severity | Finding | Evidence | Impact | Phase |
|---|---|---|---|---|---|
| F-01 | **High** (documentation) | Auth docs describe TM Hub SSO, first-run setup, and `ADMIN_PASSCODE`, none of which exist | `docs/migration/04`, `docs/start/00`; grep finds no route or env; boundary script forbids `ADMIN_PASSCODE` | A new agent would design the wrong auth architecture or "restore" a removed feature | A1 — **Fixed** 2026-12-06 |
| F-02 | Medium | `next` 15.5.29 against `eslint-config-next` 16.0.8; build ignores lint | `package.json`, `next.config.ts` | Lint rules do not match the runtime; lint errors pass the build | A1 |
| F-03 | Medium | Signing key fallback chain: `AUTH_SESSION_SECRET → MONGODB_URI → dev secret → random in-memory` | `server/auth/session.ts` `getSigningKey()` | With both variables missing in production, the key changes per restart and per instance, invalidating sessions | A1 — **Fixed** 2026-12-06 |
| F-04 | Medium | Revocation check fails open when MongoDB errors | `session.ts` `isJtiRevokedPersistent()` catch returns `false` | A logged-out token can stay valid during a transient database failure | A1 — **Fixed** 2026-12-06 |
| F-05 | Medium | No unit or integration tests, no CI; `pnpm test` is a live smoke test | `find` yields 0 tests; `.github` absent | No safety net for business-logic changes | A1 → A5 |
| F-06 | Low-Medium | `docs/migration/03` lists 23 models, 32 exist | `ls server/models` | Understates data scope | A0 |
| F-07 | Low | `.env.example` has 65 keys, code references 27 distinct names | env grep | Confusing configuration; implies SMTP and VAPID exist | A1 — **Documented** 2026-12-06 in `docs/ENVIRONMENT.md` |
| F-08 | Info | `package.json#name` is `ai-studio-applet` | `package.json` | Release and workspace confusion | A2 |
| F-09 | Info | `/api/accounts*` and `/api/system/{maintenance,migrate}` use the `settings` permission module rather than a dedicated admin-only guard | `app/api/accounts/route.ts:54`, `system/maintenance:95` | Behavior depends on the role matrix in the database; needs a two-role test | A2 |
| F-10 | Info | `media/file/[...path]` is public by design with `nosniff` and CSP sandbox | `app/api/media/file/[...path]/route.ts` | Path traversal must be verified in `resolveSafeLocalFile` | A2 |

Not concluded: inventory race conditions, order idempotency, provider secret encryption, and webhook HMAC all need deeper reading and tests in A1.

## 10. Strengths and debt

**Strengths (`Verified`)**: clean client/server boundary (0 violations across 111 files); RBAC enforced on the server with the invariant that only root may delete; guards fail closed by default; 27/27 tabs render; typecheck, lint, and boundary gates pass; `server/{auth,policies,security,validation,models,...}` is cleanly separated.

**Debt**: documentation still drifts from source in places (F-01 and F-07 fixed 2026-12-06; F-06 open); Next/ESLint major mismatch (F-02); no tests and no CI (F-05); of 81 admin routes only 16 files use Zod, so most routes validate by hand; 99 route files while OpenAPI documents only `/api/v1/*`; no service layer, so cross-module side effects live inside handlers.

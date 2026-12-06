# Current State Audit — `nuxt4-cms`

> Baseline commit: `fabe4aa4124d91ce03e1d77db9f0da8c71dd5e3f`
> Audit date: 2026-12-05
> Working tree at audit time: clean
> Runtime evidence: none (application not started, no database connection, no API call)
> Canonical location: `tm-admin/docs/audit/NUXT_STATE_AUDIT.md`. The copy under `nuxt4-cms/docs/audit/` was removed and replaced with a pointer to this folder.
> Evidence for the model comparison against this repository is in `DIRECTION_COMPARISON.md` §3.
> Terminology note (2026-12-06): this audit was written under `D0 = A`, so it calls `tm-admin` "the donor". `D0 = B` reversed that; read "donor" as "`tm-admin`", which is the working repository, and "this repository" as `nuxt4-cms`, now a read-only reference. Findings and numbers are unchanged.

## 1. Baseline

| Item | Value | Label |
|---|---|---|
| Branch | `main` | Verified |
| HEAD | `fabe4aa` — "feat: add shipping management features, database models, and architecture documentation" | Verified |
| Package name / version | `nuxt4-cms` `1.3.2` | Verified |
| Working tree | clean (`git status --porcelain -uall` empty) | Verified |
| Node used for tooling | v24.x via pnpm | Verified |

## 2. Regenerated metrics

Every number below comes from a command run at the baseline commit.

| Metric | Value | Command |
|---|---|---|
| Nitro API handlers (`.ts` under `server/api`) | **369** | `find server/api -name '*.ts' \| wc -l` |
| — `server/api/auth` | 24 | same, scoped |
| — `server/api/v1` | 345 | same, scoped |
| — `v1/admin` | 307 | same, scoped |
| — `v1/customer` | 18 | same, scoped |
| — `v1/notify` | 6 | same, scoped |
| — `v1/public` | 8 | same, scoped |
| — `v1/root` | 4 | same, scoped |
| — `v1/supplier` | 2 | same, scoped |
| — `v1/system` | 0 (empty directory) | same, scoped |
| Model files under `server/models` | **45** (44 models + `Schemas.ts`) | `ls server/models/*.ts \| wc -l` |
| Services under `server/services` | **29** | `ls server/services/*.ts \| wc -l` |
| Server modules | **3** (`shipping`, `totp`, `webauthn`) | `ls -d server/modules/*/` |
| Pages | **94** | `find app/pages -name '*.vue' \| wc -l` |
| Components | **201** | `find app/components -name '*.vue' \| wc -l` |
| Composables | **68** | `find app/composables -name '*.ts' \| wc -l` |
| Pinia stores | **23** | `find app/stores -name '*.ts' \| wc -l` |
| Lines in `server/` + `app/` (`.ts`, `.vue`) | **67,035** | `find server app -type f \( -name '*.ts' -o -name '*.vue' \) \| xargs wc -l \| tail -1` |
| `process.env.*` names referenced | **44** | `grep -rho 'process\.env\.[A-Z0-9_]*' server app nuxt.config.ts \| sort -u \| wc -l` |
| Keys declared in `.env.example` | **41** | `grep -c '^[A-Z0-9_]*=' .env.example` |
| Test files (`*.test.*`, `*.spec.*`) | **0** | `find` excluding `node_modules`, `.nuxt` |
| CI workflows | **0** (no `.github/workflows`) | `ls .github/workflows` |

Key dependency versions (`package.json`, Verified): `nuxt ^4.6.2`, `vue ^3.5.44`, `mongoose ^9.4.1`, `zod ^4.6.7`, `tailwindcss ^4.3.3`, `typescript ^5.9.3`, `@tiptap/vue-3 ^3.32.0`, `otplib 13.5.0`, `@simplewebauthn/server 14.0.3`, `@pinia/nuxt ^0.11.3`, `pinia-plugin-persistedstate 4.7.1`.

## 3. API surface

Structure is two namespaces: legacy `server/api/auth` and versioned `server/api/v1/<audience>/...`.

| Namespace | Handlers | Enforcement |
|---|---|---|
| `/api/v1/admin/*` | 307 | Global middleware + RBAC `userService.hasPermission(path, method, permissions)` |
| `/api/v1/customer/*` | 18 | Global middleware (token required) |
| `/api/v1/supplier/*` | 2 | Global middleware + `supplierId` check + permission check |
| `/api/v1/root/*` | 4 | Global middleware + `isRoot` check |
| `/api/v1/notify/*` | 6 | Global middleware |
| `/api/v1/public/*` | 8 | Not matched by middleware prefix test → public by omission |
| `/api/auth/*` | 24 | Mixed; login/register/refresh/logout/TOTP/passkey login paths skip auth |

`server/api/v1/system/` exists with zero handler files. `Verified`: dead prefix, no route served.

Public surface under `server/api/v1/public/`: `commerce`, `company`, `data`, `icons`, `menus`, `resolve`, `shipping`, `system`. These are the closest existing analogue to the TM-Site contract described in `docs/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` §6.

## 4. Model inventory (44 models)

Domain grouping with the nearest `tm-admin` (Next.js) counterpart. "None" means no equivalent model exists in `tm-admin`.

| Domain | Models | Next.js counterpart |
|---|---|---|
| Identity / access | `User`, `Role`, `SystemRoute`, `UserSession`, `WebAuthnCredential` | `Account`, `Role`, `RevokedSession`; **none** for `SystemRoute`, `UserSession`, `WebAuthnCredential` |
| People | `Customer`, `CustomerSegment`, `StaffProfile`, `Supplier`, `Attendance`, `Payroll`, `SalaryConfig` | `Customer`, `CustomerSegment`, `Staff`, `Supplier`, `Attendance`, `Payroll`; **none** for `SalaryConfig` |
| Catalog | `Item`, `ItemCategory`, `Attribute`, `Option`, `Keywords`, `Media` | `Product`, `Category`, `MediaAsset`; **none** for `Attribute`, `Option`, `Keywords` |
| Content | `Content`, `ContentCategory`, `Menu`, `MenuItem`, `Redirect` | `Post`, `Category`, `MenuItem`, `ContentRedirect`; **none** for nested `Menu` |
| Commerce | `Order`, `Cart`, `Quotation`, `PurchaseOrder`, `Payment`, `PaymentTransaction` | `Order`, `Quotation`, `PurchaseOrder`, `FinanceTransaction` (partial); **none** for `Cart`, `Payment` split |
| Inventory | `Warehouse`, `Inventory`, `InventoryTransaction`, `ItemSerial` | `Warehouse`, `StockMovement`; **none** for materialized `Inventory`, `InventoryTransaction`, `ItemSerial` |
| Finance | `Payment`, `PaymentTransaction`, `SalaryConfig` | `FinanceTransaction` |
| Shipping | `Shipment`, `ShippingCarrier` | `Shipment`, `ShippingCarrier` |
| System | `Company`, `SystemConfig`, `SystemData`, `Counter`, `History`, `Notification`, `NotificationTask`, `Connect`, `DocumentTemplate` | `Company`, `SystemConfig`, `AuditLog` (≈`History`), `Notification`; **none** for `SystemData`, `Counter`, `NotificationTask`, `Connect`, `DocumentTemplate` |

Models with no counterpart in `tm-admin`, counted from the table: `SystemRoute`, `UserSession`, `WebAuthnCredential`, `SalaryConfig`, `Attribute`, `Option`, `Keywords`, `Menu` (hierarchical), `Cart`, `Payment`, `PaymentTransaction`, `Inventory`, `InventoryTransaction`, `ItemSerial`, `SystemData`, `Counter`, `NotificationTask`, `Connect`, `DocumentTemplate` — **19**.

Models present only in `tm-admin`: `Inquiry`, `Promotion`, `ProviderConfig`, `RevokedSession`, `StockMovement`, `Language`, `StaticPage` — **7**.

`Partially verified`: the mapping above is name-based. Model files were listed, not read, and no field-level comparison was performed in A0. Field-level audits belong to A1/A2.

## 5. Authentication and authorization architecture

`server/middleware/1.auth.ts` is the single enforcement point.

Mechanism (Verified by reading `server/middleware/1.auth.ts`):

1. Path classification by prefix: `admin`, `root`, `customer`, `supplier`, `notify`, `auth`. Any other path returns early → unauthenticated handling.
2. A development bypass: when `NODE_ENV === 'development'` and the path contains `/seed/` under `/api/v1/root`, `event.context.user` is set to `{ userId: 'system-seed', isRoot: true, type: 'system' }` with no credential.
3. Access token read from `Authorization: Bearer` or cookie `auth_token`.
4. Session validity via `UserSession.findById(sessionId).select('isActive')`, cached 60s in `sessionStatusCache`.
5. Account state: `isActive` false → 403 `error.account_locked`.
6. Permissions derived from `role.allowedRoutes[].permissions`, deduplicated.
7. Admin routes: non-root users need `userService.hasPermission(path, method, permissions)`.
8. Root routes: `isRoot` required.
9. Supplier routes: `supplierId` required, plus permission check for non-root.

Consequences worth recording:

- Authorization is centralized. A handler does not opt in; it inherits enforcement from its path prefix. This is the inverse of the donor repository, where 68 route handlers call `requireWorkspacePermission` individually.
- Any new route registered outside the recognized prefixes is unauthenticated by omission. The `v1/public/*` surface is public for exactly this reason.
- `grep -rc 'requirePermission|checkRoutePermission|hasPermission' server/api` returns 0 — there is no per-route guard to forget. `hasPermission` appears 7 times, all inside middleware and `user.service.ts`.

`Not tested`: token issuance, refresh rotation, cookie flags, TOTP and passkey flows were not executed. `Partially verified` at source level only.

## 6. Quality baseline (red)

> Snapshot at `fabe4aa`. Status 2026-12-06: `N-01` and `N-02` are resolved — `pnpm run lint` and `pnpm run typecheck` both exit 0, and `.github/workflows/ci.yml` runs them. `N-03` (no automated tests) is still open. See `AUDIT_EXECUTION_LOG.md` Entry 004.

| Gate | Command | Result |
|---|---|---|
| Lint | `pnpm run lint` (`eslint .`) | **FAIL** — exit 1, 110 errors, 0 warnings |
| Typecheck | `pnpm run typecheck` (`nuxt typecheck`) | **FAIL** — exit 2, **34** `error TS####` |
| Unit/integration tests | — | none exist |
| CI | — | none configured |
| Build | `pnpm run build` | not run (out of A0 scope; slow, and no runtime verification requested) |

Lint error distribution (Verified):

| Rule | Count |
|---|---|
| `@stylistic/semi` | 60 |
| `@stylistic/no-trailing-spaces` | 22 |
| `no-useless-assignment` | 16 |
| `no-undef` | 9 |
| `@stylistic/no-multiple-empty-lines` | 2 |
| `vue/multiline-html-element-content-newline` | 1 |

Representative typecheck errors (Verified, truncated list — full output in the execution log session):

- `server/api/auth/profile/fcm-token.post.ts` — `addFcmToken` does not exist on `userService`.
- `server/api/v1/admin/content/pages/index.get.ts`, `.../posts/index.get.ts` — `category_ids` not in `ContentFilterOptions`.
- `server/api/v1/admin/settings/connect/[id]/token.get.ts` — 8 × `TS18047` "possibly null".
- `server/api/v1/admin/system/routes/[id]/index.put.ts` — `TS2554` expected 1 argument, got 7.
- `server/api/v1/customer/cart/index.post.ts` — `TS2532` possibly undefined.
- `server/api/v1/customer/orders/index.get.ts` — `TS2532`.

Implication: the repository has no working automated gate today, and its type surface does not currently describe its own code. Fixing these is prerequisite work for any phase that promises "build/typecheck/lint pass".

## 7. Environment variables

44 names are referenced in code, 41 are declared in `.env.example`.

Referenced but not documented (Verified, names only — no values read):

- `CONFIG_ENCRYPTION_KEY` — used by provider/connect configuration encryption.
- `BUILD` — build-time switch.
- `PRERENDER` — prerender switch.

`Partially verified`: three documented names may be consumed outside the scanned paths (`scripts/`, `i18n.config.ts` were not included in the grep).

## 8. Documentation drift at `fabe4aa`

| Source | Pages | Components | Composables | Models | Services |
|---|---|---|---|---|---|
| `README.md` | 87 | 189 | 62 | 40 | 27 |
| `docs/ARCHITECTURE.md` | 94 | 193 | 66 | 43 | 29 |
| `docs/blueprint/` | 94 | 193 | 66 | 44 | 29 |
| `docs/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` | cites both above as unresolved drift | | | | |
| **Measured** | **94** | **201** | **68** | **44** (+`Schemas.ts`) | **29** |

Additional drift:

- `docs/INDEX.md` header says "Last verified against code: 2026-10-19" while its own standards section says every file starts with `2026-09-27`.
- `docs/INDEX.md` records `docs/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` as "Target architecture for modular TM-Admin and TM-Site API integration" — that document is a proposal; the index line is accurate, but a reader may mistake it for implemented state. The document itself states this in its header.
- `docs/blueprint/` describes 364 handlers; 369 exist.

## 9. Findings

| ID | Severity | Finding | Evidence | Phase to resolve |
|---|---|---|---|---|
| `N-01` | High | Typecheck fails with 34 errors; no gate prevents regression | `pnpm run typecheck` exit 2 | Pre-A1 |
| `N-02` | High | Lint fails with 110 errors, 85 auto-fixable | `pnpm run lint` exit 1 | Pre-A1 |
| `N-03` | High | No automated tests and no CI in the repository | 0 test files, no `.github/workflows` | A5 |
| `N-04` | Medium | Development seed bypass grants synthetic root identity when `NODE_ENV=development` and path contains `/seed/` | `server/middleware/1.auth.ts` lines 17–23 | A1 |
| `N-05` | Medium | Authorization is prefix-based only; a route outside known prefixes is unauthenticated by omission | middleware prefix list; `v1/public/*` public by omission | A1/A2 |
| `N-06` | Medium | `CONFIG_ENCRYPTION_KEY` is required by code but absent from `.env.example` | §7 | Pre-A1 |
| `N-07` | Low | `server/api/v1/system/` is an empty directory; prefix serves nothing | §2 | A2 |
| `N-08` | Low | Documentation counts are stale in three separate documents | §8 | A0 follow-up |
| `N-09` | Info | Three domains are already isolated as `server/modules/*` — the natural seed for a module registry | `server/modules/{shipping,totp,webauthn}` | A2 |
| `N-10` | Medium | No runtime evidence exists for any documented behavior in this repository | no app run, no DB, no API call | A1 |

## 10. Coverage limits

- Not connected to MongoDB; no collection, index, or data volume was inspected.
- Application not started; SPA/Nitro integration, SSR flags, PWA, and caching are `Unknown`.
- No API endpoint was called, including `/api/v1/public/*`.
- External integrations (Cloudinary, Google, Firebase, VAPID/web-push, shipping carriers) were not exercised.
- No dependency audit (`pnpm audit`) or license review was performed.
- Field-level model semantics, indexes, and invariants were not audited in A0.

# Direction Comparison — Nuxt-first vs Next-first

> Decision input for `OWNER_DECISIONS.md` D0
> Baseline: `nuxt4-cms` `fabe4aa`, `tm-admin` `f972cf2`
> Date: 2026-12-05
> Both repositories were measured, not assumed. No application was run in either repository.

## 1. The two directions

**Nuxt-first** — `nuxt4-cms` remains TM-Admin. The Next.js repository `D:\Applications\tm-admin` is not a target for parity work; it is a donor of specific designs. TM-Site is built separately as a BFF consuming versioned public APIs, as described in `docs/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` §3–§7. Chosen by the owner on 2026-12-05 (`D0 = A`).

**Next-first** — `tm-admin` (Next.js 15 App Router) becomes TM-Admin, and `nuxt4-cms` is ported into it phase by phase, as described in `docs/blueprint/00-MASTER-BLUEPRINT-INDEX.md` §4.

The two directions are mutually exclusive for planning purposes: they define different products as the system of record.

## 2. Measured comparison

| Dimension | `nuxt4-cms` (Nuxt-first foundation) | `tm-admin` (Next-first target) | Evidence |
|---|---|---|---|
| API handlers | **369** | **99** route handlers (81 non-`v1`, 18 `v1`) | `find` + `wc -l` in both repos |
| Models | **44** (+`Schemas.ts`) | **32** | `ls server/models/*.ts` |
| Models with no counterpart on the other side | 19 | 7 | `NUXT_STATE_AUDIT.md` §4, `DIRECTION_COMPARISON.md` §3 |
| Business service layer | **29** services + 3 modules | **none**; logic inside route handlers | `ls server/services`, `find app/api -name route.ts` |
| Pages / views | 94 pages, 201 components, 68 composables, 23 stores | 9 `page.tsx`, 27 views, monolith shell | `find` counts; `AdminWorkspace.tsx` 3,035 lines |
| Source size (`server` + frontend) | 67,035 lines (`.ts` + `.vue`) | 46,567 lines in top-level `app` + `components` `.tsx` | `wc -l` |
| Typecheck | **PASS** — exit 0 since 2026-12-06 (was 34 errors at audit time) | **PASS** — exit 0 | `pnpm run typecheck` vs `pnpm exec tsc --noEmit` |
| Lint | **PASS** — exit 0 since 2026-12-06 (was 110 errors at audit time) | **PASS** — exit 0 | `pnpm run lint` in both |
| Architecture boundary check | not configured | **PASS** — 111 files, 0 violations | `pnpm run check:boundary` |
| Tests / CI | 0 tests, CI added 2026-12-06 | 0 tests, no CI | both repos |
| Auth model | JWT access + refresh, `UserSession` device rows, TOTP (`otplib`), passkeys (`@simplewebauthn/server`), centralized RBAC by route path | scrypt + HMAC bearer, `RevokedSession`, TM-Hub SSO adapter, 14×5 RBAC, per-route guards (68 call sites) | middleware vs `server/auth/*` |
| Authorization failure mode | fail-closed for known prefixes, **fail-open** for unknown paths | fail-closed per route, **fail-open** for routes without a guard | `1.auth.ts` prefix test vs guard call sites |
| Rich text | real TipTap (`@tiptap/vue-3 3.32`) | custom `contentEditable` + `execCommand`, regex sanitizer | dependencies; blueprint §2 |
| Inventory truth | materialized `Inventory` + `InventoryTransaction` + `ItemSerial` | recomputed in memory from `StockMovement`, stock on `Product.stock` | models list; blueprint §2 |
| Code sequences | atomic `Counter` collection | ad-hoc timestamps / random suffixes | models list; blueprint §2 |
| Public/Site-facing API | `v1/public/*` — 8 handlers, no OpenAPI | `v1/public/*` 10 handlers + `v1/openapi` + `v1/service/*` + signed webhooks | folder listings |
| Provider credentials | `Connect` + `CONFIG_ENCRYPTION_KEY` | `ProviderConfig` AES-256-GCM, 19 AI + 9 infra providers | models; env grep |
| Deployment | Docker + Vercel presets, PWA, i18n | Next standalone | `package.json` scripts; `Dockerfile` |

## 3. Capability asymmetries

Present in `nuxt4-cms`, absent from `tm-admin` (19 models and their flows):

`SystemRoute` (dynamic route/permission registry driving menus), `UserSession` (device-level session records), `WebAuthnCredential` (passkeys), `SalaryConfig`, `Attribute`, `Option`, `Keywords`, nested `Menu`, `Cart`, `Payment`, `PaymentTransaction`, `Inventory`, `InventoryTransaction`, `ItemSerial`, `SystemData`, `Counter`, `NotificationTask` (push delivery queue), `Connect` (Google integration state), `DocumentTemplate`.

Present in `tm-admin`, absent from `nuxt4-cms` (7 models):

`ProviderConfig` (AES-256-GCM secret storage with provider catalogue), `RevokedSession` (denylist), `Promotion`, `Inquiry`, `Language`, `StaticPage`, `StockMovement` (ledger-style movement log), plus the `v1/openapi` document and the client/server boundary checker script.

Two asymmetries are design-level rather than model-level and are the strongest donor assets in `tm-admin`:

1. `app/api/v1/openapi` + allowlisted `v1/public/*` DTOs — a starting point for the TM-Site contract required by Phase 3 of the consolidation plan.
2. `scripts/check-client-boundary.mjs` — an automated architectural boundary gate that `nuxt4-cms` lacks entirely; it is small and portable.

## 4. Cost estimate

| Work | Nuxt-first | Next-first |
|---|---|---|
| Reach feature parity of current surface | 0 (already there) | Port 307 admin handlers, 19 models, 29 services → `Inferred`, multi-month |
| Fix static gates | 34 TS + 110 lint errors, mostly mechanical (`85` lint issues auto-fixable) | none |
| Reach a TM-Site public contract | New DTO layer on an existing, richer domain (18 models unavailable in the donor) | Build on existing `v1/public` but against a shallower domain |
| Data migration risk | none | schema drift on 19 models, 9 donor models never written to |
| Ongoing dual maintenance | none | two repositories must stay semantically aligned |

The Next-first cost is dominated by porting 307 admin handlers and 19 models, and by keeping two implementations aligned. That estimate is `Inferred`; no per-handler analysis was done.

## 5. What Nuxt-first should still borrow from `tm-admin`

Adopting Nuxt-first does not discard the Next.js work. Four artifacts are worth porting on their own merit:

1. `app/api/v1/openapi/route.ts` — machine-readable contract seed for `docs/TM_SITE_API_CONTRACT.md`.
2. The allowlist DTO pattern in `app/api/v1/public/*` — model for `public` serializers that cannot accidentally leak cost, margin, supplier, or internal notes.
3. `ProviderConfig` AES-256-GCM encryption design — compare with `Connect` + `CONFIG_ENCRYPTION_KEY` before consolidating.
4. `scripts/check-client-boundary.mjs` — cheap, repo-local architectural gate.

## 6. Recommendation

**Nuxt-first**, conditional on the quality gate being repaired first.

Reasons, in order of weight:

1. The consolidation plan's own premise is "do not rewrite the project" (§1) and "keep `nuxt4-cms` as the foundation of TM-Admin". Next-first contradicts the newest owner-endorsed architecture document.
2. Measured surface: 369 handlers, 44 models, 29 services versus 99 handlers, 32 models, 0 services. The donor has no service layer, so porting is not a file move; it is a rewrite of business logic.
3. Nineteen models exist only on the Nuxt side, including the ones that make inventory, sessions, passkeys, and document templates correct. Nine donor models have never been written to, so parity there is nominal.
4. The donor's only measurable quality advantage is static: typecheck and lint pass. That advantage is recoverable in `nuxt4-cms` at the cost of one focused cleanup, and it is not worth a multi-month port.

Conditions attached to this recommendation:

- `N-01` and `N-02` must be fixed and gated in CI before A1 begins; otherwise the chosen foundation ships red.
- Porting any module into `tm-admin` is frozen. Only the four donor artifacts in §5 may be copied, each with its own review.
- `N-04` (development seed bypass) and `N-05` (unauthenticated-by-omission) must be addressed in A1, not deferred to hardening.

## 7. Triggers that would reverse this recommendation

Re-evaluate if any of the following becomes true (`Inferred`, for the owner to watch):

1. `nuxt4-cms` accumulates a handler-level authorization model that the team cannot maintain, while `tm-admin` reaches functional parity.
2. Nuxt 4 runtime or Nitro becomes unsupportable for the deployment target, and a framework migration is mandated independently of this plan.
3. The owner decides TM-Admin must be a React/Next-only codebase for staffing or ecosystem reasons. This is a business constraint, not a technical finding, and would override the analysis above.

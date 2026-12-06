# Direction Comparison — Nuxt-first vs Next-first

> Evidence base and decision record for `OWNER_DECISIONS.md` D0
> Baseline: `nuxt4-cms` `fabe4aa`, `tm-admin` `f972cf2`
> Measurements dated 2026-12-05; decision revised 2026-12-06
> Both repositories were measured, not assumed. No application was run in either repository.

**Decision record:** the owner chose **Next-first (`D0 = B`)** on 2026-12-06, together with `D6 = A` (keep `nuxt4-cms` as a read-only reference). §6 below is the 2026-12-05 recommendation, which that decision overrode; §2–§4 are unaffected measurements and remain the evidence of record.

## 1. The two directions

**Nuxt-first** — `nuxt4-cms` remains TM-Admin. The Next.js repository `tm-admin` is not a target for parity work; it is a donor of specific designs. TM-Site is built separately as a BFF consuming versioned public APIs, as described in `nuxt4-cms/docs/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` §3–§7. This was the 2026-12-05 choice (`D0 = A`), **superseded on 2026-12-06**.

**Next-first — decided** — `tm-admin` (Next.js 15 App Router) is TM-Admin, and `nuxt4-cms` is a read-only reference source whose models, services and behaviour are ported into it per module, as described in the snapshot's `blueprint/00-MASTER-BLUEPRINT-INDEX.md` §4. Chosen by the owner on 2026-12-06 (`D0 = B`, with `D6 = A`).

The two directions are mutually exclusive for planning purposes: they define different products as the system of record.

## 2. Measured comparison

| Dimension | `nuxt4-cms` (read-only reference) | `tm-admin` (working repository) | Evidence |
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

Two asymmetries are design-level rather than model-level, and they are the strongest assets this repository already holds:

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

## 5. What the decided direction keeps, and what it ports

`D0 = B` means the four artifacts below are already in the working repository. This section is now an inventory, not a port list:

1. `app/api/v1/openapi/route.ts` — machine-readable contract seed for `docs/TM_SITE_API_CONTRACT.md`.
2. The allowlist DTO pattern in `app/api/v1/public/*` — model for `public` serializers that cannot accidentally leak cost, margin, supplier, or internal notes.
3. `ProviderConfig` AES-256-GCM encryption design — compare with `Connect` + `CONFIG_ENCRYPTION_KEY` in `nuxt4-cms` before consolidating either.
4. `scripts/check-client-boundary.mjs` — cheap, repo-local architectural gate; `nuxt4-cms` has no equivalent.

What this direction must port from `nuxt4-cms`, one module at a time (`Inferred` sequencing, for the owner to schedule):

1. Inventory truth: `Inventory` + `InventoryTransaction` + `ItemSerial` replace in-memory recomputation from `StockMovement`.
2. Code sequences: the atomic `Counter` collection replaces ad-hoc timestamps and random suffixes.
3. Session and passkey surface: `UserSession` + `WebAuthnCredential`, plus TOTP via `otplib`.
4. Authorization: `SystemRoute` as a dynamic route/permission registry, and fail-closed handling for unknown paths — the inverse of this repository's per-route opt-in.
5. Content: `Attribute`, `Option`, `Keywords`, nested `Menu`, `DocumentTemplate`.
6. Commerce and operations: `Cart`, `Payment`, `PaymentTransaction`, `SalaryConfig`, `NotificationTask`, `SystemData`, `Connect`.

Each port is a rewrite against this repository's `server/models` and route handlers, not a file move: there is no service layer to copy into.

## 6. Recommendation recorded 2026-12-05 — not adopted

The 2026-12-05 recommendation was **Nuxt-first**, conditional on the quality gate being repaired first. The owner chose Next-first on 2026-12-06 (`D0 = B`), so this section is kept as the reasoning the decision overrode, not as current guidance.

Reasons that were weighed, in order:

1. The consolidation plan's own premise is "do not rewrite the project" (§1) and "keep `nuxt4-cms` as the foundation of TM-Admin". Next-first contradicts the newest owner-endorsed architecture document.
2. Measured surface: 369 handlers, 44 models, 29 services versus 99 handlers, 32 models, 0 services. This repository has no service layer, so porting is not a file move; it is a rewrite of business logic.
3. Nineteen models exist only on the Nuxt side, including the ones that make inventory, sessions, passkeys, and document templates correct. Seven models exist only here, so parity either way is partial.
4. This repository's only measurable quality advantage is static: typecheck, lint and the boundary check pass. That advantage was recoverable in `nuxt4-cms` at the cost of one focused cleanup.

Conditions that recommendation attached, which the decided direction inherits as risks:

- The `nuxt4-cms` gate (`N-01`, `N-02`) was repaired anyway, and stays green so the reference remains readable.
- Parity is scheduled per module, not assumed: §5 lists the 19 models and the flows around them.
- `N-04` (development seed bypass) and `N-05` (unauthenticated-by-omission) describe the reference's auth model; do not copy that model into `tm-admin`. This repository guards per route and fails closed per route, which is the stronger starting point.

## 7. Triggers that would reopen this decision

Re-evaluate `D0 = B` if any of the following becomes true (`Inferred`, for the owner to watch):

1. `nuxt4-cms` accumulates a handler-level authorization model that the team cannot maintain, while `tm-admin` reaches functional parity.
2. Nuxt 4 runtime or Nitro becomes unsupportable for the deployment target, and a framework migration is mandated independently of this plan.
3. The owner decides TM-Admin must be a React/Next-only codebase for staffing or ecosystem reasons. This is a business constraint, not a technical finding, and would override the analysis above. **This is what happened:** the owner chose Next-first on 2026-12-06 (`D0 = B`), and `nuxt4-cms` became a read-only reference (`D6 = A`).

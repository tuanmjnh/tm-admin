# Owner Decisions Required

> Status: **`D0` and `D7` are decided** (below). `D1`–`D6` remain open.
> Baseline: `nuxt4-cms` `fabe4aa` · 2026-12-05
> Each decision lists what is blocked until it is answered.

## D0 — Which repository is TM-Admin? (blocking everything) — **DECIDED: A, Nuxt-first**

```
D0 — decided 2026-12-05 by owner
Choice: A. Nuxt-first — `nuxt4-cms` stays TM-Admin; `tm-admin` becomes a read-only donor.
Rationale: 369 handlers, 44 models and 29 services against 99, 32 and none; 19 models exist only on the Nuxt side.
Evidence accepted: DIRECTION_COMPARISON.md §2–§6, NUXT_STATE_AUDIT.md §4, TM_ADMIN_STATE_AUDIT.md §6.
Consequences accepted: all future feature and schema work happens in `nuxt4-cms`; port work into `tm-admin` is frozen; only the four donor artifacts in DIRECTION_COMPARISON.md §5 may be copied.
```

| Option | Meaning | Consequence |
|---|---|---|
| **A. Nuxt-first (recommended)** | `nuxt4-cms` stays TM-Admin; `tm-admin` becomes a read-only donor | Phase A1 onward works on `nuxt4-cms`; port work is frozen |
| B. Next-first | `tm-admin` becomes TM-Admin; `nuxt4-cms` is ported into it | Multi-month port of 307 admin handlers, 19 models, 29 services before any new feature |
| C. Hybrid | `nuxt4-cms` as Admin, `tm-admin` as TM-Site BFF/public gateway | Not recommended: permanent semantic parity burden across two codebases |

Evidence for the recommendation is in `DIRECTION_COMPARISON.md` §2–§6. The decisive facts are: 369 vs 99 handlers, 44 vs 32 models, 29 services vs none, 19 Nuxt-only models, and 9 donor models that have never been written to.

**Blocked until answered:** all schema, API, and module-registry work.

## D1 — Customer records without a login account

Should POS, imported, phone-only, or guest customers exist before a `User` account?

- Option A (preferred in the consolidation plan, §4.3): make `Customer.userId` optional and sparse-unique.
- Option B: keep `Customer.userId` required and introduce a separate lead/guest entity.

Impact: schema migration, POS, order creation, portal registration, imports, reports, customer lookup. `Partially verified`: the current `Customer.userId` is required and unique, but all code paths that depend on that were not enumerated in A0.

**Blocked until answered:** A1 identity contract, any POS or import work.

## D2 — Supplier account cardinality

One login per supplier organization, or multiple contacts per supplier?

- Option A: keep `User.supplierId` (one account per supplier).
- Option B: add `SupplierContact` join model (`supplierId`, `userId`, role, `isPrimary`).

Impact: supplier portal permissions, purchase orders, quotations, supplier-scoped queries.

**Blocked until answered:** A1 supplier scoping.

## D3 — How TM-Site authenticates customers

- Option A: TM-Site delegates to TM-Admin over a server-to-server contract, with distinct token audience.
- Option B: both applications sit behind a shared identity service.

In both cases: one credential authority, no second password store, explicit audience/scope, HttpOnly cookies on the Site origin.

Impact: token claims, cookie naming, CORS, session revocation propagation, checkout.

**Blocked until answered:** A3/A4.

## D4 — Module enablement scope

Is each deployment a single business, or must enablement vary per tenant/site inside one deployment?

- Option A (recommended unless a real multi-tenant requirement exists): single deployment scope, no tenant field.
- Option B: scope `ModuleSetting` by tenant/site from day one.

Impact: registry schema, guard signature, cache keys, admin UI.

**Blocked until answered:** A2 module registry schema.

## D5 — Commerce authority

Confirm TM-Admin's commerce API remains authoritative for price validation, stock validation, checkout, order creation, and order status, with TM-Site never writing business state directly.

Impact: whether TM-Site may hold cart state, how checkout revalidation is specified.

**Blocked until answered:** A3 contract, A4 checkout.

## D6 — Fate of the `tm-admin` repository

Given D0, what happens to `D:\Applications\tm-admin`?

- Option A: keep as read-only donor; freeze feature work; harvest the four artifacts in `DIRECTION_COMPARISON.md` §5.
- Option B: archive it (no deletion) once the harvest list is ported.
- Option C: keep it as the TM-Site prototype.

**Blocked until answered:** nothing critical, but it determines whether future effort is spent there.

## D7 — Quality gate before A1 — **DECIDED: A, fix the gate first**

```
D7 — decided 2026-12-05 by owner
Choice: A. Repair `N-01`/`N-02` and add CI before A1 starts.
Rationale: a red gate makes every later "verified" claim expensive; the cleanup is mechanical.
Evidence accepted: NUXT_STATE_AUDIT.md §6, AUDIT_EXECUTION_LOG.md Entry 002 commands 17–18.
Consequences accepted: A1 is blocked until `pnpm run typecheck` and `pnpm run lint` exit 0 locally and in CI.
```


At decision time `nuxt4-cms` failed typecheck (34 errors) and lint (110 errors), with no tests and no CI. Status 2026-12-06: both gates exit 0 locally and `.github/workflows/ci.yml` exists; there are still no automated tests.

- Option A (recommended): fix `N-01`/`N-02` and add a CI job that runs typecheck + lint before A1 starts.
- Option B: proceed to A1 with the gate red and repair later.

Impact: every later phase inherits the gate's credibility. A red gate makes "verified" claims about future work expensive.

**Blocked until answered:** the start of A1.

## Decision record template

When a decision is made, append here:

```
D<n> — decided <YYYY-MM-DD> by <owner>
Choice: <option>
Rationale: <one or two sentences>
Evidence accepted: <file/section>
Consequences accepted: <what becomes irreversible>
```

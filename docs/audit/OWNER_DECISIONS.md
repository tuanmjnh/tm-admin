# Owner Decisions Required

> Status: **`D0`, `D6` and `D7` are decided** (below). `D1`–`D5` remain open.
> Baseline: `nuxt4-cms` `fabe4aa` · 2026-12-05; direction revised 2026-12-06
> Each decision lists what is blocked until it is answered.

## D0 — Which repository is TM-Admin? (blocking everything) — **DECIDED: B, Next-first**

```
D0 — revised 2026-12-06 by owner; supersedes the 2026-12-05 choice of A
Choice: B. Next-first — `tm-admin` is TM-Admin and the working repository; `nuxt4-cms` is a read-only reference source.
Rationale: the owner's operating constraint. Implementation happens in `tm-admin`; `nuxt4-cms` is consulted for domain rules, richer schema and service behaviour, and is not edited.
Evidence accepted: DIRECTION_COMPARISON.md §2–§4 (measurements unchanged; §6 is the unadopted 2026-12-05 recommendation), NUXT_STATE_AUDIT.md §4, TM_ADMIN_STATE_AUDIT.md §6.
Consequences accepted: feature, schema and API work happens in `tm-admin`; `nuxt4-cms` receives no commits from this programme; the 19 Nuxt-only models and 29 services are ported on demand as reference designs, not as a blocking parity project; the Next-first cost in DIRECTION_COMPARISON.md §4 is accepted.
```

| Option | Meaning | Consequence |
|---|---|---|
| A. Nuxt-first | `nuxt4-cms` stays TM-Admin; `tm-admin` becomes a read-only donor | **Superseded.** Was the 2026-12-05 choice; reversed 2026-12-06 |
| **B. Next-first (decided)** | `tm-admin` becomes TM-Admin; `nuxt4-cms` becomes a read-only reference source | Work happens in `tm-admin`; reference designs are ported per module |
| C. Hybrid | `nuxt4-cms` as Admin, `tm-admin` as TM-Site BFF/public gateway | Not recommended: permanent semantic parity burden across two codebases |

The measurements in `DIRECTION_COMPARISON.md` §2–§4 still hold and are not disputed: `nuxt4-cms` has 369 handlers, 44 models and 29 services; `tm-admin` has 99 handlers, 32 models, no service layer, 7 models with no Nuxt counterpart, and the stronger static gate. On those numbers the 2026-12-05 recommendation was A; `D0 = B` is a business decision that overrides that recommendation. What the numbers mean now: (i) `tm-admin` is the build target as it stands; (ii) `nuxt4-cms` is read, never written, for the 19 models and 29 services this repository lacks; (iii) parity is scheduled per module and never blocks A1.

**Blocks nothing now** (answered 2026-12-06). `D1`–`D5` still gate A1–A4.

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

## D6 — Fate of the `nuxt4-cms` checkout — **DECIDED: A, read-only reference**

```
D6 — decided 2026-12-06 by owner
Choice: A. `nuxt4-cms` is kept as a read-only reference source: its code and docs are read, designs are ported on demand, and nothing in it is edited or committed.
Rationale: it is the only record of the 19 models and 29 services this repository lacks, so it must stay untouched to remain trustworthy as evidence. Stated together with `D0 = B`.
Evidence accepted: DIRECTION_COMPARISON.md §2–§3, NUXT_STATE_AUDIT.md §4.
Consequences accepted: no commits to `nuxt4-cms` from this programme; the snapshot in `docs/reference/nuxt4-cms/` is the readable copy; drift between that snapshot and the live checkout is expected and accepted.
```

| Option | Meaning | Consequence |
|---|---|---|
| **A. Read-only reference (decided)** | Read code and docs, port designs on demand, never edit | The reference stays trustworthy; nothing is migrated wholesale |
| B. Archive after harvest | Keep only a tag or branch | Loses the live comparison baseline |
| C. Delete | Remove the checkout | Destroys the only record of 19 models and 29 services |

**Blocks nothing.** Resolved together with `D0`.

## D7 — Quality gate before A1 — **DECIDED: A, fix the gate first**

```
D7 — decided 2026-12-05 by owner
Choice: A. Repair `N-01`/`N-02` and add CI before A1 starts.
Rationale: a red gate makes every later "verified" claim expensive; the cleanup is mechanical.
Evidence accepted: NUXT_STATE_AUDIT.md §6, AUDIT_EXECUTION_LOG.md Entry 002 commands 17–18.
Consequences accepted: A1 is blocked until `pnpm run typecheck` and `pnpm run lint` exit 0 locally and in CI.
```


At decision time `nuxt4-cms` failed typecheck (34 errors) and lint (110 errors), with no tests and no CI. Status 2026-12-06: both gates exit 0 locally and `.github/workflows/ci.yml` exists; there are still no automated tests.

Note (2026-12-06): with `D0 = B` this is no longer the TM-Admin gate. It stays green so the reference repository remains readable and comparable; the governing gate is `tm-admin`'s — `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary`.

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

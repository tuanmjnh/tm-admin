# Owner Decisions Required

> Status: **`D0`, `D1`, `D2`, `D6` and `D7` are decided** (below). `D3`–`D5` remain open.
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

**Blocks nothing now** (answered 2026-12-06). `D3`–`D5` still gate A3–A4.

## D1 — Customer records without a login account — **DECIDED: A, login is optional**

Should POS, imported, phone-only, or guest customers exist before a `User` account?

```
D1 — decided 2026-12-06 by owner
Choice: A. A `Customer` record stands on its own; an `Account` link is optional and never a precondition for creating a customer.
Rationale: POS, imported and phone-only customers are the normal case, and the schema already behaves this way — the decision keeps it, rather than adding a second customer concept to migrate into.
Evidence accepted: `server/models/Customer.ts` (no `userId` field exists; `customerCode` is the identity, `hubUserId` is an optional indexed string), `server/models/Account.ts` (`linkedEntityCode` defaults to `''`), ADR-006, and the plan's §14.5 recommendation.
Consequences accepted: no lead/guest entity is built and no customer data is migrated; `Customer.userId` is not added, because it does not exist today, and adding one later would need its own decision. A customer portal login stays an additive `Account` row with `role: 'customer'` and `linkedEntityCode = customerCode`. Verified by reading the two models; no database was inspected.
```

| Option | Meaning | Consequence |
|---|---|---|
| **A. Login optional (decided)** | `Customer` stands alone; an `Account` is an optional link | No migration; POS, imports and phone-only customers are unchanged |
| B. Separate lead/guest entity | `Customer` keeps a required login; guests live in another collection | Two customer concepts, a migration, and two lookup paths to keep in sync |

Note: this file previously framed option A as "make `Customer.userId` optional and sparse-unique". The field does not exist (`Verified` in `server/models/Customer.ts`), so nothing is made optional — the model is already login-free and this decision freezes that.

Impact: POS, order creation, portal registration, imports, reports, customer lookup.

**Blocks nothing now.** Unblocks A1-T9 (`S-14`) and A1-T10 (the `linkedEntityCode` index) together with `D2`.

## D2 — Supplier account cardinality — **DECIDED: B, many contacts, no new collection**

One login per supplier organization, or multiple contacts per supplier?

```
D2 — decided 2026-12-06 by owner
Choice: B. A supplier may have several contacts, each its own `Account` with `role: 'supplier'` and the same `linkedEntityCode`. No `SupplierContact` collection.
Rationale: the cardinality the business needs is already expressible — `Account.linkedEntityCode` is a plain non-unique string — so supplier contacts need neither a new collection nor a migration.
Evidence accepted: `server/models/Account.ts` (`linkedEntityCode: { type: String, default: '', trim: true }`, no unique constraint, no index), `server/models/Supplier.ts` (`supplierCode`), ADR-006, and the plan's §14.5 recommendation.
Consequences accepted: the account is the contact, so per-contact attributes (display name, role, phone) live on `Account` or `roleCodes`, and there is no home for a per-supplier "primary contact" flag yet — if one is needed it is a field on `Account`, not a new collection. Each contact still needs its own unique `email`. Supplier scoping remains `linkedEntityCode` matched against `Supplier.supplierCode`; the missing index becomes A1-T10 (non-unique, additive). Verified by reading the models; no database was inspected.
```

| Option | Meaning | Consequence |
|---|---|---|
| A. One account per supplier | One login per supplier organization | Blocks a second purchaser at the same supplier; would need a redesign later |
| **B. Many contacts (decided)** | Several `Account` rows share one `linkedEntityCode` | No new collection, no migration; contacts are accounts |
| B′. `SupplierContact` join model (how this file previously worded B) | A separate collection with `supplierId`, `userId`, role, `isPrimary` | Rejected: duplicates a relation the string already carries, and would need a migration |

Impact: supplier portal permissions, purchase orders, quotations, supplier-scoped queries.

**Blocks nothing now.** Unblocks A1-T9 (`S-14`) and A1-T10 (the `linkedEntityCode` index) together with `D1`.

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

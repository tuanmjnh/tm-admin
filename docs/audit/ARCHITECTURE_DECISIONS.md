# Architecture Decision Records

> Scope: the decisions this repository already lives by, written down with the evidence that proves them.
> Basis: source and documents read on 2026-12-06 at `tm-admin` `c458bf4`. Nothing was executed against a running app or database; each ADR is `Verified` against source unless it says otherwise.
> Related: [`MASTER.md`](./MASTER.md) §5 (immutable rules), [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) (`D0`…`D7`), [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md), [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md).
> These ADRs record what is true. They do not decide `D3`–`D5`; those are owner decisions, still open, and are referenced from the ADRs they affect. `D1` and `D2` were decided on 2026-12-06 and are already folded into ADR-006.

## How to read this file

| Field | Meaning |
|---|---|
| Status | `Accepted` (in force and implemented), `Accepted with open questions` |
| Context | The situation that forced a choice |
| Decision | The rule a change must obey |
| Consequences | What follows, including the cost accepted |
| Evidence | Files that prove the decision is implemented |
| Open | Decisions elsewhere that would amend it |

Add a new ADR instead of editing an accepted one; when a decision changes, mark the old one `Superseded by ADR-0xx` and keep it.

---

## ADR-001 — `tm-admin` is TM-Admin; `nuxt4-cms` is a read-only reference

**Status**: Accepted (2026-12-06, `D0 = B`, `D6 = A`)

**Context**: Two codebases exist: this one (Next.js 15 + React 19, 99 route handlers, 32 models, no service layer) and `nuxt4-cms` (Nuxt 4 + Nitro, 369 handlers, 44 models, 29 services). The 2026-12-05 comparison recommended Nuxt-first; the owner reversed it on business grounds.

**Decision**: All feature, schema and API work happens here. `nuxt4-cms` is read for domain rules, richer schema and service behaviour, and is ported per module. No commit is made to it.

**Consequences**: Parity is scheduled per module and never gates A1. The 19 Nuxt-only models and 29 services are reference designs. The docs snapshot in [`../reference/nuxt4-cms/`](../reference/nuxt4-cms/) is the readable copy and may drift from the checkout.

**Evidence**: [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md) `D0`, `D6`; [`DIRECTION_COMPARISON.md`](./DIRECTION_COMPARISON.md) §2–§4.

**Open**: nothing.

---

## ADR-002 — Identity is standalone: own accounts, own sessions, no external IdP

**Status**: Accepted

**Context**: Earlier documentation described TM-Hub SSO, `/api/auth/hub-callback`, `ADMIN_PASSCODE` and a first-run setup page. None of that exists in the code.

**Decision**: Accounts live in this application's MongoDB `accounts` collection; passwords are scrypt-hashed; a successful sign-in mints an HMAC-SHA256 token returned in the body and set as an HttpOnly cookie. Exactly four auth routes exist: `/api/auth/{login,logout,me,refresh}`. There is no self-registration and no setup route, so an account must be seeded or bootstrapped from `SEED_*`.

**Consequences**: TM-Admin can start and authenticate with its own database alone. Signing requires `AUTH_SESSION_SECRET` ≥ 32 characters in production, and the process fails closed without it. Removing a leaked account is an admin action, not an IdP action.

**Evidence**: [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §2–§4, §8; `server/auth/session.ts`; `app/api/auth/*`.

**Open**: `D3` (how TM-Site authenticates customers) will add a second audience or a shared identity layer; it does not change the workspace contract.

---

## ADR-003 — MongoDB is the single system of record; there is no service layer

**Status**: Accepted

**Context**: 32 Mongoose models and 99 route handlers, no `services/` directory.

**Decision**: Route handlers call model factories (`getXModel(conn)`) directly, on the connection returned by the `getMongoConnection()` singleton in `server/db/mongodb.ts`. No second store, cache or queue is authoritative.

**Consequences**: Business rules live in route handlers and in `server/validation/schemas.ts`, so a rule that two routes share must be extracted deliberately rather than inherited from a service. The singleton caches the connection globally, probes loopback targets with a 400 ms TCP check and a 60 s cooldown, and caps the pool at 10 connections (3 when a serverless detector is set). A MongoDB outage degrades every data route to 503, not to stale data.

**Evidence**: `server/db/mongodb.ts`; `server/models/*.ts` (32 files, each exporting a `getXModel(conn)` factory); `docs/audit/DATABASE_AUDIT.md`.

**Open**: `D5` (commerce authority) confirms this for TM-Site; it does not change it for the admin.

---

## ADR-004 — The client may not reach the server layer

**Status**: Accepted

**Context**: A single Next.js tree contains both React components and Mongoose models, so an accidental import would ship database code or secrets to the browser.

**Decision**: Files under `app/` (excluding `app/api/`), `components/` and `lib/` must not import `@/server/*` or `mongoose`, must not import `node:crypto`, and must not read `process.env.MONGODB_URI`, `TM_HUB_APP_SECRET`, `ADMIN_PASSCODE` or `TM_ADMIN_SERVICE_KEY`. Enforcement is the `check:boundary` script, part of the mandatory gate.

**Consequences**: Every client need goes through an `/api/*` route. The enforced check is a regex scan, so a re-export chain or a dynamic `import()` is not caught; review still matters.

**Evidence**: `scripts/check-client-boundary.mjs`; `AGENTS.md` §5.2; [`../TESTING.md`](../TESTING.md) §2.

**Open**: nothing.

---

## ADR-005 — Authorisation is evaluated on the server from the `roles` collection

**Status**: Accepted

**Context**: Five base roles (`root`, `admin`, `staff`, `customer`, `supplier`) plus dynamic role codes stored in the `roles` collection.

**Decision**: Every protected route calls a guard (`requireWorkspacePermission`, `requirePermission`, `requireRootUser`, `requireAdminOrServiceKey`, `requireAuthenticatedUser`). The matrix is derived from the account's `role` + `roleCodes` and the `roles` collection, cached 15 s, and only `root` may permanently delete. A `customer` or `supplier` account has no workspace module access and is redirected to `/portal` or `/supplier`.

**Consequences**: Sidebar visibility (`lib/adminRbac.ts`) and API enforcement read the same module/action constants, so they can be compared — and where they disagree, the API is authoritative and the UI is the bug. Hiding a control is never a security boundary. An RBAC role write must invalidate the cache; skipping that leaves a 15 s window.

**Evidence**: `server/policies/permissions.ts`; `server/auth/guard.ts`; `server/models/Role.ts`; `lib/adminRbac.ts`; [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §5, §7.

**Open**: `F-09` (accounts/system routes gate on the `settings` module) is recorded as a known inconsistency, see [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) §6.

---

## ADR-006 — Portal identities bind to business records by code string

**Status**: Accepted 2026-12-06 (`D1 = A`, `D2 = B`)

**Context**: A portal account must resolve to exactly one customer or supplier. The models offer no foreign key between `accounts` and `customers`/`suppliers`.

**Decision**: `Account.linkedEntityCode` (a plain string, uppercased on write) is matched against `Customer.customerCode` or `Supplier.supplierCode`. The three portal `my-*` routes resolve the business record from the session account id or this code only; the account email is not a lookup key (`S-14`, removed 2026-12-06).

**Consequences**:

- Referential integrity is not enforced: an account can point at a code that does not exist, and `linkedEntityCode` has no index although every portal query filters on it.
- Multiple accounts may share one code, which is what makes several supplier contacts possible without a `SupplierContact` collection (confirmed by `D2 = B`, 2026-12-06).
- An early email fallback let an account whose email equalled a customer's or supplier's email read that party's documents. Removed on 2026-12-06 (`S-14`, A1-T9); the removal is `Partially verified` — read from source, not exercised against a running app.

**Evidence**: `server/models/Account.ts`; `server/models/Customer.ts`; `server/models/Supplier.ts`; `app/api/v1/portal/my-{orders,quotations,purchase-orders}/route.ts`.

**Resolved 2026-12-06**: `D1 = A` — a customer record needs no login, and no `Customer.userId` is introduced (the field does not exist; `hubUserId` is the optional link). `D2 = B` — several supplier contacts are several `Account` rows sharing one `linkedEntityCode`, with no `SupplierContact` collection.

**Nothing is open under this ADR**: the email fallback was removed (`S-14`, A1-T9) and `accounts.linkedEntityCode` is indexed (`A1-T10`) as of 2026-12-06. Both changes are `Verified` in source and `Not tested` at runtime; the index was not confirmed with `explain()` on a live database.

---

## ADR-007 — Provider credentials are encrypted at rest, not stored in the environment

**Status**: Accepted

**Context**: AI, storage, email and push providers each need a secret; the admin configures them in Settings → Providers at runtime.

**Decision**: Provider credentials are stored in `provider_configs` encrypted with AES-256-GCM (`v1:iv:tag:data`), keyed by `TM_PROVIDER_SECRET_KEY`. Provider *lists* in `.env.example` are fallbacks, not requirements; `CLOUDINARY_URL` is the one provider variable the code reads directly.

**Consequences**: Rotating `TM_PROVIDER_SECRET_KEY` without re-encrypting makes stored credentials unreadable. If the key is unset the code falls back to `AUTH_SESSION_SECRET` → `TM_ADMIN_SERVICE_KEY` → `MONGODB_URI`, so rotating whichever was in effect has the same effect. The environment never needs to hold provider secrets for the app to work.

**Evidence**: `server/providers/runtime.ts`; `server/models/ProviderConfig.ts`; [`../ENVIRONMENT.md`](../ENVIRONMENT.md) §2–§4; [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) §6.

**Open**: nothing.

---

## ADR-008 — Auth fails closed; a broken configuration must not authenticate anyone

**Status**: Accepted (2026-12-06)

**Context**: Two failure modes were open: a signing key derived from `MONGODB_URI` (rotating the database password silently invalidated or weakened sessions), and a revocation lookup that treated a database error as "not revoked".

**Decision**: In production, a missing or short `AUTH_SESSION_SECRET` throws instead of falling back. If the persistent revocation lookup throws, the session is treated as revoked.

**Consequences**: During a MongoDB outage every authenticated request returns 401 rather than accepting a possibly revoked token; the availability cost is accepted for the security gain. Development keeps a stable per-checkout derived key so restarts do not log a developer out.

**Evidence**: `server/auth/session.ts` (`getSigningKey`, `isJtiRevokedPersistent`); [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) §3.1, §4; findings `F-03`, `F-04`, `S-02` in [`API_SECURITY_AUDIT.md`](./API_SECURITY_AUDIT.md).

**Open**: nothing. Runtime behaviour of the fail-closed paths is `Not tested` — no live sign-in has been performed.

---

## ADR-009 — API routes run on the Node.js runtime

**Status**: Accepted

**Context**: The app depends on Mongoose, `node:crypto` (scrypt, HMAC, AES-GCM), `node:net` (loopback probe) and `server-only`.

**Decision**: Route handlers declare `export const runtime = 'nodejs'`. No handler depends on the edge runtime.

**Consequences**: Deployment must provide a Node process (`next start`, Netlify's Next plugin, or OpenNext on Workers with Node compatibility). The OpenNext path is configured (`open-next.config.ts`, `pages:build`/`preview`/`deploy` scripts) but has never been exercised, so Workers compatibility is `Not tested`, not assumed.

**Evidence**: `app/api/health/route.ts`, `app/api/ready/route.ts` (`runtime = 'nodejs'`); `server/db/mongodb.ts` (`node:net`); `server/auth/session.ts` (`node:crypto`); [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) §9.

**Open**: a future Workers deployment needs its own verification before it is claimed to work.

---

## Amendments waiting on owner decisions

| Decision | Would amend | Effect |
|---|---|---|
| `D3` | ADR-002 | How TM-Site authenticates customers (audience or shared identity) |
| `D4` | — (new ADR) | Whether module enablement is per deployment or per tenant |
| `D5` | ADR-003 | Confirms the admin's commerce API is authoritative for TM-Site |

`D1` (`A`) and `D2` (`B`) were answered on 2026-12-06 and have left this table; their effect is written into ADR-006. Until the remaining decisions are answered, nothing in this file may be treated as settled for those areas.

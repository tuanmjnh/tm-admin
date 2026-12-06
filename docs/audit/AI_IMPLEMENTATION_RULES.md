# AI Implementation Rules

> Mandatory rules for any agent or engineer implementing in `tm-admin` after A0.
> Derived from [`../../AGENTS.md`](../../AGENTS.md) (UI and gate rules), [`MASTER.md`](./MASTER.md) §5–§6 (immutable rules and prohibitions), [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) (what each screen does), [`../TESTING.md`](../TESTING.md) (how to prove things) and [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) (what must not change).
> Where this file and a document disagree, the source code is the current reality, `AGENTS.md` wins on UI convention, and `MASTER.md` §5 wins on architecture. Record the conflict; do not silently pick one.

## 1. Read before you write

| Question | Read |
|---|---|
| Where am I working, what phase is active? | [`MASTER.md`](./MASTER.md) §8, [`UPGRADE_ROADMAP.md`](./UPGRADE_ROADMAP.md) §2 |
| What is decided and what is still open? | [`OWNER_DECISIONS.md`](./OWNER_DECISIONS.md), roadmap §9 |
| May I change this boundary? | [`ARCHITECTURE_DECISIONS.md`](./ARCHITECTURE_DECISIONS.md) |
| What does this screen already do? | [`../architecture/MODULE_SPECS.md`](../architecture/MODULE_SPECS.md) |
| What model/field/index exists? | [`DATABASE_AUDIT.md`](./DATABASE_AUDIT.md), then the model file |
| How is this route protected? | [`API_SECURITY_AUDIT.md`](./API_SECURITY_AUDIT.md), [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md) |
| Which env var, and what happens if it is missing? | [`../ENVIRONMENT.md`](../ENVIRONMENT.md) |
| How do I run and verify this? | [`../TESTING.md`](../TESTING.md), [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md) |
| UI convention for this component? | [`../../AGENTS.md`](../../AGENTS.md), [`../architecture/UI_ARCHITECTURE_GUIDE.md`](../architecture/UI_ARCHITECTURE_GUIDE.md) |

Do not start from `docs/migration/` or `docs/start/`: both are marked historical and drift from the code (`MASTER.md` §4).

## 2. Scope discipline

1. **Do the current phase task, nothing else.** A drive-by refactor is out of scope even when it is an improvement.
2. **Out-of-scope findings are written down, not fixed.** Put them in the backlog table of [`UPGRADE_ROADMAP.md`](./UPGRADE_ROADMAP.md) §8 or in the relevant audit, with evidence and a label.
3. **A task blocked by a decision does not start.** `D1`–`D5` are owner decisions; an agent may prepare evidence and options, never the schema change itself.
4. **Do not change a file because it looks wrong.** If a document contradicts the code, fix the document (that is documentation work); if the code is wrong, record a finding and ask.

## 3. Forbidden actions

| Forbidden | Reason |
|---|---|
| Editing anything in `nuxt4-cms` | `D6 = A`: read-only reference, including its docs and lockfile |
| `pnpm build`, `pages:build`, `preview`, `deploy` without a request | Slow, writes build output, and an unrequested deploy is an unauthorised production change |
| `pnpm seed*`, `system/migrate`, `seed:purge`, imports or exports against a real database | Data-destroying and outside an audit phase (`MASTER.md` §6) |
| Reading `.env` or printing a secret value | Secrets never enter a document, a log, a commit or a chat message |
| Dependency, lockfile or package-manager changes without the owner's permission | `D7`/`F-02` show how easily this breaks the gate |
| Schema, index, auth or permission changes outside an approved phase | `MASTER.md` §5.7 |
| Deleting routes, components, models or documents | Removals need a phase task and evidence |
| `git push`, force-push, reset, or rewriting history | Commits are local unless the owner asks for a push |
| Demo data in runtime state (`INITIAL_*`, hardcoded rows) | `MASTER.md` §5.4; empty and loading states are the correct answer |
| Changing the permission model to make a test pass | `S-07` is a recorded finding, not a licence |
| Hiding a control and calling it security | `MASTER.md` §5.5: hiding a menu is not a boundary |
| Importing `@/server/*`, `mongoose` or `node:crypto` into client code | ADR-004, enforced by `check:boundary` |
| Reintroducing `@tm/flow-server` or `@tuanmjnh/tm-ui` | Vue/Nuxt packages; `MASTER.md` §5.2, §5.6 |
| `output: 'standalone'` or `transpilePackages: ['motion']` in `next.config.ts` | `AGENTS.md` §5.2 |

## 4. The gate

Run before reporting any change:

```
pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary
```

- All three must exit `0`; boundary must report `0` violations across the scanned files (111 at `58dd58b`).
- `check:all` runs the same three; either form is acceptable, but report the command you ran.
- `tsc` may rewrite the tracked `tsconfig.tsbuildinfo`; restore it if the file was unchanged before.
- A `git commit --no-verify`-style skip of the gate is a failed task, not a shortcut.
- Lint is not part of `next build` (`next.config.ts` sets `eslint.ignoreDuringBuilds: true`, `F-02`), so a green build proves nothing about lint.

## 5. Evidence and labelling

1. Every claim about behaviour carries a label: `Verified`, `Partially verified`, `Inferred`, `Unknown`, `Not tested`.
2. `Verified` means a command was run or a file proves it, and both are named. Reading source and reasoning about runtime is `Partially verified` at best.
3. Record commands and exit codes in [`AUDIT_EXECUTION_LOG.md`](./AUDIT_EXECUTION_LOG.md). "Tests pass" without the command and its output is not evidence.
4. Never upgrade a label because a related check passed. A green `tsc` does not verify an HTTP status code.
5. State what you did **not** run. Silence about an untested path reads as a pass.
6. Numbers in documents must be re-measured, not copied: model count, route count, guarded route count, env keys read. Several documents were wrong on exactly these.

## 6. Client / server boundary

1. Client code is `app/` (excluding `app/api/`), `components/` and `lib/`. It must not import `@/server/*` or `mongoose`, must not use `node:crypto`, and must not read database or service secrets.
2. Every client need goes through an `/api/*` route. A server action that touches the database is still server code and belongs behind the same guard discipline.
3. The boundary check is a regex scan: a re-export or a dynamic `import()` can slip through. Review does not become optional because the script is green.

## 7. API route rules

1. `export const runtime = 'nodejs'` on every route handler — Mongoose, scrypt/HMAC/AES-GCM and `node:net` require it (ADR-009).
2. **Guard first, before reading the body.** Use the guard that matches the operation (`requireWorkspacePermission`, `requirePermission`, `requireRootUser`, `requireAdminOrServiceKey`, `requireAuthenticatedUser`); do not invent a new guard.
3. Only `root` may permanently delete; a `customer` or `supplier` account has no workspace module access.
4. Validate input with the shared Zod schemas in `server/validation/schemas.ts` where one exists; add to that file rather than inlining a new schema in a route.
5. Access data through the model factory (`getXModel(conn)`) on the `getMongoConnection()` singleton. Do not create a second client, and do not read a legacy collection directly in new code (`R-07`).
6. Rate-limit anything unauthenticated or authentication-adjacent, following `server/security/rateLimit.ts`. Note that budgets are per process (`S-03`) and that `x-forwarded-for` is not trustworthy without a proxy allowlist (`S-04`).
7. Never return a Mongoose document as the response body. Select fields explicitly; this is what keeps cost, margin, supplier identity and internal notes out of public responses.
8. Do not return a session token in a response body — `S-05` records that the login route already does, and it is a finding, not a pattern to copy.
9. Mutations that matter should write an `AuditLog` row, but the trail is currently uneven (`S-09`) and the actor is a display name (`S-10`). Say so when relying on it.
10. Error responses: match the sibling routes in the same module rather than inventing a contract; if the module has no consistent contract, that is a finding.

## 8. Authentication and authorization

1. Auth is standalone: four routes (`/api/auth/{login,logout,me,refresh}`), HMAC-SHA256 token, `jti` revocation in MongoDB. There is no setup route, no self-registration, no external IdP (ADR-002).
2. Signing requires `AUTH_SESSION_SECRET` ≥ 32 characters in production and fails closed without it. Never add a fallback key (ADR-008).
3. If the revocation store is unreachable, treat the session as revoked. Do not add a "fail open for availability" path.
4. Authorization is server-side. The matrix comes from the account's `role` + `roleCodes` and the `roles` collection, cached 15 s; a role write must invalidate the cache (`S-12`).
5. Sidebar visibility (`lib/adminRbac.ts`) and API guards read the same module/action constants. When they disagree, the API is correct and the UI is the bug (`F-09` is a known case).
6. Portal accounts resolve to a business record through the session account id or `Account.linkedEntityCode` matched against `Customer.customerCode` / `Supplier.supplierCode` (ADR-006). Never make the account email a lookup key: that fallback was removed on 2026-12-06 (`S-14`, A1-T9) and must not come back.

## 9. Data rules

1. One system of record: MongoDB. No cache, queue or second store is authoritative (ADR-003). There is no service layer, so a rule shared by two routes must be extracted deliberately.
2. Indexes: every new query path that filters or sorts at scale needs an index declared on the model, and `DATABASE_AUDIT.md` updated. `Account.linkedEntityCode` gained its non-unique index in `A1-T10` (`58dd58b`); `explain()` verification on a live database remains `Not tested`.
3. Money: the codebase mixes integer minor units and plain numbers (`R-06`). Copy the convention of the module you are editing; do not introduce a third one.
4. Soft delete (`R-08`): standardized `isDeleted`/`deletedAt`/`deletedBy` on the 10 Trash-enabled models (`Product`, `Customer`, `PurchaseOrder`, `Quotation`, `Post`, `StaticPage`, `Category`, `CustomerSegment`, `ContentRedirect`, `Role`) via `server/trash/trashRegistry.ts` and `/api/system/trash`; always filter `{ isDeleted: { $ne: true } }` on queries against them and never hard-delete unless `?permanent=true` or `purge` is requested by `root`.
5. Denormalised counters (`R-04`): `server/reconciliation/reconcileCounters.ts` (`POST /api/system/maintenance` `action: 'reconcile_counters'`) covers `Role.memberCount`, `Customer.totalSpent`/`totalOrders`, `Supplier.debtBalance`, `Product.stock`/`status`, and `Order.paidAmount`/`paymentStatus`. Whenever you mutate a counter, update every writer and verify against `reconcileAllCounters`.
6. PII is stored unencrypted (`R-10`). Never widen what a non-privileged role can read, and never log a phone number, email or address.

## 10. UI rules

1. **Component reuse first.** Check `components/ui/` and `components/tm-ui/` before writing anything. Extend a shared component rather than copying markup.
2. Stack is React 19 + Tailwind v4 + shadcn/ui; icons from `lucide-react`; `cn()` from `@/lib/utils`. No scattered custom CSS.
3. Lists use `GridList` with both `list` and `grid` modes and a `ViewModeToggle` (icon + tooltip) on the toolbar's right side. Footer shows the total and a spinner only while loading.
4. Row actions use the dropdown actions pattern, with right-click on desktop and a bottom action sheet on touch. Never render actions as bare text links.
5. Toolbar: search on the left, filters and mode toggles on the right; more than one secondary filter goes into `FilterPopover`.
6. Buttons: `Button` from `components/ui/button.tsx`, `font-normal`, `rounded-md`, height `h-7`/`h-8`/`h-9`. No `rounded-xl`, no `font-bold`/`font-semibold`.
7. Typography: `Be Vietnam Pro` for UI, `JetBrains Mono` + `tabular-nums` for codes and figures. Heading sizes follow `AGENTS.md` §3.2.
8. `BentoCard` keeps `p-4 sm:p-5`; pass layout through `bodyClassName`, not `className`.
9. Inputs: `AppInput`/`AppTextarea` with `maxLength` and a character counter; passwords and API keys always use `AppPasswordInput`; selects always use `AppSelect` (Radix), never a native `<select>`.
10. Overlays render through Radix Portal. Destructive actions confirm through `ConfirmModal`.
11. Colours come from CSS variables (`--tm-hairline*`, `--tm-surface-*`) or carry an explicit `dark:` variant. No bare `hover:bg-slate-*`.
12. **Every** label, title, button, filter, dialog and error message goes through `lib/i18n/messages.ts` with both `vi` and `en`. A hardcoded Vietnamese or English string is a defect.
13. Show only providers and integrations that are configured or have data. Do not render empty third-party cards.

## 11. Documentation rules

1. Documents in this repository are written in **English**. Conversation with the owner may be Vietnamese; the files are not.
2. One home per topic. Add the document to `MASTER.md` §3 and `docs/README.md` §2 in the same change, with its real status.
3. Relative links only, inside `docs/`. No `D:\…` or `C:\Users\…` paths.
4. No secrets, connection strings, tokens or customer records — ever.
5. When a decision changes an accepted ADR, add a new ADR and mark the old one `Superseded by ADR-0xx`; do not rewrite history.
6. Update the status tables you invalidate: `MASTER.md` §8, the roadmap §11 log, the audit findings row.

## 12. Commit rules

1. Commit only what the task produced. Do not sweep unrelated working-tree changes into the commit.
2. Commit messages describe why, in the repository's existing style (`docs(audit): …`, `fix(auth): …`, `refactor(auth): …`).
3. Commits are local. Push only when the owner asks.
4. Never commit `.env`, build output, `tsconfig.tsbuildinfo` churn, or a lockfile you did not mean to change.

## 13. Checklist before saying a task is done

- [ ] The task's acceptance criterion from [`UPGRADE_ROADMAP.md`](./UPGRADE_ROADMAP.md) is met, and I can name the proof.
- [ ] Gate run in this change: `tsc` exit 0, `lint` exit 0, `check:boundary` exit 0.
- [ ] If behaviour changed: a recorded request or test, or an explicit `Not tested`.
- [ ] No forbidden action from §3, no secret, no `nuxt4-cms` edit, no push.
- [ ] Labels are accurate; out-of-scope findings are in the backlog, not in the diff.
- [ ] The documents I invalidated are updated (`MASTER.md` §3/§8, roadmap, audit row).

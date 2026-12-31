# TM Admin --- Phase 0 Audit & Architecture Baseline

> **Task assignment brief for AI coding agents**
> Repository: `https://github.com/tuanmjnh/tm-admin`
> Legacy reference: `https://github.com/tuanmjnh/nuxt4-cms`
> Status: **PHASE 0 --- READ-ONLY AUDIT, DOCUMENTATION & DECISION BASELINE**
> Principle: Do not refactor or change application behavior during Phase 0.

---

## 1. Objectives

Perform a comprehensive audit of the `tm-admin` repository, compare it against `nuxt4-cms` docs and business rules, and produce a canonical documentation suite so subsequent AI agents can execute follow-up phases without misunderstanding the architecture, losing features, or introducing technical debt.

Phase 0 must answer:

1. Which modules, screens, APIs, models, workflows, and features actually exist in `tm-admin` today?
2. Which features are complete, partially built, UI-only, API-only, or missing?
3. Which features from `nuxt4-cms` should be kept, ported, replaced, or retired?
4. Is the current Next.js architecture consistent and safe enough to build upon?
5. Can the app operate standalone without depending on `tm-hub`?
6. When TM Hub is integrated, where must the responsibility boundary between app and Hub sit?
7. Which issues must be resolved before expanding business modules?
8. How should the upcoming roadmap be split into phases/tasks with clear acceptance criteria?

**Final outcome:** a suite of current-state docs, parity matrix, security audit, architecture decisions, and roadmap ready to hand directly to an AI coding agent.

---

## 2. Architectural Context & Foundational Decisions

### 2.1. Repository roles

- `tm-admin`: current administration application to be audited and completed on its existing architecture.
- `nuxt4-cms`: legacy reference for business logic, features, APIs, data, and workflows. Not a codebase to copy verbatim.
- `tm-hub`: optional Control Plane providing centralized capabilities such as IAM/SSO, RBAC/capabilities, remote config, media, notifications, audit, or AI relay within its defined scope.
- `tm-hub-client`: SDK connecting an app to TM Hub.
- `tm-platform`: reusable packages shared across applications. An app may consume a subset of packages or none of TM Hub.

### 2.2. Standalone-first, Hub-optional principle

`tm-admin` must run independently when TM Hub is not configured:

- Able to boot, sign in, authorize, and operate business modules locally.
- Uses MongoDB/Mongoose via the app's own configuration.
- Must not require Hub to initialize the database, create local sessions, or access core features.
- When Hub is configured, the app may enable integration adapters for explicitly designed capabilities.
- Hub downtime must not break local login or independent business operations.
- Never silently fall back from local auth to Hub auth or vice versa on errors.

Keep three concepts strictly separate:

1. **Authentication:** verify identity and create a session.
2. **Authorization:** check permissions on a resource/action.
3. **Identity/Control Plane integration:** sync or authenticate via Hub when integration mode is explicitly enabled.

Do not conflate local accounts, Hub identities, app memberships, and roles. Document mapping, ownership, lifecycle, and conflict handling clearly.

### 2.3. Do not force UI frameworks

- `tm-admin` is a React/Next.js application; all UI runtime code must target React.
- `@tuanmjnh/tm-ui` is currently a Vue/Nuxt package and must not be imported directly into a React app.
- Design tokens, naming, UX contracts, and design docs may be shared.
- If a shared React component package is needed, propose a separate React package (e.g., `tm-ui-react`) via an independent ADR.
- Do not switch frameworks merely to consume a UI package.

### 2.4. Database and environments

- Inspect current database configuration and how the app selects the database.
- Dev/test environments may use the `sen-tuan` database per agreed development decision, but never guess or arbitrarily change URIs/databases.
- Do not run migrations, seeds, cleanups, or writes against real databases during Phase 0.
- Do not print secrets, connection strings, personal data, or customer records into docs.

### 2.5. Do not reintroduce `@tm/flow-server`

Do not add or propose `@tm/flow-server` as a required dependency. If legacy docs or code mention it, mark them legacy/obsolete and note how they should be handled.

---

## 3. Phase 0 Scope

### Allowed

- Read all relevant source, config, scripts, docs, and git history.
- Run read-only commands such as `git status`, `git log`, `find`, `rg`, dependency inspection, and static analysis.
- Run typecheck/lint/build if they do not write business data, run migrations/seeds, or require production credentials.
- Create or update documentation inside the designated docs directory.
- Create Mermaid diagrams, inventory tables, and checklists.
- Record commands/tests that could not run and explain why.

### Forbidden

- Do not refactor code.
- Do not alter schemas, collections, indexes, or data.
- Do not run migrations, seeds, resets, cleanups, or DB imports/exports.
- Do not change auth/session/permission implementations.
- Do not change dependencies or lockfiles.
- Do not change API contracts or endpoints.
- Do not delete files, modules, routes, components, or legacy docs.
- Do not change deployment/environment/secrets.
- Do not claim a feature is complete just because a page or endpoint exists.
- Do not mark tests as passed without running them and capturing evidence.

If a critical vulnerability is discovered, record severity, location, impact, and remediation guidance; do not patch it during Phase 0.

---

## 4. Mandatory Working Rules for AI Agents

1. Read `AGENTS.md`, `README.md`, `package.json`, architecture docs, and contribution guides first.
2. Confirm current branch, commit SHA, and working tree status. Do not overwrite existing user changes.
3. Build inventories from live source; never treat stale doc numbers as truth.
4. Back every significant claim with evidence: file path, symbol/function, route, or command output.
5. Distinguish clearly between:
   - `Verified`: directly checked.
   - `Partially verified`: partially checked.
   - `Inferred`: deduced from structure/code.
   - `Unknown`: insufficient evidence.
   - `Not tested`: test could not be executed.
6. Avoid terms like "complete", "production-ready", or "secure" without explicit criteria and evidence.
7. When docs contradict code, record both sides and treat live code as the current implementation; do not hide the contradiction.
8. When two code paths contradict each other, identify the active runtime entrypoint and note confidence.
9. Do not copy Nuxt/Vue/Nitro docs verbatim into Next/React guides.
10. Never include secrets or real customer data in Markdown, logs, screenshots, or test reports.
11. Make no changes outside Phase 0 even if a fix looks trivial.
12. Every conclusion must map to one of: keep as-is, verify further, needs owner decision, or schedule in a later phase.

---

## 5. Detailed Audit Workstreams

### Workstream A --- Repository & runtime baseline

Verify:

- Framework, runtime, package manager, Node version, and scripts.
- Next.js/React/Tailwind/UI library versions.
- App Router vs Pages Router; route groups, layouts, middleware.
- Server/client boundaries, server actions, API handlers.
- Build config, TypeScript config, ESLint config, aliases.
- Environment variables and validation logic.
- Deployment target, runtime assumptions, cron/background jobs if present.
- Git branch, latest commit, dirty files.
- Duplicate dependencies, unused packages, version mismatches.

Specifically verify the previously noted discrepancy: README describing Next.js 15 while `eslint-config-next` in the manifest may target major 16. Do not conclude from a single dependency; inspect `next`, React, ESLint config, and the actual lockfile.

**Output:** runtime/dependency baseline table, mismatches, executed commands, and results.

### Workstream B --- Feature & module inventory

Build a full inventory organized by module, not just folders. Groups seen in the repo requiring verification:

- CMS/content.
- Catalog/product.
- Commerce/orders.
- Inventory/stock.
- Purchasing/suppliers.
- Finance/payments/receivables/reports.
- HR/attendance/payroll.
- Shipping/fulfillment.
- Notifications.
- Providers/integrations.
- System/settings/users/roles.
- Portals or external user areas.

For each module, count and link:

- Route/page.
- UI components.
- API route/handler.
- Model/schema/collection.
- Service/repository.
- Validation/schema.
- Permission/policy.
- Tests.
- Docs.
- Cross-module workflows.

Do not assume a module is finished just because a folder or menu item exists.

Use these statuses:

---

Status | Meaning

---

`Complete-verified` | Primary flow and important error cases verified

`Implemented-partial` | Implemented but missing pieces or edge cases

`UI-only` | UI exists without a complete backend

`API-only` | API exists without a complete UI/flow

`Scaffold` | Skeleton or placeholder only

`Legacy` | Old code, no longer the active direction

`Missing` | Not found

`Unknown` | Insufficient evidence

**Output:** module inventory and feature completion matrix.

### Workstream C --- Legacy feature parity (`nuxt4-cms`)

Use `nuxt4-cms` as a business-requirements source, not a Next.js code blueprint.

Compare:

- Pages/screens and menus.
- API endpoints and HTTP methods.
- Database models/fields/relationships.
- Auth, roles, permissions, and menu visibility.
- Business rules, validation, and status transitions.
- Upload/media/storage.
- Search/filter/sort/pagination.
- Import/export.
- Notifications.
- Reports/dashboard.
- Background jobs/automation.
- Integrations and provider management.
- User-facing portals.

Map every feature as:

---

Legacy capability | Legacy evidence | TM Admin equivalent | Status | Gap | Recommendation

---

---

Not everything must be retained. Classify each item as:

- `Keep`: business capability still needed in TM Admin.
- `Rebuild`: keep business capability, reimplement natively in Next/React.
- `Replace`: superseded by a better approach.
- `Retire`: no longer needed; confirm with owner.
- `Defer`: push to a later phase.
- `Needs-owner-decision`: insufficient evidence.

Carefully check legacy counts previously recorded in docs (e.g., API handlers, models, pages, components, stores). Cite them only as historical numbers if they cannot be re-verified. Do not treat old counts as parity gates.

**Output:** `LEGACY_FEATURE_PARITY.md`.

### Workstream D --- API inventory & contract

Create the live API inventory:

- HTTP method + route.
- Module/owner.
- Authentication requirement.
- Authorization permission.
- Input schema.
- Output shape.
- Error contract/status codes.
- Side effects.
- Idempotency behavior.
- Pagination/filter/sort.
- Rate limiting or abuse protection.
- Audit logging.
- Tests.

Flag:

- Duplicate or overlapping endpoints.
- Unused/dead routes.
- API inventory docs out of sync with source.
- Endpoints missing input validation.
- Endpoints missing authorization.
- Inconsistent API error shapes.
- Mutating APIs missing idempotency.
- Tests calling deleted endpoints.

Never call mutating endpoints to "test" against live environments. Use only safe test environments confirmed not to touch real data.

**Output:** API inventory, contract gaps, and security findings.

### Workstream E --- Database & data model audit

Count and inventory models from actual source, including dynamically registered or indirectly imported models.

For each model:

- File and model name.
- Collection name.
- Fields/types/defaults.
- Required/unique/index definitions.
- References/embedded documents.
- Timestamps/soft delete.
- Tenant/app scope if present.
- Validation.
- Data ownership/module owner.
- API/service consumers.
- Migration/backfill assumptions.

Check for:

- Duplicate model or collection names.
- Missing or inappropriate indexes.
- Inconsistent reference relationships.
- Potential orphaned data.
- Soft-delete vs hard-delete semantics.
- Multi-tenant/app scoping where actually present.
- Transaction/session usage.
- Operations requiring atomicity.
- Possible race conditions.
- Schema docs diverging from source.

Do not dump data. Do not record real customer/user values in docs.

**Output:** `DATABASE_AUDIT.md`, model/collection matrix, and risk list.

### Workstream F --- Authentication, session, authorization & security

Audit each layer separately:

#### Authentication/session

- Session creation, verification, expiration, refresh.
- Cookie flags: HttpOnly, Secure, SameSite, Path, Domain.
- CSRF strategy.
- Session revocation/logout.
- Multi-instance behavior.
- Key management and rotation.
- Brute-force/rate limiting.
- Password hashing and reset flow.
- Error handling and logging.

#### Authorization

- Role/permission model.
- Resource/action checks.
- Server-side enforcement on every API/server action.
- Whether UI hiding is mistaken for a security boundary.
- Default-deny behavior.
- Permission cache invalidation.
- Local roles vs Hub roles/capabilities.
- Menu permissions vs API permissions.

#### Provider secrets

- Encryption/decryption implementation.
- Key source and fallbacks.
- Key versioning/rotation.
- Secret masking in responses/logs.
- Access control.
- Persistence and multi-instance consistency.

#### Specific points to verify from previous audit

- `server/auth/session.ts`: signs of signing-key fallback from `MONGODB_URI` or random in-memory key. Verify actual execution paths, triggering environments, and restart/multi-instance impact.
- `server/providers/runtime.ts`: signs of encryption-key fallback from `ADMIN_PASSCODE`, `TM_ADMIN_SERVICE_KEY`, `MONGODB_URI`, or random in-memory key. Verify and assess risk of losing decryption capability for stored data.
- `server/auth/guard.ts`: audit revocation logic and all DB error branches. Ensure revocation-check failures cannot accidentally allow revoked sessions.
- `.env.example`: compare optional/recommended labels against actual production requirements.

Do not assert a vulnerability without proving the execution path. Document severity, exploit precondition, impact, evidence, and remediation.

**Severity:**

- `Critical`: takeover, auth bypass, secret leak, or widespread data loss.
- `High`: permission bypass, session compromise, secret exposure, or major integrity issue.
- `Medium`: conditional missing control, operational risk, or limited data impact.
- `Low`: hardening, observability, or maintainability.
- `Info`: improvement/note.

**Output:** `API_SECURITY_AUDIT.md` and security remediation backlog.

### Workstream G --- Architecture & domain boundaries

Evaluate the current structure by module ownership.

Reference layout for evaluation (not a directive to refactor immediately):

```text
src/
  app/
  components/
  server/
    core/
      database/
      auth/
      rbac/
      security/
      validation/
      audit/
      events/
    modules/
      content/
      catalog/
      commerce/
      inventory/
      purchasing/
      finance/
      hr/
      shipping/
      notifications/
      providers/
      system/
    integrations/
      tm-hub/
      storage/
      ai/
```

The current structure may be kept if well justified. Do not move files en masse just to match the diagram above.

For each module, identify:

- Model/data owner.
- Public service API.
- Allowed caller modules.
- Disallow direct access to another module's internal model when a service contract can be used.
- Emitted and consumed events.
- Transaction boundaries.
- Audit requirements.
- Permission namespace.

Check for dependency cycles and misplaced business logic (UI/API/model).

**Output:** architecture map, dependency map, and domain boundary proposal.

### Workstream H --- Cross-module workflows

Analyze real workflows, especially:

#### Order-to-fulfillment

1. Create order.
2. Validate product/price/customer.
3. Reserve or deduct stock per policy.
4. Write stock movement.
5. Payment/receivable.
6. Create shipment/fulfillment.
7. Update order status.
8. Send notification.
9. Write audit trail.

Specify exact order, transaction boundaries, retries, idempotency, and recovery when a step fails. Do not assume all steps fit inside a single MongoDB transaction.

#### Purchasing-to-stock

- Purchase order.
- Supplier.
- Receiving.
- Stock movement.
- Cost update.
- Payables/finance.
- Audit.

#### HR attendance-to-payroll

- Attendance source.
- Approval/correction.
- Payroll calculation inputs.
- Locking/period close.
- Audit and permissions.

For each workflow, build a table:

---

Step | Module owner | Input | State change | Failure mode | Retry/idempotency | Audit

---

---

If a workflow does not exist in source, mark it as a future proposal; never describe it as current state.

**Output:** workflow map and consistency risk list.

### Workstream I --- TM Platform & TM Hub integration

Inspect current integrations and related docs:

- `@tuanmjnh/tm-hub-client`.
- Actually used `tm-platform` packages.
- Optional vs required configuration.
- Server-only vs client-safe imports.
- Next.js runtime compatibility.
- Error handling and timeouts.
- Retry/circuit breaker/caching.
- Secret handling.
- SSO identity mapping.
- RBAC/capability mapping.
- Remote config ownership.
- Media/storage/notification/AI relay boundaries.

Requirements:

- Do not import secret-bearing Hub clients into client bundles.
- Do not expose app secrets/service keys to the browser.
- Do not let Hub outages lock out the local app.
- Do not create two sources of truth for the same role/permission without explicit mapping.
- Do not force every app to use Hub.
- Document which capabilities are local, optional Hub, or Hub-only.
- Do not bring Vue packages into the React runtime.

**Output:** `TM_PLATFORM_INTEGRATION_AUDIT.md` or equivalent section inside architecture decisions.

### Workstream J --- UI/UX & design system

Audit:

- App shell, sidebar, topbar, breadcrumbs.
- Module navigation and permission visibility.
- Page layout consistency.
- Tables/lists/filters/search/pagination.
- Form validation and dirty state.
- Modals/dialogs/slideovers.
- Dropdown actions.
- Toast/loading/empty/error states.
- Responsive behavior.
- Keyboard/accessibility.
- Theme/tokens/typography/spacing.
- i18n if present.
- Reusable component boundaries.

Specifically check `UI_SHELL_ARCHITECTURE.md`: if it contains TM Studio specifics (MCP, Timeline Editor, Google avatar, or non-universal concepts), do not treat it as a shared shell standard for TM Admin.

Recommend splitting docs if helpful:

- `APP_SHELL_ARCHITECTURE.md`: shared app-agnostic shell.
- `TM_ADMIN_UI_SPEC.md`: TM Admin specifics.
- `MOBILE_INTERACTION_SPEC.md`: mobile navigation, sheets, responsive interaction.

No redesign in Phase 0; audit and propose only.

### Workstream K --- Tests, quality gates & operational readiness

Check:

- Unit tests.
- Integration tests.
- API tests.
- Component tests.
- E2E tests.
- Typecheck.
- Lint.
- Build.
- Coverage (if configured).
- Test data/fixtures.
- CI workflows.
- Health/readiness endpoints.
- Logging/observability.
- Backup/restore docs.
- Deployment and rollback.

Verify `scripts/verify-core.mjs`: if it calls removed endpoints or diverges from the API inventory, note it clearly. Separate: - Static verification. - Unit tests. - Integration tests. - E2E tests requiring a server. - Smoke tests requiring configured environments.

Do not mark `pnpm test` passed just because the script started; check assertions and exit code.

**Output:** quality baseline and production-readiness gap list.

---

## 6. Required Documentation Deliverables

Create inside `docs/audit/` (or follow repo conventions and record locations):

### 6.1. `MASTER.md`

Entrypoint doc for all AI agents: - TM Admin goals and scope. - Architecture overview. - Non-negotiable principles. - Links to audit/architecture/roadmap docs. - Current phase and status. - Absolute don'ts. - How to start a new task.

### 6.2. `CURRENT_STATE_AUDIT.md`

- Repo/runtime baseline.
- Module inventory.
- Verified page/API/model/component counts.
- Test/build status.
- Strengths, limitations, and technical debt.
- Source evidence links.

### 6.3. `LEGACY_FEATURE_PARITY.md`

- Feature matrix between `nuxt4-cms` and `tm-admin`.
- Keep/Rebuild/Replace/Retire/Defer/Owner decision.
- Gaps and high-level acceptance criteria.

### 6.4. `DATABASE_AUDIT.md`

- Model/collection inventory.
- Schemas/indexes/relationships.
- Ownership.
- Data integrity risks.
- Transaction/migration considerations.
- No real data or secrets.

### 6.5. `API_SECURITY_AUDIT.md`

- API inventory summary.
- Auth/session/RBAC findings.
- Provider secret findings.
- Input validation, rate limiting, audit.
- Severity and remediation backlog.
- Evidence and test status.

### 6.6. `ARCHITECTURE_DECISIONS.md`

Record decisions in ADR format: - Context. - Decision. - Alternatives. - Consequences. - Status: Proposed / Accepted / Rejected / Needs owner. - Owner questions.

At minimum include ADRs for: 1. Standalone-first, Hub-optional. 2. Local auth and Hub identity/SSO boundary. 3. Local RBAC and Hub capability mapping. 4. React UI and Vue UI package separation. 5. Database ownership/module boundaries. 6. Provider secret encryption/key rotation. 7. Cross-module events/transactions. 8. Legacy docs status and migration approach.

Do not self-mark `Accepted` for decisions awaiting owner approval.

### 6.7. `UPGRADE_ROADMAP.md`

Organize phases and tasks with: - Objective. - Dependencies. - Priority. - Scope. - Files/modules likely affected. - Risks. - Acceptance criteria. - Test requirements. - Rollback considerations. - Definition of Done.

Planned roadmap:

Phase | Objective

---

0 | Audit, documentation, owner decisions
1 | Security & core foundation
2 | Shared UI/app shell & developer experience
3 | Business modules and workflow completion
4 | Optional TM Hub/TM Platform integration
5 | E2E, performance, deployment and production readiness

Order may change if the audit proves necessary. Critical/High security issues must be addressed before expanding affected features.

### 6.8. `AI_IMPLEMENTATION_RULES.md`

Mandatory guide for post-Phase-0 agents: - Which docs to read first. - Coding conventions. - Architecture boundaries. - API/data/security rules. - Testing requirements. - Git/change discipline. - Stay inside task scope. - Do not alter accepted ADRs without approval. - Report evidence and file changes. - How to handle missing info or contradictory docs.

### 6.9. `AUDIT_EXECUTION_LOG.md`

- Date/commit/branch.
- Agent/tool/runtime if known.
- Executed commands.
- Results and exit codes.
- Inspected files.
- Skipped tests and reasons.
- Audit limitations.
- Pending items.

### 6.10. `OWNER_DECISIONS.md`

List of decisions needed from the owner, each with: - ID. - Context/evidence. - Options. - Recommendation. - Trade-offs. - Exact decision required. - Status.

Do not bury important questions inside long prose paragraphs.

---

## 7. Documentation Quality Criteria

- Write clear, concise documentation in English (preserving exact code/API/package/path identifiers).
- Use Markdown headings, tables, checklists, and internal links.
- Back every significant technical conclusion with a file path and symbol/line where possible.
- Record the audit date and commit SHA.
- Include no secrets.
- Avoid duplicating content across files; link to the canonical source doc.
- Include counting method and scope for every metric.
- State clearly what is "verified" vs "not verified".
- Every finding needs priority/severity and next action.
- Roadmaps must be concrete enough for agents to create tasks and implement immediately.

---

## 8. Acceptance Criteria --- Phase 0

Phase 0 is complete only when:

- [ ] Repo, branch, commit, and working tree confirmed.
- [ ] Root guidance docs read.
- [ ] Verifiable module/page/API/model inventory completed.
- [ ] Legacy feature parity matrix created.
- [ ] Docs cross-checked against source with major discrepancies noted.
- [ ] Auth/session/RBAC/provider secrets audited.
- [ ] Database models/collections/indexes audited.
- [ ] Standalone-vs-Hub boundary defined.
- [ ] React/Vue UI package compatibility assessed.
- [ ] Tests/lint/typecheck/build run or skip reasons documented.
- [ ] Architecture decisions and owner questions documented.
- [ ] Roadmap written with phases/tasks/acceptance criteria.
- [ ] AI implementation rules written.
- [ ] Zero runtime/source changes outside authorized docs scope.
- [ ] Zero secrets or personal data in outputs.
- [ ] Execution log sufficient for independent re-verification.

If any criterion is unmet, mark `BLOCKED` or `NOT VERIFIED`; never fake completion.

---

## 9. Recommended Execution Order

1. **Baseline:** git status, branch, commit, repo instructions, package manifest, env var names.
2. **Runtime map:** routes, pages, components, APIs, services, models.
3. **Feature map:** classify modules and completion statuses.
4. **Legacy parity:** compare business rules and data models.
5. **Security/data:** session, RBAC, provider secrets, database integrity.
6. **Architecture:** domain boundaries, workflows, Hub/Platform integration, UI system.
7. **Quality:** test scripts, CI, build, deployment readiness.
8. **Synthesis:** ADRs, owner decisions, roadmap.
9. **Review:** check links, metrics, evidence, secrets, and cross-doc consistency.
10. **Final report:** summarize findings, blockers, and proposed next phase.

Do not write a detailed roadmap before completing the inventory; avoid assumption-driven planning.

---

## 10. Final AI Report Format

When complete, reply using this structure:

### A. Executive summary

- Overall status.
- 3--7 top findings.
- Ready to start Phase 1? Why or why not?

### B. Verified metrics

- Modules/pages/APIs/models/tests.
- Scope and counting method.
- Metrics that could not be verified.

### C. Critical findings

ID | Severity | Finding | Evidence | Impact | Recommended phase

---

### D. Owner decisions

List decisions currently blocking design or implementation.

### E. Files created/updated

List doc paths and main contents.

### F. Commands/tests

Executed commands, exit codes, and results; explicitly note what was not run.

### G. Next action

Propose exactly one clearly scoped next step; do not begin it without owner confirmation.

---

## 11. Kickoff Directive

Start by reading repository instructions and checking Git status. Then execute Phase 0 across the workstreams above.

**Do not modify source code during this run.** If you spot a quick bug fix, log it in the backlog only. Prioritize accuracy, traceability, and durable documentation over speed.

The output must enable a fresh AI agent with zero project history to read `MASTER.md`, understand TM Admin's true architecture, know which docs are legacy, see what is verified, and execute Phase 1 without guessing.

# TM-Admin — Upgrade Brief: Canonical Data Management & Shared Mongo Contracts

**Repository:** <https://github.com/tuanmjnh/tm-admin>  
**Role:** TM data and business-operations administration app.  
**Goal:** Continue serving as the place where administrators create/edit/manage master data, while staying compatible with shared collection contracts from `tm-platform` so `tm-site` can connect to MongoDB independently and read the same data.

## 1. Agreed Architecture

- `tm-admin` is an independent application that connects to MongoDB via `@tuanmjnh/tm-mongo` and `mongoose`.
- `tm-site` is also an independent application with its own connection, models, repositories, and APIs.
- Both apps may share a single database/collections. Site is not required to call Admin HTTP APIs for every piece of storefront data.
- `tm-platform` provides shared data contracts, types, validation, constants, domain helpers, and shared infrastructure helpers.
- Admin holds primary administrative authority over products, categories, content, menus, configuration, and business workflows defined in the ownership matrix.
- Each app has its own Mongoose model runtime. Shared packages do not provide a singleton model/connection shared between the two apps.

### Ownership does not mean exclusive connection

Admin is where users manage master data; that does not mean Site cannot connect to MongoDB. Site may directly read collections authorized in the data ownership matrix. Write permissions must be defined separately per collection and operation.

## 2. Baseline from the previous audit

Audited snapshot:

- Commit `a53960ecfd9c2df56bcec2b8c25311bfbc2e0f22`.
- `docs/audit/OWNER_DECISIONS.md` contained an old D5 decision requiring Site to call only Admin HTTP APIs and never access Admin MongoDB. That decision conflicts with the new architecture and must be replaced by a new decision record rather than leaving two contradictory instructions side by side.
- `app/api/v1/public/bootstrap/route.ts` already exported header/footer/quick menus.
- Internal menu UI has groups, items, localized labels/URLs, parentId, sort order, link type, active flags, and new-tab behavior.
- Public bootstrap group filtering/position semantics showed signs needing re-verification.
- Contract docs previously drifted from implementation on query params, max limits, rate limits, and quick menu naming.
- CI at the snapshot failed before tests because `pnpm-lock.yaml` was missing while the workflow used frozen lockfile mode.

Agents must read the latest source, cross-check actual DB models/schemas, and re-verify each finding before making changes.

## 3. Required reading before implementation

- `docs/audit/OWNER_DECISIONS.md` and related decision records.
- `docs/api/TM_SITE_API_CONTRACT.md`.
- `server/models/**`, validators, serializers, repositories, and migrations.
- `app/api/**`, especially public/service routes.
- `components/admin/views/MenusView.tsx` and menu-related UI.
- Auth, RBAC, permission middleware, and system config.
- `package.json`, lockfiles, workspace config, and `.github/workflows/**`.
- Shared package docs/versions in `tm-platform`.

Do not print secrets or raw customer data during audits.

## 4. Update architecture and decision docs

Create a new decision record (or update per current convention) to replace the old D5. Required content:

1. `tm-admin` and `tm-site` are permitted to connect independently to the same MongoDB database.
2. Both use `tm-mongo`/Mongoose with separate connection lifecycles.
3. `tm-platform` is the canonical source for shared data contracts and shared pure libraries.
4. Each app owns its own Mongoose models, repositories, services, and APIs.
5. Admin governs master data and Admin-scoped workflows.
6. Site directly reads collections on the read allowlist.
7. Writes from Site are allowed only on a separate operation allowlist; order/stock/payment must enforce invariants and concurrency controls.
8. Every app must stay compatible with released collection contracts.
9. Mongo URI/credentials exist only in server runtime and must never be sent to the browser.

Remove or mark superseded any old guidance claiming Site must never access Mongo. Do not rewrite decision history in a way that erases traceability; clearly record that the old decision has been superseded.

## 5. Shared data contracts integration

When `tm-platform` publishes the data-contract package:

- Use the compatible version in Admin.
- Import canonical Zod schemas/types/constants from public package exports.
- Do not copy/paste schemas into a separate untested set of types.
- Keep Mongoose models local; do not move runtime models into the package.
- Add tests proving documents produced by Admin models parse against the shared schemas.
- Check defaults, nested fields, ObjectId representation, timestamps, soft-delete, locale, active/published state, and enum compatibility.
- Separate persisted document contracts from public API DTOs; public endpoints must use field-filtered DTOs.

If a shared contract conflicts with existing data, report the mismatch and propose a migration/compatibility plan. Do not arbitrarily modify production data or rename collections.

## 6. Collection ownership and compatibility matrix

Create `docs/architecture/DATA_OWNERSHIP_MATRIX.md` (or equivalent existing path) covering every collection:

| Attribute | Required content |
|---|---|
| Collection | Exact MongoDB collection name |
| Canonical contract | Package + schema/version |
| Admin role | Own / read / write / admin-only |
| Site role | Read / write limited / none |
| Sensitive fields | Internal/private/secret fields that must be filtered |
| Indexes | Existing indexes and query patterns |
| Lifecycle | Create/edit/delete/soft-delete/publish |
| Migration | Backward compatibility and required migrations |

Do not assume every collection is writable by both apps. Indicative guidance to verify:

- Menu/config/catalog/content: Admin manages; Site reads public-visible projections/fields.
- Orders: Admin manages/tracks; Site may create orders via an approved operation, but must not arbitrarily change administrative states.
- Inventory/pricing: Admin manages; Site reads only for display and uses fresh data at checkout.
- Site-specific cache/analytics/session: if needed, use separate clearly namespaced collections owned by Site; do not mix into Admin collections.

## 7. Menu management and public data

Admin is the menu management console. Verify and complete:

- MenuGroup position/location compatibility with `header`, `footer`, `quick`, or actual finalized values.
- MenuItem group relation, parentId, sortOrder, active, linkType, localized label/href, and openInNewTab.
- Inactive groups must not be publicly serialized or must follow the finalized rule.
- Inactive items must not appear in public trees.
- Parent-child trees have stable ordering and handle orphans/cycles safely.
- Do not let a document default `location: header` accidentally override group position if the business rule derives location from the group. Choose one source of truth and migrate/serialize consistently.
- URL sanitization must block unsafe `javascript:`/`data:` schemes and handle internal/external links cleanly.
- Locale fallback must match the shared contract.

Public bootstrap/menu endpoints must export sufficient metadata for Site to render correctly, not just flattened label/href pairs. If Site connects to Mongo directly, HTTP endpoints may still serve other integrations, but must not be a hard dependency for Site.

## 8. Public data privacy and query consistency

- Separate persisted documents from public projections.
- Expose only published/active products/categories/content per business rules.
- Verify stock/variant/internal cost/customer fields are never exposed unintentionally.
- Use explicit select/projection/serializer allowlists; never return raw Mongoose documents.
- Keep rate-limit/cache policies documented and tested in sync with implementation.
- API contract docs must match actual query params, limit caps, response envelopes, menu naming, and error codes.
- If Admin exposes public APIs, keep them as an independent consumer interface; do not force Site to use them.

## 9. Commerce/data writes and coordination with Site

If Site needs to create orders directly in the same database, both apps must agree on the order contract before enabling the feature:

- Admin order reader/detail/list must understand documents created by Site.
- Customer/address/items/pricing/tax/shipping/discount snapshots must have clear semantics.
- Site must revalidate price/availability on the server from live data; never trust browser-submitted totals/prices/discounts.
- Stock updates/reservations must be atomic or transactional as supported by the Mongo deployment.
- Include idempotency keys to prevent double-submit.
- Keep order state and payment state separate; never mark paid without trustworthy payment confirmation.
- Record required audit metadata without storing sensitive payment card details.
- If safe concurrency/transaction handling is not ready, keep production checkout disabled instead of creating fake orders.

Admin should not depend on Site runtime code to read orders; the shared schema/domain contract is the compatibility boundary.

## 10. CI and testing

Resolve the CI failure observed at the snapshot:

- Workflow runs `pnpm install --frozen-lockfile` while the repo lacked `pnpm-lock.yaml`.
- Verify the actual package manager, pin versions, commit the right lockfile, and keep installs reproducible.
- Do not fix this by removing `--frozen-lockfile` to hide reproducibility failures.

Required:

- `lint`, `typecheck`, unit tests, integration tests, build.
- Model/contract parity tests for priority collections.
- Tests for menu serialization, group active/location, nested tree, URL sanitization, and locale fallback.
- Public privacy tests.
- Tests for RBAC/permissions and server-only Mongo access.
- Database integration tests use test DB/fixtures; never touch production databases in CI.

## 11. Implementation phases

### Phase 0 — Audit current main

- Verify SHA and status.
- Inventory models, collection names, indexes, API contracts, RBAC, and current CI.
- Mark each prior audit finding `confirmed`, `fixed`, `drift`, or `unknown`.
- Do not modify code.

### Phase 1 — Replace obsolete D5 architecture decision

- Create a new decision record.
- Update architecture README/API docs to align with Site direct Mongo access.
- Create/complete the ownership matrix.

### Phase 2 — Align models with `tm-platform`

- Install the shared data-contract package after release.
- Refactor duplicate schemas/types carefully.
- Add model-contract parity tests.
- Do not alter persisted schemas without a migration plan.

### Phase 3 — Stabilize Admin data producers

- Fix menu group/location/active serialization if tests confirm defects.
- Standardize public-visible states and serializers.
- Sync API docs with real code.
- Ensure indexes/constraints reflect real queries and uniqueness rules.

### Phase 4 — Commerce interoperability

- Finalize order/inventory/payment data contracts with Site.
- Verify Admin order UI/API can read Site-created orders.
- Add integration tests; keep production checkout disabled until all invariants pass.

### Phase 5 — CI, docs, release

- Fix lockfile/CI.
- Run typecheck/lint/test/build.
- Update docs and report consumer compatibility.

## 12. Acceptance criteria

- [ ] Old D5 is clearly superseded; no contradictory docs remain.
- [ ] Data ownership/read-write matrix exists for every collection.
- [ ] Admin model outputs are compatible with shared data contracts.
- [ ] Menu groups/items have consistent semantics and complete public trees.
- [ ] Public serializers never leak sensitive/internal fields.
- [ ] API docs match the current implementation.
- [ ] Admin can read/display valid Site-created orders per the agreed contract.
- [ ] Mongo access is server-runtime only; no credential leaks.
- [ ] CI succeeds from a clean checkout with a reproducible lockfile.
- [ ] Tests use test DB/fixtures and never touch production data.

## 13. Agent authority limits

Agents must NOT unilaterally:

- Run migrations/destructive commands on production databases.
- Change Mongo database names, collection names, field names, or unique indexes without migration/approval.
- Modify login, RBAC, or existing admin permissions outside the audited scope.
- Delete API endpoints solely because Site no longer requires them.
- Enable production checkout/payment before atomicity, idempotency, and order visibility are proven.
- Merge to `main`, publish packages, or deploy unless explicitly requested.

## 14. Final report

The agent must list commit SHA, updated decision records, collection ownership matrix, compatible models/contracts, resolved API/docs drift, tests/commands and results, unrun migrations, risks, and open owner decisions.

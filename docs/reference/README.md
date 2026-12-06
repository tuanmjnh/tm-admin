# Reference snapshot — `nuxt4-cms`

> Read-only copy of the `nuxt4-cms` documentation, kept inside `tm-admin` so this
> repository carries every document needed to work on TM-Admin without the other
> checkout present.

## Provenance

| Field | Value |
|---|---|
| Source repository | `nuxt4-cms` |
| Source commit | `f2192f9abfe1fbca13649d6c7d059790fa2b2b32` |
| Copied on | 2026-12-06 |
| Source paths copied | `nuxt4-cms/docs/**` (34 files), `nuxt4-cms/AGENTS.md`, `nuxt4-cms/README.md` → `PROJECT_README.md` |
| Copy location | `tm-admin/docs/reference/nuxt4-cms/` |

`nuxt4-cms` is a read-only reference source (`D0 = B`, `D6 = A`, see
[`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md)): TM-Admin is this
repository, and nothing in `nuxt4-cms` is edited. This snapshot is
documentation only: no source code, no `.env`, no lockfile, no build output. It
is a convenience copy — the live checkout is the authority when the two differ.

## What the snapshot contains

| Path | Content |
|---|---|
| `nuxt4-cms/INDEX.md` | Documentation index of the source repository |
| `nuxt4-cms/ARCHITECTURE.md` | Runtime, layers, data flows, tech stack (84 KB) |
| `nuxt4-cms/ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md` | Target architecture for modular TM-Admin + TM-Site |
| `nuxt4-cms/API_REFERENCE.md` | Endpoint reference (363 routes at snapshot time) |
| `nuxt4-cms/AUTH_SESSIONS.md` | Auth, tokens, sessions, RBAC |
| `nuxt4-cms/ENVIRONMENT.md` | Environment variables and defaults |
| `nuxt4-cms/DEPLOYMENT.md`, `nuxt4-cms/PWA.md` | Deployment targets, PWA and service worker |
| `nuxt4-cms/CONNECT_PROVIDERS.md`, `nuxt4-cms/NOTIFICATIONS.md` | Provider connections, notifications and push |
| `nuxt4-cms/QUICK_REFERENCE.md`, `nuxt4-cms/nuxt4-cms.md` | Cheatsheet, project overview |
| `nuxt4-cms/AI_UPGRADE_SPEC.md` | Earlier upgrade specification |
| `nuxt4-cms/blueprint/00`…`06` | Conversion blueprint: runtime, database, modules, stack, components, UI and interaction spec |
| `nuxt4-cms/modules/*.md` | Per-domain references: system, catalog, content, commerce, quotation, shipping, POS, inventory, inbound, order workflow, finance, HR |
| `nuxt4-cms/AGENTS.md` | Mandatory repository rules of the source project |
| `nuxt4-cms/PROJECT_README.md` | Source `README.md` (overview, quick start, scripts) |

## Reading status of the snapshot

- `Verified` at copy time: file list, byte sizes and the source commit above.
- `Current` for direction since 2026-12-06: `blueprint/` was written 2026-12-04
  for a Next.js port of `nuxt4-cms` into `tm-admin`, which is the decided
  direction again (`D0 = B`). Read it as the port's design reference — tokens,
  interaction patterns and the module behaviour catalogues — while checking its
  numbers against the current source; it describes `nuxt4-cms` as of
  2026-12-04, not as of today.
- `Partially verified`: link targets inside the snapshot point at the original
  repository layout. Links into source (`../server/models/User.ts`,
  `../.env.example`, `../../app/...`) are dead here by design, because no source
  tree was copied. Links between snapshot documents work.
- Historical wording inside the snapshot: `nuxt4-cms/audit/README.md` still
  mirrors `nuxt4-cms`'s earlier wording ("open decisions, including `D0`");
  [`../audit/OWNER_DECISIONS.md`](../audit/OWNER_DECISIONS.md) is authoritative
  (`D0 = B`, `D6 = A` decided 2026-12-06). Likewise, the older root-level
  `nuxt4-cms/` directory in `tm-admin` predates this snapshot and is superseded
  by `docs/reference/nuxt4-cms/`.

## Refreshing the snapshot

Run from the `tm-admin` repository root, with `nuxt4-cms` checked out next to it:

```bash
rm -rf docs/reference/nuxt4-cms
mkdir -p docs/reference/nuxt4-cms
cp -r ../nuxt4-cms/docs/. docs/reference/nuxt4-cms/
cp ../nuxt4-cms/AGENTS.md docs/reference/nuxt4-cms/AGENTS.md
cp ../nuxt4-cms/README.md docs/reference/nuxt4-cms/PROJECT_README.md
sed -i 's|(\.\./\.\./tm-admin/docs/audit/|(../../audit/|g; s|(\.\./README\.md)|(PROJECT_README.md)|g' docs/reference/nuxt4-cms/INDEX.md
```

Then update the commit and date in the provenance table above, and replace the
`audit/README.md` inside the snapshot with the pointer described in
[`nuxt4-cms/audit/README.md`](nuxt4-cms/audit/README.md).

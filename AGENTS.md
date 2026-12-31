# AGENTS.md — Mandatory Standards for TM-Admin

All AI coding agents and developers working on `tm-admin` **MUST** strictly follow the architecture, execution rules, API/Auth/Data contracts, and Client/Server boundary rules defined in the official project documentation.

### Mandatory Reading Order Before Editing Code

1. [docs/README.md](docs/README.md) — Map of the self-contained documentation set (`tm-admin` is the primary working repository per `D0 = B` Next-first; `nuxt4-cms` is read-only reference per `D6 = A`).
2. [docs/audit/MASTER.md](docs/audit/MASTER.md) — Program entry point (phases `A0`–`A5`), 7 invariant rules (§5), and drifted-documents table (§4).
3. [docs/audit/AI_IMPLEMENTATION_RULES.md](docs/audit/AI_IMPLEMENTATION_RULES.md) — Mandatory rules for AI agents: scope discipline, prohibitions (§3), verification gate (§4), evidence labels (§5), and API/Auth/Data/UI/Docs/Commit rules.
4. [docs/audit/OWNER_DECISIONS.md](docs/audit/OWNER_DECISIONS.md) & [docs/audit/ARCHITECTURE_DECISIONS.md](docs/audit/ARCHITECTURE_DECISIONS.md) — Settled decisions (`D0 = B`, `D1 = A`, `D2 = B`, `D6 = A`, `D7 = A`), open decision gates (`D3`–`D5`), and 9 ADRs (`ADR-001`–`ADR-009`).
5. [docs/audit/UPGRADE_ROADMAP.md](docs/audit/UPGRADE_ROADMAP.md) — Task roadmap `A1`–`A5`, acceptance criteria, and findings backlog (`F-*`, `S-*`, `R-*`).
6. Technical & domain audit docs for the area being modified:
   - Security & data: [docs/audit/DATABASE_AUDIT.md](docs/audit/DATABASE_AUDIT.md), [docs/audit/API_SECURITY_AUDIT.md](docs/audit/API_SECURITY_AUDIT.md), [docs/audit/API_INVENTORY.md](docs/audit/API_INVENTORY.md).
   - App architecture: [docs/architecture/AUTH_AND_RBAC.md](docs/architecture/AUTH_AND_RBAC.md), [docs/architecture/MODULE_SPECS.md](docs/architecture/MODULE_SPECS.md), [docs/architecture/UI_ARCHITECTURE_GUIDE.md](docs/architecture/UI_ARCHITECTURE_GUIDE.md).
   - Environment, testing & operations: [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md), [docs/TESTING.md](docs/TESTING.md), [docs/deployment/RUNBOOK.md](docs/deployment/RUNBOOK.md), [docs/deployment/tenant-deployment.md](docs/deployment/tenant-deployment.md).
   - Integrations & data contracts: [docs/integration/app-managed-providers.md](docs/integration/app-managed-providers.md), [docs/integration/tm-platform-packages.md](docs/integration/tm-platform-packages.md), [docs/data/company-brand-contract.md](docs/data/company-brand-contract.md), [docs/data/content-contract.md](docs/data/content-contract.md).
7. Domain reference docs from `nuxt4-cms` (read-only): [docs/reference/README.md](docs/reference/README.md) and `docs/reference/nuxt4-cms/` (including `ARCHITECTURE.md`, `ARCHITECTURE_CONSOLIDATION_TM_ADMIN_SITE.md`, `blueprint/00`–`06`, and `modules/*.md`). **Do NOT** edit any file in the `nuxt4-cms` repo (the old root copy was cleaned up on 2026-12-06).

> **Historical docs note:** `docs/migration/*` and `docs/start/*` (including [docs/start/00-IMPLEMENTATION-OVERVIEW.md](docs/start/00-IMPLEMENTATION-OVERVIEW.md)) are historical and partly out of sync with the current codebase (except `migration/04` and the auth section of `start/00`, which were rewritten for standalone auth). Whenever docs conflict with source code, **source code is the current truth**.

---

## 1. Standard Frontend Architecture (React + Tailwind CSS + shadcn/ui) & Component Reuse (MANDATORY)

1. **Unified UI stack (`React + Tailwind CSS + shadcn/ui`)**:
   - The entire application **MUST** be built on **React 19 + Tailwind CSS v4 + shadcn/ui** (`components.json`, Radix UI primitives, `class-variance-authority`, `cn()` from `@/lib/utils`, icons from `lucide-react`).
   - **Primitive Layer (`components/ui/`)**: Use and extend standard **shadcn/ui** primitives (`Card`, `Button`, `Badge`, `Tooltip`, `Dialog`, `DropdownMenu`, `Popover`, `Select`, `Switch`, `Tabs`, `Input`, `Textarea`, `Sonner`). Do not write ad-hoc custom CSS or duplicate HTML markup when a shadcn/ui primitive exists.
   - **Composite Layer (`components/tm-ui/`)**: Shared layout components (`Page`, `BentoGrid`, `BentoCard`, `GridList`, `ResponsiveModal`, `ConfirmModal`, `ResponsiveSlideover`, `MediaPickerModal`, `RichTextEditor`) must compose primitives from `components/ui/` (e.g., `BentoCard` wraps `shadcn/ui Card` and always keeps standard padding `p-4 sm:p-5` even when `bodyClassName` is passed).
2. **Component Reuse First**:
   - Before writing new UI, **MUST** check and reuse existing components in `components/ui/` and `components/tm-ui/`.
   - **Priority 1**: Add standard **shadcn/ui** components into `components/ui/` or reuse from the ecosystem into `components/tm-ui/`.
   - **Priority 2**: Only create a new component in `components/tm-ui/` when none exists; design it independently (`labels` prop or `useI18n()` synced for both `vi`/`en`) with no untranslated hardcoded text.
   - **Forbidden**: Re-implementing card, modal, dropdown, password input, toolbar filter, or table markup manually inside individual business views.
3. **Clean, Minimal Interface**:
   - Only display stat cards, filters, or options for **connected providers / integrations or datasets that actually exist**; hide unconnected providers completely to avoid visual clutter.
   - All menu labels, page titles, buttons, filters, dialogs, and error messages **MUST** go through the i18n dictionary (`lib/i18n/messages.ts`) with full Vietnamese (`vi`) and English (`en`) parity.

---

## 2. Lists, Actions & Mobile Context Menu Standards

1. **List Rendering (`GridList.tsx`)**:
   - All data listing pages **MUST** use `GridList` (`components/tm-ui/GridList.tsx`) supporting both **`viewMode: 'list' | 'grid'`**, paired with `ViewModeToggle` as **icon + tooltip** (`shadcn/ui Tooltip`) inside toolbar slot `#right`.
   - The list footer displays the total record count and only shows a spinner while `loading`; avoid extra status text when idle.
2. **Dropdown Actions & Context Menu (Desktop + Mobile)**:
   - Row/card actions **ALWAYS** use **Dropdown Actions** (`DropdownMenu` placed in the rightmost column on rows or top-right corner on cards; prefer icon + tooltip).
   - **Full Context Menu & Mobile support**:
     - Desktop: support right-click (`onContextMenu`) or the `...` button opening `DropdownMenu` via Radix Portal.
     - Mobile / touch devices: support opening **Context Menu / Action Sheet** (`BottomActionSheet`) on long-press or action button tap for one-handed use.
3. **Toolbar & Filters**:
   - Primary search input sits on the left (`#left`); filters (`FilterPopover`), view mode toggles, and secondary actions sit on the right (`#right`).
   - When there is more than one secondary filter, group them inside a popover so layouts never break on narrower viewports.

---

## 3. UI, Buttons, Typography & Layout Standards

1. **Buttons**:
   - **MUST** use `Button` (`components/ui/button.tsx`) or standard system classes.
   - All buttons use `font-normal` (`400`), `rounded-md` (`0.375rem`), height `h-7`, `h-8`, or `h-9` (depending on compact/modal context); **do NOT** use `rounded-xl`, `font-bold`, or `font-semibold`.
2. **Typography & BentoCard**:
   - UI font: `Be Vietnam Pro` (`vi` + `en`); numbers/codes/SKUs: `JetBrains Mono` (`font-mono tabular-nums`).
   - Headings: Hero `h1` (`text-base sm:text-lg font-medium`), Page `h1` (`text-sm sm:text-base font-medium`), Section `h2` (`text-xs sm:text-sm font-medium`), Card `h3` (`text-xs font-medium`).
   - `BentoCard`: padding `p-4 sm:p-5` (Hero `p-5 sm:p-6`); pass flex layout (`justify-between gap-*`) via `bodyClassName`, not directly in `className`.
3. **Layout, Scroll & Dark/Light Mode**:
   - Shell uses `h-dvh overflow-hidden flex`; sidebar and main content scroll independently with `min-h-0`, max content width `max-w-[1600px]`, `data-scroll-behavior="smooth"`, thin `6px` custom scrollbar.
   - All border, background, and hover colors must use CSS variables (`--tm-hairline*`, `--tm-surface-*`) or include a matching `dark:hover:` variant (never bare `hover:bg-slate-*` without `dark:hover:`).

---

## 4. Form Controls, Validation & Radix Portal Overlays

1. **Inputs & Textareas**:
   - All text inputs use `AppInput` / `AppTextarea` (`components/ui/input.tsx`, `components/ui/textarea.tsx`) with `maxLength`, character counter, and **Zod** validation.
   - All password / API key inputs **MUST** use `AppPasswordInput` (`components/ui/input.tsx`) so the visibility toggle icon stays vertically centered and consistent across the app.
2. **Selects**:
   - All `<select>` controls use `AppSelect` / Radix `Select` (`components/ui/select.tsx` via Portal); **do NOT** use native browser `<select>` elements that mismatch borders/colors in Dark Mode.
3. **Overlays**:
   - Every `Modal`, `Slideover`, `Popover`, `DropdownMenu`, `ConfirmModal`, and `BottomActionSheet` must render via **Radix UI Portal** (or dedicated portal); **do NOT** use `position: absolute` inside tables/cards where `z-index` gets clipped.
   - All delete, disconnect, or destructive actions must require confirmation via `ConfirmModal`.

---

## 5. Real Data, Architecture & Pre-Completion Checks

1. **Real MongoDB Data (No Runtime Demo Data)**:
   - Do not initialize business state with fake `INITIAL_*` arrays. All screens read/write directly through `/api/*` against MongoDB (`sen-tuan`), displaying clear loading/empty states.
   - Backend serializers must safely handle legacy production documents (e.g., data inherited from `nuxt4-cms` in `sen-tuan`).
2. **Client / Server Boundary & Runtime**:
   - Client code (`app/` except `app/api/`, `components/`, `lib/`) must never import `@/server/*`, `mongoose`, `node:crypto`, or read secrets.
   - Do not set `output: 'standalone'` or `transpilePackages: ['motion']` in `next.config.ts`.
   - Every API route handler must declare `export const runtime = 'nodejs'`, enforce auth/permission guards before reading request bodies (`requireWorkspacePermission`, `requirePermission`, `requireRootUser`, `requireAdminOrServiceKey`, `requireAuthenticatedUser`), and never return raw Mongoose documents in public responses.
3. **Standalone Auth & Fail-Closed Portal**:
   - The app uses internal standalone auth (4 routes `/api/auth/{login,logout,me,refresh}`); production requires `AUTH_SESSION_SECRET` (>= 32 chars, fail-closed if missing) and `revoked_sessions` must fail closed on DB errors.
   - Portal routes (`/api/v1/portal/my-*`) resolve customer/supplier records only via session account id (`hubUserId`) or `Account.linkedEntityCode` (non-unique index per `D2 = B`); never fall back to matching by account `email`.
4. **Mandatory Verification After Every Edit**:
   - Run `pnpm exec tsc --noEmit && pnpm run lint && pnpm run check:boundary` and ensure exit code `0`, 0 errors, and 0 boundary violations (restore `tsconfig.tsbuildinfo` if `tsc` modifies it unexpectedly).
   - Update [docs/audit/AUDIT_EXECUTION_LOG.md](docs/audit/AUDIT_EXECUTION_LOG.md) and related status tables as required by [docs/audit/AI_IMPLEMENTATION_RULES.md](docs/audit/AI_IMPLEMENTATION_RULES.md).
5. **Single Lockfile Policy: `pnpm-lock.yaml` (MANDATORY)**:
   - The repository commits **only one lockfile: `pnpm-lock.yaml`** (`package-lock.json`, `bun.lock`, and `bun.lockb` are listed in `.gitignore` and must never be committed).
   - Any change to `package.json` (adding, removing, or upgrading dependencies/devDependencies) **MUST** update `pnpm-lock.yaml` via `pnpm install` (or `pnpm install --lockfile-only`) in the same edit/commit.
   - If an external tool (such as AI Studio using `npm`) modifies `package.json`, run **`pnpm install`** locally and commit both `package.json` and `pnpm-lock.yaml` before pushing so GitHub CI (`pnpm install --frozen-lockfile`) stays green.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

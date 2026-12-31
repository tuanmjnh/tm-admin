# UI Architecture Guide (`tm-admin`)

> Technical reference for UI architecture, reusable components, `GridList`, Desktop/Mobile Context Menus, Forms, and Overlays in `tm-admin`.

---

## 1. Reusable Component Inventory

Before creating a new component, check the existing inventory below:

### 1.1. Primitives (`components/ui/`)
- [button.tsx](../../components/ui/button.tsx): Standard `Button` (`font-normal`, `rounded-md`, `h-7`/`h-8`/`h-9`, glass/primary/danger/ghost variants).
- [input.tsx](../../components/ui/input.tsx):
  - `AppInput`: Supports `maxLength`, automatic character counter, realtime Zod validation, and `endAdornment`.
  - `AppPasswordInput`: Standard password / API key input across the entire app (eye toggle precisely centered on `<input>`, separated from character counter).
- [textarea.tsx](../../components/ui/textarea.tsx): `AppTextarea` with `maxLength`, character counter, and Zod validation.
- [select.tsx](../../components/ui/select.tsx): `AppSelect` & Radix `Select` / `SelectContent` / `SelectItem` (Portal-rendered, Dark/Light Mode synced).
- [dialog.tsx](../../components/ui/dialog.tsx), [popover.tsx](../../components/ui/popover.tsx), [dropdown-menu.tsx](../../components/ui/dropdown-menu.tsx), [switch.tsx](../../components/ui/switch.tsx), [tabs.tsx](../../components/ui/tabs.tsx), [badge.tsx](../../components/ui/badge.tsx).

### 1.2. Platform UI Kit (`components/tm-ui/` — Centralized export via [index.ts](../../components/tm-ui/index.ts))
- [Page.tsx](../../components/tm-ui/Page.tsx): Page title shell, subtitle, toolbar, and responsive actions.
- [GridList.tsx](../../components/tm-ui/GridList.tsx): List renderer supporting **`viewMode: 'list' | 'grid'`**, multi-select, sorting, **right-click Context Menu (desktop)**, **long-press / `BottomActionSheet` (mobile)**, and loading/empty states.
- [TreeMenu.tsx](../../components/tm-ui/TreeMenu.tsx): Hierarchical tree (ported from `HeTreeMenu.vue`) supporting **Drag & Drop reorder & nesting (`before | inside | after`)**, cycle prevention, expand/collapse, multi-select checkboxes, `RowActions`, Context Menu, and Mobile `BottomActionSheet`.
- [FilterPopover.tsx](../../components/tm-ui/FilterPopover.tsx): Filter button + Radix Portal Popover for slot `#right` (supports `popover` prop when > 1 filter is needed).
- [ViewModeToggle.tsx](../../components/tm-ui/ViewModeToggle.tsx): `list` / `grid` toggle synced with `GridList`.
- [ListFooter.tsx](../../components/tm-ui/ListFooter.tsx): Clean list footer showing total record count and `loading` state.
- [RowActions.tsx](../../components/tm-ui/RowActions.tsx) & [DropdownMenu.tsx](../../components/tm-ui/DropdownMenu.tsx): Portal-rendered action menu + Mobile Sheet.
- [StatusBadge.tsx](../../components/tm-ui/StatusBadge.tsx): Dark/Light Mode synced status badge with safe fallbacks.
- [EmptyState.tsx](../../components/tm-ui/EmptyState.tsx): Shared empty state component.
- [BentoGrid.tsx](../../components/tm-ui/BentoGrid.tsx): `BentoGrid` & `BentoCard` (padding `p-4 sm:p-5`; pass flex classes via `bodyClassName`).
- [ResponsiveModal.tsx](../../components/tm-ui/ResponsiveModal.tsx): `ResponsiveModal`, `ConfirmModal`, `BottomActionSheet`.
- [ResponsiveSlideover.tsx](../../components/tm-ui/ResponsiveSlideover.tsx): Right-side drawer for edit forms and detail previews.
- [RichTextEditor.tsx](../../components/tm-ui/RichTextEditor.tsx): Editor supporting TipTap & TinyMCE, H1–H3, Strikethrough, Align Justify, HR, Table, Link, Image, YouTube Embed, Media Gallery, and Emoji.

---

## 2. Ecosystem Component Reuse & Conversion Workflow

1. **Reuse first**: Always prefer importing from `components/tm-ui/` or `components/ui/`.
2. **Convert from sibling sources**: If a component is missing from `tm-admin`, check:
   - `tm-hub/app/components` (sibling checkout; e.g., `FilterPopover`, `ViewModeToggle`, `ListFooter`, `RowActions`, `StatusBadge`, `ModelSelect`, `IoModal`, `CloudinaryPicker`, `JsonEditor`, `Barcode`/`QrCode`).
   - `tm-platform/packages/tm-ui` (sibling checkout; Vue package — reference tokens and naming conventions only, do not import).
   - `nuxt4-cms/app/components` (docs: [`../reference/nuxt4-cms/`](../reference/nuxt4-cms/))
3. **Multi-app isolation standard**: Components in `components/tm-ui/` accept copy via a `labels` prop (with defaults) and events via callback props, with no direct dependency on `AdminWorkspace`, enabling reuse in `tm-site` or future extraction into `tm-platform`.

---

## 3. `GridList`, Dropdown Actions & Mobile Context Menu Standards

- **Dual view modes**: Every list screen must pass `viewMode` (`'list' | 'grid'`) into `<GridList>` so users can switch smoothly between table (`list`) and card (`grid`) layouts on desktop and mobile.
- **Dropdown Actions**:
  - Placed in the rightmost column (`list` mode) and top-right corner of the card (`grid` mode).
  - Prefer compact icon buttons (`MoreHorizontal` / primary action icon) with `title`/tooltip rather than wide rows of text buttons.
- **Context Menu & Mobile Support**:
  - Support right-click (`onContextMenu`) on desktop and long-press / action button tap on mobile to open `BottomActionSheet` / `DropdownMenu` via Portal (never clipped by `overflow-hidden`).

---

## 4. Tokens & Dark/Light Mode Consistency

- **Borders & Surfaces**: Use `border-[var(--tm-hairline)]`, `border-[var(--tm-hairline-strong)]`, `bg-[var(--tm-surface-solid)]`, and `bg-[var(--tm-surface-subtle)]`.
- **Hover States**: Always pair with Dark Mode variants (e.g., `hover:bg-slate-200/70 dark:hover:bg-white/10`); never use bare light hover classes on dark surfaces.
- **Color Scheme**: Keep `color-scheme: light` on `:root` and `color-scheme: dark` on `.dark` in `app/globals.css`.

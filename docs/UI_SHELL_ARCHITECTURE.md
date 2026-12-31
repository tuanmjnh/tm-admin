# TM Studio Adaptive UI Shell Architecture (Desktop & Mobile)

Specification for the overall interface shell (**AppShell**, **Header**, **3-Mode Sidebar + Hover Flyout**, **Layered Content Width**, **Quick Settings SlideOver**, **One-Hand Mobile Bottom Bar & Bottom Sheets**) used in `tm-studio-gemini` and referenced across ecosystem web/PWA apps (`tm-document`, `tm-admin`, etc.).

---

## 1. Viewport Layout Overview

The application uses a full-viewport shell `h-[100dvh] w-full overflow-hidden flex` with the primary layout breakpoint at **`lg` (`1024px`)**:

- **Desktop (`>= 1024px`):** Left sidebar (3 modes) + main column containing the global header above an independently scrollable viewport (`main`).
- **Mobile / Tablet (`< 1024px`):** Left sidebar completely hidden, no Hamburger button in the top header; navigation and page actions move into a **one-handed Bottom Bar** paired with **Bottom Sheets** sliding up from below.

```mermaid
flowchart LR
  Shell["Studio Shell (h-100dvh, overflow-hidden)"]
  Shell --> Sidebar["Desktop Sidebar (lg+ only, 3 modes)"]
  Shell --> Col["Main Column (flex-1 min-w-0 flex-col)"]
  Col --> Header["Global Header (h-14, 2-line Title + Desc)"]
  Col --> Viewport["Main Viewport (min-h-0 flex-1 overflow-x-hidden)"]
  Col --> MobileBar["Mobile Bottom Bar (lt lg, pb-safe, 1-hand L/R)"]
  Shell --> Overlays["QuickSettings SlideOver / Auth Modal / MobileBottomSheets"]
```

---

## 2. Global Header Structure (`<header>`)

Fixed height **`h-14` (`56px`)**, divided into **2 zones** (`justify-between gap-2 px-3 sm:px-4`):

### 2.1. Left — Page Identity (2 lines)
- **No** Hamburger button on mobile (`lg:hidden`).
- When Desktop Sidebar is **completely hidden (`hidden`)**, show only the `PanelLeft` button (`hidden lg:flex`, shortcut `Ctrl+B`) to restore it.
- **Title + Description area (`min-w-0 flex-1`):**
  1. **Line 1 (`<h1>`):** Page title (`titles.<view>`), `truncate` max 1 line. On `md+`, an optional active project/episode chip may appear (`hidden md:flex`).
  2. **Line 2 (`<p>`):** Short page description (`viewDescriptions.<view>`), `11px`, `truncate` 1 line on both mobile and desktop.

### 2.2. Right — Tool Cluster & Account (far right)
- **Removed from Header:**
  - `Export` button (page-contextual; move into Page Actions / Bottom Sheet).
  - Verbose `Connected` / MCP status pills (move details into Quick Settings SlideOver).
  - Standalone Globe language selector & PWA Install buttons (move into Quick Settings SlideOver to preserve mobile title space).
- **Retained items (left to right):**
  1. Contextual warnings when present (`Stale Gates`, `Rendering %`).
  2. Quick Desktop/Tablet tools (`Search Ctrl+K`, `Shortcuts ?`, `Activity`, `AI Director`, `Undo/Redo/Save` — compactly hidden below `sm` / `md`).
  3. **Quick Settings (`<Settings />`):** always visible at every viewport size, with an **MCP status dot** at the top-right corner of the icon:
     - Green (`bg-emerald-400`): connected.
     - Pulsing blue (`bg-sky-400 animate-pulse`): executing MCP task.
     - Red (`bg-red-500`): disconnected / needs check.
  4. **Account / Avatar button (far right):** always visible on Desktop & Mobile (`rounded-full`):
     - Signed out: `UserRound` icon.
     - Signed in: avatar (`photoURL` or initials) + green status dot at bottom-right.

---

## 3. 3-Mode Navigation Sidebar (Desktop `lg+`) & Hover Flyout Popover

Persisted in `localStorage` (`tm_studio_ui_prefs_v1` → `sidebarMode`), cycled via the sidebar toggle or `Ctrl+B`:

| Mode (`SidebarMode`) | Width | Desktop Display | Interaction Behavior |
| --- | --- | --- | --- |
| `expanded` | `244px` | Logo + app name + group headers + full icons/labels + count badges | Free vertical scroll |
| `rail` (Icon-only) | `60px` | Rail logo + quick Search (`Ctrl+K`) + **1 icon per group** + notification dot | **Hover / focus on group icon** opens a **Floating Flyout Popover** (`position: fixed`, `left: rect.right + 8px`) listing all child routes |
| `hidden` | `0px` (no `<aside>`) | Frees 100% horizontal width (Timeline, Canvas) | Restore via `PanelLeft` (`lg+`), `Ctrl+B`, or Quick Settings |

### Technical Standard for Hover Flyout Popover (`rail` mode)
- **Do NOT** use `position: absolute` inside `<nav className="overflow-y-auto">` or it will be horizontally clipped. Measure `getBoundingClientRect()` and render with **`position: fixed; z-index: 50`**.
- **Viewport bottom clamping:** `clampedTop = Math.max(8, Math.min(rect.top, window.innerHeight - estimatedHeight - 12))`.
- **Anti-flicker:** use a close debounce timer (`~130ms`) on `onMouseLeave` and cancel it immediately on `onMouseEnter` inside the popover.

---

## 4. Layered Max-Width System for Large Screens (`ContentWidthMode`)

Avoid unbounded line lengths on 2K/4K displays by applying two CSS variables on the root shell (`--studio-page-max-w` and `--studio-prose-max-w`):

| Mode (`ContentWidthMode`) | Dashboard / Grid / Table (`--studio-page-max-w`) | Form / Review / Reading (`--studio-prose-max-w`) |
| --- | --- | --- |
| `standard` | `1280px` | `1024px` |
| `wide` (**Default**) | `1800px` | `1280px` |
| `full` | `100%` | `100%` |

- Full-screen workspace tools (Timeline Editor, AI Cut, Compositions, Voice Studio) fill the available viewport.
- Child views apply `w-full min-w-0 max-w-[var(--studio-page-max-w,1800px)]` (or `--studio-prose-max-w`).

---

## 5. Mobile Zero Horizontal Overflow

Ensure `320px–430px` screens never shift sideways or produce a global horizontal scrollbar:

1. **Viewport container (`AppShell`):**
   - `<main className="relative flex min-h-0 w-full flex-1 overflow-hidden">`
   - Wrapper around `{children}` keeps `h-full w-full min-w-0 flex-1 overflow-x-hidden overflow-y-hidden`.
2. **Per-page scroll containers:**
   - Every `overflow-y-auto` container **must** pair with **`min-w-0 overflow-x-hidden`**.
   - Responsive padding: `p-3.5 sm:p-6` instead of fixed `p-6`.
3. **Flex & CSS Grid children:**
   - Every CSS Grid column (`lg:col-span-*`, `md:col-span-*`) **must** include `min-w-0`.
   - Tab strips and `whitespace-nowrap` action groups must wrap (`flex-wrap max-w-full min-w-0`) or scroll cleanly (`overflow-x-auto no-scrollbar max-w-full`).
   - Search inputs use `w-full min-w-0 sm:w-auto sm:min-w-[240px]`.
   - **No raw HTML `<table>`:** Use **`StudioGridList` (`StudioDataTable.tsx`)** following `tm-admin/GridList` — CSS Grid rows on desktop (`viewMode === 'list'`), responsive **cards** on mobile / `grid` mode, paired with `StudioViewModeToggle` and detail modal.
   - **Card headers with action buttons:** use `flex-col gap-3 lg:flex-row lg:items-start lg:justify-between`.

---

## 6. One-Handed Mobile Bottom Bar & Bottom Sheets (`< 1024px`)

Bottom navigation applies `pb-safe` (`padding-bottom: env(safe-area-inset-bottom, 0px)`). Supports **left-hand (`left`, default)** and **right-hand (`right`)** layout mirroring via `flex-row` / `flex-row-reverse`:

```text
Left hand (default):
[ ☰ Menu ] [ Home ] [ AI Studio ] [ Timeline ]  |  [ Primary Action / ⋯ Actions ]

Right hand (mirrored):
[ Primary Action / ⋯ Actions ]  |  [ Timeline ] [ AI Studio ] [ Home ] [ ☰ Menu ]
```

1. **Minimal navigation cluster (max 4 buttons):**
   - First button is always **`☰ Menu`**, opening the **Navigation Bottom Sheet** (`MobileBottomSheet`) with a thumb-friendly 2-column grid and quick actions (Undo/Redo, Save).
   - **Bottom-anchored Back button inside Bottom Sheet:**
     - **Do NOT** place a top-right `X` close button inside `MobileBottomSheet` (`showHeaderClose = false`).
     - Place **Back (`ArrowLeft`)** in the bottom footer immediately before Account/Settings, mirrored by `mobileHandMode`.
   - Next 3 highest-frequency tabs: `Home`, `AI Studio`, `Timeline`.
2. **Page Actions cluster (opposite outer edge):**
   - Pages with **1 primary action**: show 1 direct CTA button.
   - Pages with **2+ contextual actions**: show compact summary + **`⋯ Actions`** opening a spacious **Actions Bottom Sheet**.

---

## 7. App-Wide Responsive Overlays (`StudioModal` & `StudioSlideOver`)

All Modals and SlideOvers go through shared components for natural one-handed mobile use and familiar desktop layouts:

### 7.1. Shared Modal (`StudioModal.tsx`, incl. `StudioConfirmDialog` & `GoogleAuthModal`)
```text
Mobile (< 1024px):   [ ← Back ]  Title + Subtitle           (hide icon, hide X)
Desktop (>= 1024px): [ Icon ]    Title + Subtitle       [ X ] (hide Back button)
```
- **Mobile (`< lg`):** Place **Back (`ArrowLeft`)** before the title, **hide** decorative icon (`hidden lg:block`), and **hide** top-right `X` (`hidden lg:flex`). Sync disabled state with `disableBackdropClose`.
- **Desktop (`>= lg`):** Show icon, title, subtitle, top-right `X`, and hide Back.

### 7.2. Shared SlideOver (`StudioSlideOver.tsx`, incl. `QuickSettingsSlideover` & drawers)
```text
Desktop (>= 1024px):
  Header: [ Icon ] Title + Subtitle                   [ X ]
  Footer: [ CTA / Actions (if any) ]                        (hide bottom Back)

Mobile (< 1024px — hide Header X):
  Left hand (left):   Footer: [ ← ] [ CTA (flex-1) ]  (or [ ← Back ])
  Right hand (right): Footer: [ CTA (flex-1) ] [ → ]  (or [ Back → ])
```
- **Mobile (`< lg`):** **Hide header `X`** (`hidden lg:flex`); by default (`mobileBackButton = true`), render a `pb-safe` bottom footer with **Back (`ArrowLeft`)** mirrored by `mobileHandMode`.
- **Desktop (`>= lg`):** Show header `X` and **hide** bottom Back (`lg:hidden`).

### 7.3. User-Friendly UI Copy (No Internal Tech Leaks)
- User-facing headings, descriptions, badges, and notices (especially Account, Sync, Settings, Confirm dialogs) **must not** expose internal backend/auth names such as `MongoDB`, `(Firebase Auth)`, `NEXT_PUBLIC_FIREBASE_*`, or `Node.js`; use natural language (*"Google Account"*, *"Cloud sync"*, *"Saved locally on this device"*).

---

## 8. Quick Settings SlideOver (`QuickSettingsSlideover.tsx`)

Unified right-hand drawer consolidating system settings and browser storage management (following `StudioSlideOver`'s mobile back-button rules):

1. **Connectivity & Sync:** `Online/Offline` status, MCP details (`Connected / Executing / Disconnected`, `/api/mcp`, `Live Relay`), Test / Reconnect button, **Google Account & Cloud Sync** link.
2. **Appearance & Layout:** Quick toggles for **3-mode Sidebar**, **Content Width (Standard / Wide / Full)**, and **Mobile One-Hand Mode (Left / Right)**.
3. **Browser Storage (`LocalStorage` + `IndexedDB` + `PWA Cache`):**
   - Measure live quota via `navigator.storage.estimate()`.
   - Show counts and byte usage per store (`IndexedDB`, `LocalStorage`, `CacheStorage`).
   - Selective or full wipe with **2-step confirmation** via `StudioConfirmDialog`.
   - **Export / Import `.json` Backup**.
4. **PWA & Offline:** Install status, Install / iOS guide button, Warm offline cache (`warmOfflineCache`), Check SW updates (`reg.update()`).
5. **Language:** Instant `Vietnamese (VI)` / `English (EN)` toggle.

---

## 9. Shared Confirmation Dialog (`StudioConfirmDialog.tsx`)

All destructive or high-impact actions use a single shared `StudioConfirmDialog` (also aliased as `ConfirmModal`), wrapping `StudioModal` (`size="sm"`):

- **5 semantic variants (`StudioConfirmVariant`):** `danger` (`Trash2` / red), `warning` (`AlertTriangle` / amber), `info` (`Info` / blue), `success` (`CheckCircle2` / emerald), `question` (`HelpCircle` / indigo).
- **Contextual customization:** Custom Lucide `icon` support (`KeyRound`, `Database`, `HardDrive`, `RotateCcw`, `Cloud`), callout description box, and automatic lock of Cancel + backdrop + mobile Back button while an async `onConfirm` Promise runs (`Loader2`).

---

## 10. Reference Files in `tm-studio-gemini`

- Shell, Header, 3-mode Sidebar + Hover Popover, Mobile Bottom Bar: `src/components/AppShell.tsx`
- Reusable Mobile Bottom Sheet: `src/components/ui/MobileBottomSheet.tsx`
- Shared Modal: `src/components/ui/StudioModal.tsx`
- Shared SlideOver: `src/components/ui/StudioSlideOver.tsx`
- Shared Table-Free GridList: `src/components/ui/StudioDataTable.tsx`
- ViewMode Toggle (`List` / `Grid` + Tooltip): `src/components/ui/StudioViewModeToggle.tsx`
- Shared Confirmation Dialog: `src/components/ui/StudioConfirmDialog.tsx`
- Google Account & Cloud Sync: `src/components/GoogleAuthModal.tsx`
- Quick Settings SlideOver: `src/components/QuickSettingsSlideover.tsx`
- Preferences & CSS Width Variables: `src/lib/ui-preferences.ts`
- Browser Storage Stats, Backup & Cleanup: `src/lib/offline-db.ts`
- Global Layout Store: `src/store/studioStore.ts`

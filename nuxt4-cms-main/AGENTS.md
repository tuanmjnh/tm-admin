# Project Rules & Architectural Guidelines — Nuxt4 CMS

Guidance and standards for AI coding agents working in this repository.

## 1. Non-Negotiable Core Rules

### 1.1. Internationalization (i18n Mandatory)
- All user-facing UI text, buttons, titles, descriptions, table headers, form labels, placeholders, badges, modal dialogs, and toast notifications MUST use Nuxt i18n (`$t('...')` in templates, `t('...')` in `<script>`).
- Hardcoded user-facing text strings in Vue components, pages, composables, or layouts are strictly prohibited.
- Every translation key must be synchronously defined in both `i18n/locales/en.json` and `i18n/locales/vi.json`.
- Vietnamese text resides strictly in `i18n/locales/vi.json`.

### 1.2. Zero Code Comments
- Do NOT write explanatory comments, inline comments, function docstrings, or block comments in code files (`.vue`, `.ts`, `.js`).
- Write self-explanatory, clean code with clear variable, function, and component names.

### 1.3. English Markdown Documentation
- All markdown documentation files (`docs/*.md`, `README.md`, and any architectural or module specifications) MUST be written in English.

---

## 2. Design System & UI Conventions (Nuxt UI v4 + Tailwind CSS v4)

*(Adopted from the TM Hub Design Standard)*

### 2.1. Button Variants (`UButton`)
- **Primary / Main Action** (Save, Create, Update, Submit, Confirm, Apply):
  `color="primary" variant="soft"`
- **Cancel / Close / Dismiss**:
  `color="neutral" variant="ghost"`
- **Destructive Action** (Delete, Clear, Reset):
  `color="error" variant="soft"`
- **Secondary / Helper / Icon-only** (Refresh, Edit, View, More):
  `color="neutral" variant="ghost"`
- Avoid leaving buttons with default `solid` styling unless explicitly required by high-contrast design specifications.

### 2.2. Loading States & Re-entrancy Guards
Every async action button or form submission MUST enforce:
1. **Visual Loading Indicator**: `:loading="<state>"` bound to a reactive boolean ref.
2. **Re-entrancy Guard**: First line of the handler must be `if (<state>.value) return; <state>.value = true;`.
3. **Guaranteed Reset**: Reset state in `finally { <state>.value = false; }`.

```vue
<script setup lang="ts">
const saving = ref(false)

async function onSubmit() {
  if (saving.value) return
  saving.value = true
  try {
    await $fetch('/api/v1/items', { method: 'POST', body: state })
    toast.add({ title: t('common.success'), color: 'success' })
  } catch (err: any) {
    toast.add({ title: t('common.error'), description: err?.data?.message || err?.message, color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <UButton type="submit" color="primary" variant="soft" :label="t('common.save')" :loading="saving" />
</template>
```

### 2.3. Form Architecture (`UForm` + `UFormField` + `zod`)
- All forms MUST be validated using a **Zod** schema wired into `<UForm :schema="schema" :state="state" @submit="onSubmit">`.
- Use a `computed(() => z.object({...}))` schema when validation messages depend on `t('...')` so they reactively update on locale switch.
- Field names must match strictly: `UFormField name="..."` ↔ Zod schema key.
- Disable inputs and controls during execution: `:disabled="isProcessing"`.
- Modals: Place `UForm` inside the `#body` or `#content` slot of `UModal`, never in default slot.

### 2.4. Page Layout & BasePage Convention
- Every page view should be wrapped in `<BasePage :title="..." :description="...">`.
- Header action buttons (Add new, Filter, Export, Refresh) belong in `<template #right>`.

### 2.5. GridList & Cursor Pagination Standards
- Use `<LazyGridList>` (or GridList) for tabular/grid data listings.
- Always provide a `#mobile-content="{ item }"` slot for responsive mobile cards.
- Server APIs must accept `cursor` and `limit`, returning `{ success: true, data: [...], nextCursor }`.
- Frontend composables/stores must append deduplicated items when loading more (`@load-more`).
- DELETE endpoints should support batch deletion via comma-separated query IDs (e.g. `query.id.split(',')`).

### 2.6. Tailwind CSS Conventions
- Explicit pixel values using arbitrary brackets (e.g. `max-h-[200px]`, `w-[320px]`) are acceptable for clarity. Shorthand scale enforcement (`tailwindcss/enforces-shorthand`) and canonical class warnings are disabled.

---

## 3. API Error Handling Convention

- Backend services and API handlers MUST NOT throw generic `new Error('...')`.
- Always throw Nuxt's `createError` with the standard structure:
  ```ts
  throw createError({
    statusCode: 400, // or 401, 403, 404, 422, 500
    statusMessage: 'error.key_name',
    message: error?.message || 'Human-readable fallback message'
  })
  ```
- `statusMessage`: MUST be an i18n error translation key (e.g. `'error.server_error'`, `'error.carrier_not_found'`, `'error.quotation_not_found'`).
- `message`: Human-readable English fallback text for logging and debugging.
- Frontend displays the translated error using `t(err?.data?.statusMessage || 'common.error')` with fallback to `err?.data?.message || err?.message`.
- All custom error keys must be synchronously maintained in both `i18n/locales/en.json` and `i18n/locales/vi.json` under `error.*`.

---

## 4. Package Manager & Tooling

- **Package Manager**: Exclusively `pnpm` (`pnpm@10.32.1`). Never use `npm` or `yarn`.
- **Verification**: Run `npx tsc --project .nuxt/tsconfig.server.json --noEmit` and `pnpm lint` after modifications.

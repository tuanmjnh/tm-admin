# 00 — Source Audit Summary (`nuxt4-cms` → `TM-Admin Next.js`)

> **Historical / partly out of sync with current code.** For current repository metrics, architecture decisions and direction (`D0 = B` Next-first), read [`../audit/MASTER.md`](../audit/MASTER.md) and [`../audit/TM_ADMIN_STATE_AUDIT.md`](../audit/TM_ADMIN_STATE_AUDIT.md) instead.

## 1. Migration Scope & Architecture Transition

| Layer | Legacy (`nuxt4-cms`) | Target (`TM-Admin Next.js 15`) | Status |
| --- | --- | --- | --- |
| Framework | Nuxt 4 + Vue 3 | Next.js 15 App Router + React 19 + TypeScript strict | `existing` |
| Styling & UI | Nuxt UI 4 + Tailwind CSS 4 | Tailwind CSS v4 + custom `tm-ui` React component kit + `lucide-react` + `motion/react` | `existing` |
| State & i18n | Pinia stores + `@nuxtjs/i18n` | Client React state + `I18nProvider` (`vi`/`en` + dynamic DB locales) + `ThemeProvider` + `AuthProvider` | `existing` |
| Server Runtime | Nitro API routes | Next.js Node.js App Router API routes (`runtime = 'nodejs'`) | `existing` |
| Database | Mongoose 9 + MongoDB Atlas | Server-only Mongoose 9 + cached global connection (`server/db/mongodb.ts`) | `existing` |
| Validation | Zod | Zod v4 (`server/validation/schemas.ts` + per-route schemas) | `existing` |
| Auth & Access | Local JWT/bcrypt + RBAC | `scrypt` password hashing + HMAC-SHA256 Bearer rotation/revocation + TM-Hub SSO adapter + RBAC policy engine | `existing` |

## 2. Boundary Guarantees Verified

- Zero Vue/Nuxt packages (`@nuxt/ui`, `pinia`, `vue`) imported anywhere in the Next.js codebase.
- Strict `server-only` boundary on all Mongoose models, DB connectors, password hashing, session signing, and TM-Hub adapter modules.
- No static export (`output: "export"` is omitted); full Node.js runtime enabled for SSR and API handlers.
- TM-Admin operates independently without requiring TM-Site to be installed.

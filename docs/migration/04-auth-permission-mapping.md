# Auth, Session and RBAC Mapping

> **Rewritten 2026-12-06 against source.** The previous version of this file described a TM-Hub SSO design (`TM_HUB_*`, `ADMIN_PASSCODE`, `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/hub-callback`, `ENFORCE_WORKSPACE_AUTH`). None of it exists in this repository: `grep` finds no such route and no such variable. The text below is the verified current contract.
>
> Canonical detail: [`../architecture/AUTH_AND_RBAC.md`](../architecture/AUTH_AND_RBAC.md). Findings: [`../audit/API_SECURITY_AUDIT.md`](../audit/API_SECURITY_AUDIT.md).

## 1. Authentication modes

There is one mode: **standalone local authentication**.

1. **Credentials**: `POST /api/auth/login` accepts an email *or* username plus password, validated with Zod.
2. **Store**: the `accounts` collection in this application's MongoDB (`server/models/Account.ts`). Passwords are `scrypt$<salt>$<hex>` with a random 16-byte salt, verified with `crypto.timingSafeEqual`; an unknown identifier still runs a dummy derivation to equalise timing.
3. **Session**: HMAC-SHA256 over a base64url JSON payload, signed with `sha256(AUTH_SESSION_SECRET)`, 12-hour TTL, unique `jti`.
4. **Removed for good**: `/api/auth/setup`, `/api/auth/register-portal`, `/api/auth/totp`, `/api/auth/hub-callback`, the `/register` page, `ADMIN_PASSCODE`, `TM_HUB_*`, `ENFORCE_WORKSPACE_AUTH`. `scripts/verify-core.mjs` asserts the routes stay 404.

## 2. Session storage, transport and revocation

- The token travels either as `Authorization: Bearer <token>` or in the `tm_admin_session` cookie. The cookie is `HttpOnly`, `Path=/`, `SameSite=None; Secure; Partitioned` on HTTPS and `SameSite=Lax` on plain-HTTP loopback.
- The browser keeps the token in React memory (`components/tm-ui/AuthProvider.tsx`) and deletes the legacy `localStorage`/`sessionStorage` keys on mount. `lib/apiClient.ts` attaches it to same-origin requests.
- `POST /api/auth/refresh` rotates the token and revokes the old `jti`. `POST /api/auth/logout` revokes and clears the cookie.
- Revocation is checked in-process (`global.__tmRevokedJtis`) and persistently in the `revoked_sessions` collection, which has a TTL index on `expiresAt`. If the persistent lookup throws, the session is treated as revoked (fail closed, changed 2026-12-06).
- In production, `AUTH_SESSION_SECRET` (≥ 32 characters) is mandatory; without it the signing key fails closed instead of falling back to `MONGODB_URI` or a random per-process key.

## 3. Role-to-surface routing

| Account role | `homeRoute` | Workspace modules | Surface |
|---|---|---|---|
| `root` | `/` | All, including permanent `delete` | Admin workspace |
| `admin` | `/` | All except `delete` | Admin workspace |
| `staff` | `/` | Union of the `roles` collection matrices for its `roleCodes`, minus `delete`; 15 s cache | Admin workspace (restricted) |
| `customer` | `/portal` | None (`{}`) | Customer portal: own orders, quotations, purchase orders |
| `supplier` | `/supplier` | None (`{}`) | Supplier portal: purchase-order tracking |

## 4. Server-side enforcement

- Workspace APIs call `requireWorkspacePermission(req, module, action, requestId)` (`server/auth/guard.ts`): cross-origin cookie mutation → 403, missing/invalid/expired/revoked token → 401, denied matrix entry → 403. **68 of 99 route files** use it (121 call sites).
- `requirePermission` covers `accounts*`, `system/maintenance`, `system/migrate`; `requireRootUser` covers `system/seed` and `system/snapshot`; `requireAdminOrServiceKey` covers four `/api/v1/service/*` routes (`X-Service-Key` ≥ 16 chars, constant-time compare, **or** a `root`/`admin` session); `requireAuthenticatedUser` covers the three portal `my-*` routes; the shipping webhook uses an HMAC signature with a ±5-minute window.
- The guards deny by default: there is no bypass flag and no unauthenticated preview mode.
- Permissions are resolved on the server (`resolveUserPermissions`, `canUserPerform`) from the account's `role`, `roleCodes`, and the `roles` collection, so a role or permission sent by the browser is never trusted. Only `root` holds `delete`; this is checked before any matrix lookup.
- Public by design: eight `/api/v1/public/*` routes, `/api/media/file/[...path]` (sandboxed CSP, safe-path resolver), `/api/health`, `/api/ready`, `/api/v1/openapi`.

## 5. Abuse protection

Sliding-window, per-IP, in-process rate limiting (`server/security/rateLimit.ts`) with `429` + `Retry-After`:

| Endpoint | Budget |
|---|---|
| `POST /api/auth/login` | 10 / 5 min |
| `POST /api/auth/refresh` | 20 / 5 min |
| `POST /api/auth/logout` | 30 / 1 min |
| `GET /api/auth/me` | 120 / 1 min |
| `POST /api/v1/public/inquiries` | 8 / 5 min |
| `GET /api/v1/public/orders/lookup` | 20 / 1 min |
| `GET /api/v1/public/supplier/orders` | 20 / 1 min |
| public reads (`bootstrap`, `products`, `posts`, `pages`) | 120 / 1 min |

Budget is per process, so a multi-instance deployment multiplies the effective limit.

## 6. Account provisioning

`ensureEnvBootstrapAccounts()` runs before the first successful login and idempotently creates the `SEED_ROOT_*` (role `root`) and `SEED_ADMIN_*` (role `admin`) accounts when they are missing. It never overwrites an account, never resets a password, requires a password of at least 8 characters, and refuses an admin spec that collides with the root email or username. `scripts/seed.mjs` performs the same provisioning as a CLI.

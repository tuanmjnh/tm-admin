# TM-Admin Auth, Session & RBAC Permission Mapping

Reference: Section 4 (`Authentication & Authorization qua TM-Hub`) and Section 6.8 (`Customer/Supplier portals`).

## 1. Authentication Modes & Server Boundaries

1. **TM-Hub SSO (`TM_HUB_BASE_URL`, `TM_HUB_APP_ID`, `TM_HUB_APP_SECRET`)**:
   - Credentials remain strictly in server-side environment variables (`server/auth/tmHub.ts`).
   - When configured, `/login` presents the **Continue with TM-Hub SSO** entry point and locks local first-run setup.
2. **Server Passcode Override (`ADMIN_PASSCODE`)**:
   - Verified strictly on the server with constant-time SHA-256 comparison (`server/auth/session.ts`).
   - Always overrides any local first-run claimed administrator hash.
3. **First-Run Admin Claim (`POST /api/auth/setup`) & Account Model (`server/models/Account.ts`)**:
   - Active only when neither TM-Hub nor `ADMIN_PASSCODE` is configured and no active `admin` account exists.
   - Passwords are hashed using Node.js `crypto.scryptSync` with random 16-byte salts and verified via `crypto.timingSafeEqual`.
   - Self-registration (`POST /api/auth/register-portal`) strictly enforces `role: "customer" | "supplier"` via Zod — privileged roles (`admin`, `staff`) can never be self-assigned.

## 2. Session Storage & Revocation

- Stateless HMAC-SHA256 signed Bearer tokens (`server/auth/session.ts`), signed with `AUTH_SESSION_SECRET` or a server-memory `crypto.randomBytes(32)` fallback.
- Browser holds the Bearer token strictly in **React memory** (`components/tm-ui/AuthProvider.tsx`) — never written to `localStorage` or `sessionStorage`.
- `POST /api/auth/logout` revokes the token's `jti` immediately on the server.

## 3. Account Role-to-Surface Routing

| Account Role | Default Surface | Access Scope |
| --- | --- | --- |
| `admin` | `/` (TM-Admin Workspace) | Full CRUD, Finance, HR, Roles, System Config, Export |
| `staff` | `/` (TM-Admin Workspace) | Scoped operations via `server/policies/permissions.ts` (`orders`, `pos`, `products`, `inventory`, `customers`, `content`) |
| `customer` | `/portal` (Customer Portal) | Order tracking (`GET /api/v1/public/orders/lookup`) & Contact/Warranty/Wholesale inquiries |
| `supplier` | `/supplier` (Supplier Portal) | Purchase Order tracking (`GET /api/v1/public/supplier/orders`) & Supply/Dispatch notices |

## 4. Abuse & Rate-Limit Protection

All authentication and public lookup/submission endpoints enforce sliding-window IP rate limiting (`server/security/rateLimit.ts`) returning HTTP `429` with `Retry-After`:
- `POST /api/auth/setup`: 5 req / 5 min
- `POST /api/auth/login`: 10 req / 5 min
- `POST /api/auth/register-portal`: 6 req / 10 min
- `POST /api/v1/public/inquiries`: 8 req / 5 min
- `GET /api/v1/public/orders/lookup`: 20 req / 1 min
- `GET /api/v1/public/supplier/orders`: 20 req / 1 min

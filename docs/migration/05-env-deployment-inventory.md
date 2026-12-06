# TM-Admin Environment & Deployment Inventory

> **Historical / out of sync (`MASTER.md` §4).** Lists retired variables (`TM_HUB_*`, `ADMIN_PASSCODE`, `ENFORCE_WORKSPACE_AUTH`, `NEXT_PUBLIC_*`) that are not read by code. For the verified environment variables, read [`../ENVIRONMENT.md`](../ENVIRONMENT.md) and [`../deployment/RUNBOOK.md`](../deployment/RUNBOOK.md).

## 1. Environment Variables (`.env.example`)

All secrets are strictly server-only (`process.env.*` inside `server-only` modules or `app/api/*`). None are prefixed with `NEXT_PUBLIC_`.

| Group | Variable | Required | Purpose |
| --- | --- | --- | --- |
| Runtime | `APP_URL` | Optional | Canonical deployment origin URL. |
| Database | `MONGODB_URI` | Production | MongoDB Atlas connection string. |
| Database | `MONGODB_DB_NAME` | Optional | Explicit database name override. |
| Auth / IAM | `TM_HUB_BASE_URL` | Optional | Base URL (`https://...`) for TM-Hub centralized login. |
| Auth / IAM | `TM_HUB_APP_ID` | Optional | Registered TM-Hub application identifier. |
| Auth / IAM | `TM_HUB_APP_SECRET` | Optional | Server-only TM-Hub application secret. |
| Auth / Session | `AUTH_SESSION_SECRET` | Recommended | High-entropy HMAC-SHA256 signing key (≥32 chars) for stable Bearer sessions across restarts. |
| Auth / Policy | `ENFORCE_WORKSPACE_AUTH` | Optional | Set `"true"` to fail-closed (`401`) on all Admin APIs even before initial admin account claim. |
| Auth / Local | `ADMIN_PASSCODE` | Optional | Server-side admin passcode override (takes priority over first-run claimed hash). |
| Service API | `TM_ADMIN_SERVICE_KEY` | Optional | High-entropy secret (≥16 chars) for `X-Service-Key` calls to `/api/v1/service/*`. |
| Providers | `CLOUDINARY_URL`, `SMTP_*`, `VAPID_*` | Optional | External media CDN, outbound email, and Web Push notification credentials. |

## 2. Deployment & Operations Checklist

1. **Runtime Mode**: Deploy as a Next.js Node.js server (`npm run build && npm run start`). Static export (`output: "export"`) is intentionally disabled so Mongoose and server-only auth routes execute safely.
2. **Health & Readiness**: Monitor `GET /api/health` (liveness `200 OK`) and `GET /api/ready` (live MongoDB ping `200 OK` / `503`).
3. **First-Run Security Lock**: Immediately claim the initial administrator account at `/login` or configure `ADMIN_PASSCODE` / `TM_HUB_*` / `ENFORCE_WORKSPACE_AUTH=true` in server Secrets before exposing the deployment URL.
4. **Database Safety**: Never run destructive collection drops on production. Back up MongoDB Atlas snapshots before running schema or index changes.
5. **Rollback Procedure**: Revert to the previous container/build image; all Mongoose schemas preserve backward-compatible field defaults so rollbacks do not corrupt existing documents.
6. **Standalone Independence**: TM-Admin operates completely independently of TM-Site; public website endpoints can be toggled off via `Settings → System Config → Publish to Website`.

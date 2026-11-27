# TM-Admin Standalone Deployment & Operations Guide

## 1. Runtime Architecture

- **Framework**: Next.js 15 App Router (Node.js server runtime; static `output: "export"` is disabled).
- **Database**: MongoDB Atlas via Mongoose (`server-only` connection singleton in `/server/db/mongodb.ts`).
- **Independence**: TM-Admin operates standalone with zero dependency on TM-Site.

## 2. Required Server Environment Variables

Configure via platform secrets (never prefix with `NEXT_PUBLIC_`):

```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
MONGODB_DB_NAME=tm_admin
```

See `.env.example` for optional integration settings.

## 3. Health & Readiness Verification

```http
GET /api/health
```

Returns `{ ok: true, service: "tm-admin", database: "connected" | "unconfigured", timestamp }` without exposing any database URIs, credentials, or internal errors.

## 4. Build & Production Start

```bash
npm install
npm run build
npm run start
```

## 5. Rollback & Data Safety Notes

- Never run destructive collection drops on production databases.
- Multi-language content maps (`Record<string, string>`) support adding new locale codes without schema migrations or downtime.
- Public APIs under `/api/v1/public/*` can be disabled instantly via `SystemConfig.publishToWebsite = false` in Admin Settings.
